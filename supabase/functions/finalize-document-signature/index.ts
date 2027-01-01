import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { guardianRequired, memberAction, needsCosigner, SIGNATURE_SUMMARY } from "../_shared/documentAccess.ts";

const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "https://www.ctrl-portal.xyz",
  "https://ctrl-portal.xyz",
  "https://ctrl-europe-portal.vercel.app",
]);

const DEFAULT_FROM = "CTRL Europe <noreply@ctrleurope.com>";
const DEFAULT_PORTAL = "https://www.ctrl-portal.xyz";
const INFO_EMAIL = "info@ctrleurope.com";
const LOGIN_DOMAIN = "users.ctrl.invalid";
const BUCKET = "association-documents";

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

function clientIp(req: Request) {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    null
  );
}

async function sha256Hex(bytes: Uint8Array<ArrayBuffer>) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function base64ToBytes(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function newToken() {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
}

async function sendResend(resendKey: string, payload: Record<string, unknown>) {
  return fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

async function resolveAccountEmail(
  admin: SupabaseClient,
  userId: string,
) {
  const { data: account } = await admin
    .from("account_emails")
    .select("email, email_verified_at")
    .eq("user_id", userId)
    .maybeSingle();
  const email =
    typeof account?.email === "string" ? account.email.trim().toLowerCase() : "";
  const usable =
    Boolean(account?.email_verified_at) &&
    Boolean(email) &&
    !email.endsWith(`@${LOGIN_DOMAIN}`);
  return { email, usable };
}

async function notifyAdmins(
  admin: SupabaseClient,
  {
    title,
    body,
    refId,
    createdBy,
  }: { title: string; body: string; refId?: string; createdBy?: string },
) {
  const { data: admins } = await admin
    .from("profiles")
    .select("id")
    .in("layer", ["admin", "developer"]);
  const rows = (admins || [])
    .filter((a) => a.id && a.id !== createdBy)
    .map((a) => ({
      type: "document",
      title,
      body,
      bucket_target: null,
      ref_id: refId || null,
      created_by: createdBy || null,
      user_target: a.id,
      push_only: false,
    }));
  if (!rows.length) return;
  await admin.from("notifications").insert(rows);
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
    return json(500, { ok: false, message: "Chybí konfigurace serveru." }, origin);
  }

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return json(401, { ok: false, message: "Nejsi přihlášený." }, origin);

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await admin.auth.getUser(jwt);
  if (userError || !userData?.user) return json(401, { ok: false, message: "Nejsi přihlášený." }, origin);
  const userId = userData.user.id;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { ok: false, message: "Neplatné tělo požadavku." }, origin);
  }

  const action = String(body.action || "sign");
  const templateId = String(body.templateId || "");
  if (!templateId) return json(400, { ok: false, message: "Chybí šablona." }, origin);

  // Revocation remains available to the original signer after reassignment.
  const { data: template, error: tplErr } = action === "revoke"
    ? await admin.from("document_templates").select("*").eq("id", templateId).maybeSingle()
    : await admin.rpc("portal_assigned_template", {
      p_template_id: templateId, p_member_id: userId,
    }).maybeSingle();
  if (tplErr || !template) return json(404, { ok: false, message: "Šablona nenalezena." }, origin);
  if (action !== "revoke" && action !== memberAction(template)) {
    return json(403, { ok: false, message: "Tato akce není pro dokument povolena." }, origin);
  }

  const { data: profile } = await admin.from("profiles").select("id, name").eq("id", userId).maybeSingle();
  if (!profile) return json(403, { ok: false, message: "Profil neexistuje." }, origin);

  const { email: memberEmail, usable: hasMemberEmail } = await resolveAccountEmail(admin, userId);

  const ip = clientIp(req);
  const userAgent = req.headers.get("user-agent") || null;
  const from = Deno.env.get("RESEND_FROM_EMAIL")?.trim() || DEFAULT_FROM;
  const nowIso = new Date().toISOString();

  if (action === "ack") {
    const row = {
      template_id: templateId,
      template_version: template.version || 1,
      profile_id: userId,
      status: "acknowledged",
      typed_full_name: profile.name || null,
      pdf_sha256: null,
      ip_address: ip,
      user_agent: userAgent,
      agreed_at: nowIso,
      signed_at: nowIso,
      acknowledged_at: nowIso,
      field_values: {},
      signed_pdf_path: null,
      signature_path: null,
    };
    const { data: saved, error: saveErr } = await admin
      .from("document_signatures")
      .upsert(row, { onConflict: "template_id,profile_id,template_version" })
      .select(SIGNATURE_SUMMARY)
      .maybeSingle();
    if (saveErr) {
      const { data: inserted, error: insErr } = await admin
        .from("document_signatures")
        .insert([row])
        .select(SIGNATURE_SUMMARY)
        .single();
      if (insErr) return json(500, { ok: false, message: "Potvrzení se nepodařilo uložit." }, origin);
      return json(200, { ok: true, event: inserted }, origin);
    }
    return json(200, { ok: true, event: saved }, origin);
  }

  if (action === "revoke") {
    if (!template.allows_revoke) {
      return json(400, { ok: false, message: "Tento dokument nejde odvolat." }, origin);
    }
    const { data: latest } = await admin
      .from("document_signatures")
      .select("id")
      .eq("template_id", templateId)
      .eq("profile_id", userId)
      .in("status", ["signed", "approved", "acknowledged"])
      .order("template_version", { ascending: false })
      .order("signed_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!latest) return json(404, { ok: false, message: "Není co odvolat." }, origin);

    const { data: revoked, error: revErr } = await admin
      .from("document_signatures")
      .update({ status: "revoked", revoked_at: nowIso })
      .eq("id", latest.id)
      .eq("profile_id", userId)
      .in("status", ["signed", "approved", "acknowledged"])
      .select(SIGNATURE_SUMMARY)
      .single();
    if (revErr) return json(409, { ok: false, message: "Odvolání se nepodařilo uložit." }, origin);

    await sendResend(resendKey, {
      from,
      to: [INFO_EMAIL],
      subject: `Odvolání souhlasu: ${template.title}`,
      html: `<p>Člen <strong>${escapeHtml(profile.name || userId)}</strong> odvolal dokument <strong>${escapeHtml(template.title)}</strong> (verze ${template.version}).</p>`,
      text: `Člen ${profile.name || userId} odvolal dokument ${template.title} (verze ${template.version}).`,
    });

    await notifyAdmins(admin, {
      title: `Odvolání: ${template.title}`,
      body: `${profile.name || "Člen"} odvolal dokument (v${template.version}).`,
      refId: String(revoked.id),
      createdBy: userId,
    });

    return json(200, { ok: true, event: revoked }, origin);
  }

  const pdfBase64 = String(body.pdfBase64 || "");
  const typedFullName = String(body.typedFullName || "").trim();
  if (!pdfBase64 || typedFullName.length < 3) {
    return json(400, { ok: false, message: "Chybí PDF nebo jméno." }, origin);
  }

  if (pdfBase64.length > 24 * 1024 * 1024) return json(413, { ok: false, message: "PDF je příliš velké." }, origin);
  let pdfBytes: Uint8Array<ArrayBuffer>;
  try {
    pdfBytes = base64ToBytes(pdfBase64);
  } catch {
    return json(400, { ok: false, message: "Neplatné PDF." }, origin);
  }
  if (pdfBytes.byteLength < 100 || pdfBytes.byteLength > 18 * 1024 * 1024) {
    return json(400, { ok: false, message: "Neplatná velikost PDF." }, origin);
  }
  const provisionalSha = await sha256Hex(pdfBytes);
  const fileName = `${template.title.replace(/[^\w\-]+/g, "_")}_v${template.version}_${userId.slice(0, 8)}.pdf`;

  // Parent signs the event consent (member only invites)
  if (action === "invite_guardian_sign") {
    const guardianEmail = String(body.guardianEmail || "").trim().toLowerCase();
    const guardianName = String(body.guardianName || "").trim();
    if (!guardianEmail || !guardianEmail.includes("@")) {
      return json(400, { ok: false, message: "Chybí e-mail zákonného zástupce." }, origin);
    }
    if (hasMemberEmail && guardianEmail === memberEmail) {
      return json(400, { ok: false, message: "E-mail zákonného zástupce nesmí být stejný jako e-mail člena." }, origin);
    }
    const token = newToken();
    const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const tempPath = `temp/${crypto.randomUUID()}.pdf`;
    const { error: upErr } = await admin.storage
      .from(BUCKET)
      .upload(tempPath, pdfBytes, { contentType: "application/pdf", upsert: true });
    if (upErr) return json(500, { ok: false, message: "Dočasné uložení PDF selhalo." }, origin);

    const row = {
      template_id: templateId,
      template_version: template.version || 1,
      profile_id: userId,
      status: "awaiting_guardian",
      typed_full_name: typedFullName,
      pdf_sha256: null,
      ip_address: ip,
      user_agent: userAgent,
      agreed_at: nowIso,
      signed_at: null,
      guardian_email: guardianEmail,
      guardian_name: guardianName || null,
      access_token: token,
      token_expires_at: expires,
      temp_pdf_path: tempPath,
      field_values: {},
      signed_pdf_path: null,
      signature_path: null,
    };
    const { data: event, error: insErr } = await admin
      .from("document_signatures")
      .insert([row])
      .select(SIGNATURE_SUMMARY)
      .single();
    if (insErr) {
      await admin.storage.from(BUCKET).remove([tempPath]);
      return json(500, { ok: false, message: "Pozvánku se nepodařilo uložit." }, origin);
    }

    const link = `${portalUrl()}/dokument/${token}`;
    const mail = await sendResend(resendKey, {
      from,
      to: [guardianEmail],
      subject: `Podpis dokumentu: ${template.title}`,
      html: `<p>Dobrý den${guardianName ? ` ${escapeHtml(guardianName)}` : ""},</p>
<p>Prosím o elektronický podpis dokumentu <strong>${escapeHtml(template.title)}</strong> (účastník: ${escapeHtml(typedFullName)}).</p>
<p><a href="${link}">Otevřít dokument a podepsat</a> (platí 14 dní, bez přihlášení).</p>
<p>Citlivé údaje jsou jen v PDF a po podpisu se z portálu smažou.</p>`,
      text: `Podepište dokument ${template.title}: ${link}`,
    });
    if (!mail.ok) {
      console.error("guardian_invite_mail_failed", mail.status);
      return json(502, { ok: false, message: "E-mail zákonnému zástupci se nepodařilo odeslat." }, origin);
    }
    return json(200, { ok: true, event, status: "awaiting_guardian" }, origin);
  }

  // sign
  const guardianEmail = String(body.guardianEmail || "").trim().toLowerCase();
  const guardianName = String(body.guardianName || "").trim();
  const needsGuardian = guardianRequired(template, body.birthDate);
  if (needsGuardian === null || (needsGuardian && !guardianEmail.includes("@"))) {
    return json(400, { ok: false, message: "Zkontroluj datum narození a údaje zákonného zástupce." }, origin);
  }
  const needsCosign = needsCosigner(template);
  let cosignerEmail = String(body.cosignerEmail || "").trim().toLowerCase();
  let cosignerName = String(body.cosignerName || "").trim();
  const cosignerProfileId = String(body.cosignerProfileId || "").trim() || null;

  if (needsCosign && cosignerProfileId) {
    const { data: cosignerProfile } = await admin
      .from("profiles")
      .select("id, name")
      .eq("id", cosignerProfileId)
      .maybeSingle();
    const resolved = await resolveAccountEmail(admin, cosignerProfileId);
    if (!cosignerProfile || cosignerProfileId === userId || !resolved.usable) {
      return json(400, { ok: false, message: "Vybranému členovi nelze poslat pozvánku." }, origin);
    }
    cosignerName = cosignerProfile.name;
    cosignerEmail = resolved.email;
  }

  if (needsGuardian) {
    if (hasMemberEmail && guardianEmail === memberEmail) {
      return json(400, { ok: false, message: "E-mail zákonného zástupce nesmí být stejný jako e-mail člena." }, origin);
    }
    const token = newToken();
    const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const tempPath = `temp/${crypto.randomUUID()}.pdf`;
    const { error: upErr } = await admin.storage
      .from(BUCKET)
      .upload(tempPath, pdfBytes, { contentType: "application/pdf", upsert: true });
    if (upErr) return json(500, { ok: false, message: "Dočasné uložení PDF selhalo." }, origin);

    const row = {
      template_id: templateId,
      template_version: template.version || 1,
      profile_id: userId,
      status: "awaiting_guardian",
      typed_full_name: typedFullName,
      // Final SHA only after guardian approval + appended page
      pdf_sha256: null,
      ip_address: ip,
      user_agent: userAgent,
      agreed_at: nowIso,
      signed_at: nowIso,
      guardian_email: guardianEmail,
      guardian_name: guardianName || null,
      access_token: token,
      token_expires_at: expires,
      temp_pdf_path: tempPath,
      field_values: {},
      signed_pdf_path: null,
      signature_path: null,
    };
    const { data: event, error: insErr } = await admin
      .from("document_signatures")
      .insert([row])
      .select(SIGNATURE_SUMMARY)
      .single();
    if (insErr) {
      await admin.storage.from(BUCKET).remove([tempPath]);
      return json(500, { ok: false, message: "Pozvánku se nepodařilo uložit." }, origin);
    }

    const link = `${portalUrl()}/dokument/${token}`;
    const mail = await sendResend(resendKey, {
      from,
      to: [guardianEmail],
      subject: `Schválení dokumentu: ${template.title}`,
      html: `<p>Dobrý den${guardianName ? ` ${escapeHtml(guardianName)}` : ""},</p>
<p>Člen <strong>${escapeHtml(typedFullName)}</strong> podepsal dokument <strong>${escapeHtml(template.title)}</strong> a potřebuje váš souhlas zákonného zástupce.</p>
<p><a href="${link}">Otevřít dokument a schválit</a> (platí 14 dní, bez přihlášení).</p>`,
      text: `Schvalte dokument ${template.title}: ${link}`,
    });
    if (!mail.ok) {
      console.error("guardian_mail_failed", mail.status);
      return json(502, { ok: false, message: "E-mail zákonnému zástupci se nepodařilo odeslat." }, origin);
    }
    return json(200, { ok: true, event, status: "awaiting_guardian" }, origin);
  }

  if (needsCosign) {
    if (!cosignerEmail || !cosignerEmail.includes("@") || cosignerEmail === memberEmail) {
      return json(400, { ok: false, message: "Chybí e-mail spolupodepisujícího." }, origin);
    }
    const token = newToken();
    const expires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const tempPath = `temp/${crypto.randomUUID()}.pdf`;
    const { error: upErr } = await admin.storage
      .from(BUCKET)
      .upload(tempPath, pdfBytes, { contentType: "application/pdf", upsert: true });
    if (upErr) return json(500, { ok: false, message: "Dočasné uložení PDF selhalo." }, origin);

    const row = {
      template_id: templateId,
      template_version: template.version || 1,
      profile_id: userId,
      status: "awaiting_cosigner",
      typed_full_name: typedFullName,
      pdf_sha256: null,
      ip_address: ip,
      user_agent: userAgent,
      agreed_at: nowIso,
      signed_at: nowIso,
      cosigner_profile_id: cosignerProfileId,
      cosigner_email: cosignerEmail,
      cosigner_name: cosignerName || null,
      access_token: token,
      token_expires_at: expires,
      temp_pdf_path: tempPath,
      field_values: {},
      signed_pdf_path: null,
      signature_path: null,
    };
    const { data: event, error: insErr } = await admin
      .from("document_signatures")
      .insert([row])
      .select(SIGNATURE_SUMMARY)
      .single();
    if (insErr) {
      await admin.storage.from(BUCKET).remove([tempPath]);
      return json(500, { ok: false, message: "Pozvánku se nepodařilo uložit." }, origin);
    }

    const link = `${portalUrl()}/dokument/${token}`;
    const mail = await sendResend(resendKey, {
      from,
      to: [cosignerEmail],
      subject: `Spolupodpis dokumentu: ${template.title}`,
      html: `<p>Dobrý den${cosignerName ? ` ${escapeHtml(cosignerName)}` : ""},</p>
<p><strong>${escapeHtml(typedFullName)}</strong> podepsal/a dokument <strong>${escapeHtml(template.title)}</strong> a potřebuje váš spolupodpis.</p>
<p><a href="${link}">Otevřít a spolupodepsat</a> (platí 14 dní).</p>`,
      text: `Spolupodepište dokument ${template.title}: ${link}`,
    });
    if (!mail.ok) {
      console.error("cosign_mail_failed", mail.status);
      return json(502, { ok: false, message: "E-mail spolupodepisujícímu se nepodařilo odeslat." }, origin);
    }

    if (cosignerProfileId) {
      await admin.from("notifications").insert([
        {
          type: "document",
          title: `Spolupodpis: ${template.title}`,
          body: `${typedFullName} čeká na tvůj podpis.`,
          bucket_target: null,
          ref_id: String(event.id),
          created_by: userId,
          user_target: cosignerProfileId,
          push_only: false,
        },
      ]);
    }

    return json(200, { ok: true, event, status: "awaiting_cosigner" }, origin);
  }

  // Immediate finalize: email + audit, do not keep PDF
  const recipients = [INFO_EMAIL];
  if (hasMemberEmail) recipients.unshift(memberEmail);

  const mail = await sendResend(resendKey, {
    from,
    to: recipients,
    subject: `Podepsaný dokument: ${template.title}`,
    html: `<p>Dokument <strong>${escapeHtml(template.title)}</strong> (verze ${template.version}) byl elektronicky podepsán.</p>
<p>Podepsal/a: <strong>${escapeHtml(typedFullName)}</strong><br/>SHA-256: <code>${provisionalSha}</code></p>`,
    text: `Dokument ${template.title} v${template.version} podepsal/a ${typedFullName}. SHA-256: ${provisionalSha}`,
    attachments: [
      {
        filename: fileName,
        content: pdfBase64,
      },
    ],
  });
  if (!mail.ok) {
    console.error("sign_mail_failed", mail.status);
    return json(502, { ok: false, message: "E-mail s PDF se nepodařilo odeslat." }, origin);
  }

  const row = {
    template_id: templateId,
    template_version: template.version || 1,
    profile_id: userId,
    status: "signed",
    typed_full_name: typedFullName,
    pdf_sha256: provisionalSha,
    ip_address: ip,
    user_agent: userAgent,
    agreed_at: nowIso,
    signed_at: nowIso,
    field_values: {},
    signed_pdf_path: null,
    signature_path: null,
    temp_pdf_path: null,
  };
  const { data: event, error: insErr } = await admin
    .from("document_signatures")
    .insert([row])
    .select(SIGNATURE_SUMMARY)
    .single();
  if (insErr) return json(500, { ok: false, message: "Podpis se nepodařilo uložit." }, origin);

  return json(200, { ok: true, event, status: "signed", pdfSha256: provisionalSha }, origin);
});
