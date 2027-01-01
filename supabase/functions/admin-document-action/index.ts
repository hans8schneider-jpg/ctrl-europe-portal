import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { writeAdminAudit } from "../_shared/adminAudit.ts";

const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "https://www.ctrl-portal.xyz",
  "https://ctrl-portal.xyz",
  "https://ctrl-europe-portal.vercel.app",
]);

const DEFAULT_FROM = "CTRL Europe <noreply@ctrleurope.com>";
const DEFAULT_PORTAL = "https://www.ctrl-portal.xyz";

function isPrivateDevHost(hostname: string) {
  const parts = hostname.split(".");
  if (parts.length !== 4) return false;
  const numbers = parts.map((part) => Number(part));
  if (numbers.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [first, second] = numbers;
  if (first === 10) return true;
  if (first === 192 && second === 168) return true;
  return first === 172 && second >= 16 && second <= 31;
}

function isAllowedOrigin(origin: string | null) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const url = new URL(origin);
    if (url.username || url.password || url.protocol !== "http:" || url.port !== "3000") return false;
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return true;
    return isPrivateDevHost(url.hostname);
  } catch {
    return false;
  }
}

function corsHeaders(origin: string | null): Headers {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (origin && isAllowedOrigin(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, x-client-info, apikey, content-type, x-region");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
    headers.set("Vary", "Origin");
  }
  return headers;
}

function json(status: number, body: unknown, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(origin) });
}

function portalUrl() {
  return Deno.env.get("PORTAL_URL")?.trim().replace(/\/$/, "") || DEFAULT_PORTAL;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char] || char));
}

async function isAdmin(admin: SupabaseClient, userId: string) {
  const { data } = await admin.from("profiles").select("layer").eq("id", userId).maybeSingle();
  return data?.layer === "admin" || data?.layer === "developer";
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    if (!isAllowedOrigin(origin)) return new Response("Forbidden", { status: 403 });
    return new Response("ok", { status: 200, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return json(405, { ok: false, message: "Method not allowed" }, origin);
  if (origin && !isAllowedOrigin(origin)) return json(403, { ok: false, message: "Forbidden" }, null);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!supabaseUrl || !serviceRoleKey || !resendKey) {
    return json(500, { ok: false, message: "Chybí konfigurace." }, origin);
  }

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return json(401, { ok: false, message: "Nejsi přihlášený." }, origin);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData } = await admin.auth.getUser(jwt);
  if (!userData?.user) return json(401, { ok: false, message: "Nejsi přihlášený." }, origin);
  if (!(await isAdmin(admin, userData.user.id))) {
    return json(403, { ok: false, message: "Jen admin/developer." }, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { ok: false, message: "Neplatné tělo." }, origin);
  }

  const action = String(body.action || "");
  const from = Deno.env.get("RESEND_FROM_EMAIL")?.trim() || DEFAULT_FROM;

  if (action === "bump_version") {
    const templateId = String(body.templateId || "");
    const { data: tpl, error } = await admin
      .from("document_templates")
      .select("id, version, title")
      .eq("id", templateId)
      .maybeSingle();
    if (error || !tpl) return json(404, { ok: false, message: "Šablona nenalezena." }, origin);
    const next = (tpl.version || 1) + 1;
    const { data: updated, error: updErr } = await admin
      .from("document_templates")
      .update({ version: next, updated_at: new Date().toISOString() })
      .eq("id", templateId)
      .select("*")
      .single();
    if (updErr) return json(500, { ok: false, message: "Změna verze se nepodařila." }, origin);
    await writeAdminAudit(admin, {
      actorId: userData.user.id,
      action: "update",
      entityType: "document",
      entityId: templateId,
      entityLabel: tpl.title,
      summary: `Zvýšil verzi dokumentu ${tpl.title} na v${next}`,
      changes: { version: { from: tpl.version || 1, to: next } },
    });
    return json(200, { ok: true, template: updated }, origin);
  }

  if (action === "remind" || action === "remind_member") {
    let to: string | null = null;
    let title = "dokument";
    let link = `${portalUrl()}/profil`;
    let notifyUserId: string | null = null;

    if (action === "remind_member") {
      const templateId = String(body.templateId || "");
      const profileId = String(body.profileId || "");
      const { data: tpl } = await admin
        .from("document_templates")
        .select("title")
        .eq("id", templateId)
        .maybeSingle();
      if (!tpl) return json(404, { ok: false, message: "Šablona nenalezena." }, origin);
      title = tpl.title;
      notifyUserId = profileId || null;
      const { data: account } = await admin
        .from("account_emails")
        .select("email, email_verified_at")
        .eq("user_id", profileId)
        .maybeSingle();
      if (account?.email_verified_at && account.email) to = account.email;
    } else {
      const eventId = String(body.eventId || "");
      const { data: event } = await admin
        .from("document_signatures")
        .select("*, document_templates(title)")
        .eq("id", eventId)
        .maybeSingle();
      if (!event) return json(404, { ok: false, message: "Záznam nenalezen." }, origin);

      to = event.guardian_email || event.cosigner_email || event.external_email || null;
      notifyUserId = event.profile_id || event.cosigner_profile_id || null;
      if (!to && event.profile_id) {
        const { data: account } = await admin
          .from("account_emails")
          .select("email, email_verified_at")
          .eq("user_id", event.profile_id)
          .maybeSingle();
        if (account?.email_verified_at && account.email) to = account.email;
      }
      title = event.document_templates?.title || "dokument";
      if (event.access_token) link = `${portalUrl()}/dokument/${event.access_token}`;
    }

    if (!to && !notifyUserId) {
      return json(400, { ok: false, message: "Není e-mail ani uživatel pro připomínku." }, origin);
    }

    if (to) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: `Připomínka: ${title}`,
          html: `<p>Připomínáme dokument <strong>${escapeHtml(title)}</strong>.</p><p><a href="${link}">Otevřít</a></p>`,
          text: `Připomínka dokumentu ${title}: ${link}`,
        }),
      });
      if (!response.ok) return json(502, { ok: false, message: "E-mail se nepodařilo odeslat." }, origin);
    }

    if (notifyUserId) {
      await admin.from("notifications").insert([
        {
          type: "document",
          title: `Připomínka: ${title}`,
          body: "Prosím dokonči podpis dokumentu v profilu.",
          bucket_target: null,
          ref_id: null,
          created_by: userData.user.id,
          user_target: notifyUserId,
          push_only: false,
        },
      ]);
    }

    await writeAdminAudit(admin, {
      actorId: userData.user.id,
      action: "remind",
      entityType: "document",
      entityId: notifyUserId,
      entityLabel: title,
      summary: `Poslal připomínku k dokumentu ${title}`,
      changes: {
        title: { from: null, to: title },
      },
    });

    return json(200, { ok: true }, origin);
  }

  if (action === "invite_external") {
    const templateId = String(body.templateId || "");
    const externalEmail = String(body.externalEmail || "").trim().toLowerCase();
    const externalName = String(body.externalName || "").trim();
    if (!templateId || !externalEmail) {
      return json(400, { ok: false, message: "Vyplň šablonu a e-mail." }, origin);
    }
    const { data: tpl } = await admin.from("document_templates").select("*").eq("id", templateId).maybeSingle();
    if (!tpl?.active || tpl.doc_kind !== "external") {
      return json(404, { ok: false, message: "Aktivní externí šablona nenalezena." }, origin);
    }

    const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const row = {
      template_id: templateId,
      template_version: tpl.version || 1,
      profile_id: null,
      status: "pending",
      external_email: externalEmail,
      external_name: externalName || null,
      access_token: token,
      token_expires_at: expires,
      field_values: {},
      agreed_at: null,
      signed_at: null,
    };
    const { error: insErr } = await admin
      .from("document_signatures")
      .insert([row]);
    if (insErr) return json(500, { ok: false, message: "Pozvánku se nepodařilo uložit." }, origin);

    const link = `${portalUrl()}/dokument/${token}`;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [externalEmail],
        subject: `Podpis dokumentu: ${tpl.title}`,
        html: `<p>Dobrý den${externalName ? ` ${escapeHtml(externalName)}` : ""},</p>
<p>Prosím o elektronický podpis dokumentu <strong>${escapeHtml(tpl.title)}</strong>.</p>
<p><a href="${link}">Otevřít a podepsat</a> (platí 14 dní).</p>`,
        text: `Podepište dokument ${tpl.title}: ${link}`,
      }),
    });
    if (!response.ok) return json(502, { ok: false, message: "Pozvánka se neodeslala." }, origin);
    await writeAdminAudit(admin, {
      actorId: userData.user.id,
      action: "invite",
      entityType: "document",
      entityId: templateId,
      entityLabel: tpl.title,
      summary: `Poslal externí pozvánku k dokumentu ${tpl.title}`,
      changes: {
        external_email: { from: null, to: externalEmail },
        external_name: { from: null, to: externalName || null },
      },
    });
    return json(200, { ok: true }, origin);
  }

  return json(400, { ok: false, message: "Neznámá akce." }, origin);
});
