import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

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
  if (!origin) return true;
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
  if (!origin || isAllowedOrigin(origin)) {
    headers.set("Access-Control-Allow-Origin", origin || "*");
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

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256Hex(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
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

async function memberRecipients(
  admin: ReturnType<typeof createClient>,
  profileId: string | null,
) {
  if (!profileId) return [] as string[];
  const { data: account } = await admin
    .from("account_emails")
    .select("email, email_verified_at")
    .eq("user_id", profileId)
    .maybeSingle();
  const email = typeof account?.email === "string" ? account.email.trim().toLowerCase() : "";
  if (account?.email_verified_at && email && !email.endsWith(`@${LOGIN_DOMAIN}`)) {
    return [email];
  }
  return [];
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return json(405, { ok: false, message: "Method not allowed" }, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!supabaseUrl || !serviceRoleKey || !resendKey) {
    return json(500, { ok: false, message: "Chybí konfigurace serveru." }, origin);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { ok: false, message: "Neplatné tělo." }, origin);
  }

  const action = String(body.action || "info");
  const token = String(body.token || "").trim();
  if (!token) return json(400, { ok: false, message: "Chybí token." }, origin);

  const { data: event, error: evErr } = await admin
    .from("document_signatures")
    .select("*, document_templates(*)")
    .eq("access_token", token)
    .maybeSingle();
  if (evErr || !event) return json(404, { ok: false, message: "Odkaz je neplatný." }, origin);

  const template = event.document_templates;
  const expired =
    event.token_expires_at && new Date(event.token_expires_at).getTime() < Date.now();
  const docKind = template?.doc_kind || "sign";
  const guardianMustSign = docKind === "guardian_event";

  if (action === "info") {
    let previewUrl: string | null = null;
    if (
      event.temp_pdf_path &&
      !expired &&
      ["awaiting_guardian", "awaiting_cosigner"].includes(event.status)
    ) {
      const { data: signed } = await admin.storage
        .from(BUCKET)
        .createSignedUrl(event.temp_pdf_path, 600);
      previewUrl = signed?.signedUrl || null;
    }

    let templatePreviewUrl: string | null = null;
    const storagePath = template?.storage_path || null;
    if (storagePath) {
      if (String(storagePath).startsWith("public:")) {
        const file = String(storagePath).replace(/^public:/, "");
        templatePreviewUrl = `${portalUrl()}/dokumenty/${encodeURIComponent(file)}`;
      } else {
        const { data: signed } = await admin.storage
          .from(BUCKET)
          .createSignedUrl(storagePath, 600);
        templatePreviewUrl = signed?.signedUrl || null;
      }
    }

    return json(
      200,
      {
        ok: true,
        title: template?.title || "Dokument",
        description: template?.description || "",
        status: event.status,
        expired: Boolean(expired),
        guardianNameHint: event.guardian_name || "",
        cosignerNameHint: event.cosigner_name || "",
        memberName: event.typed_full_name || event.external_name || "",
        previewUrl: previewUrl || templatePreviewUrl,
        templatePreviewUrl,
        storagePath,
        fields: template?.fields || [],
        docKind,
        formSchema: template?.form_schema || null,
        guardianMustSign,
        mode:
          event.status === "awaiting_cosigner"
            ? "cosign"
            : event.status === "awaiting_guardian"
              ? guardianMustSign
                ? "guardian_sign"
                : "guardian_approve"
              : event.status === "pending"
                ? "external_sign"
                : "done",
      },
      origin,
    );
  }

  if (action === "approve") {
    if (expired) return json(410, { ok: false, message: "Odkaz vypršel." }, origin);
    if (event.status !== "awaiting_guardian") {
      return json(409, { ok: false, message: "Dokument už byl zpracován." }, origin);
    }
    if (guardianMustSign) {
      return json(400, { ok: false, message: "Tento dokument vyžaduje podpis, ne jen schválení." }, origin);
    }
    const guardianName = String(body.guardianName || "").trim();
    if (guardianName.length < 3) {
      return json(400, { ok: false, message: "Vyplň jméno zákonného zástupce." }, origin);
    }

    let pdfBytes: Uint8Array;
    let pdfBase64 = String(body.pdfBase64 || "");
    if (pdfBase64) {
      pdfBytes = base64ToBytes(pdfBase64);
    } else {
      if (!event.temp_pdf_path) {
        return json(500, { ok: false, message: "Dočasné PDF už není k dispozici." }, origin);
      }
      const { data: fileData, error: dlErr } = await admin.storage
        .from(BUCKET)
        .download(event.temp_pdf_path);
      if (dlErr || !fileData) {
        return json(500, { ok: false, message: "PDF se nepodařilo načíst." }, origin);
      }
      pdfBytes = new Uint8Array(await fileData.arrayBuffer());
      pdfBase64 = bytesToBase64(pdfBytes);
    }

    const pdfSha = await sha256Hex(pdfBytes);
    const from = Deno.env.get("RESEND_FROM_EMAIL")?.trim() || DEFAULT_FROM;
    const fileName = `${(template?.title || "dokument").replace(/[^\w\-]+/g, "_")}_schvaleno.pdf`;

    const recipients = [
      INFO_EMAIL,
      ...(event.guardian_email ? [event.guardian_email] : []),
      ...(await memberRecipients(admin, event.profile_id)),
    ];
    const uniqueRecipients = [...new Set(recipients.filter(Boolean))];
    const mail = await sendResend(resendKey, {
      from,
      to: uniqueRecipients,
      subject: `Schválený dokument: ${template?.title || "Dokument"}`,
      html: `<p>Dokument <strong>${escapeHtml(template?.title || "")}</strong> byl schválen zákonným zástupcem <strong>${escapeHtml(guardianName)}</strong>.</p>
<p>Člen / žadatel: ${escapeHtml(event.typed_full_name || "—")}<br/>SHA-256: <code>${pdfSha}</code></p>`,
      text: `Schváleno: ${template?.title}. Zákonný zástupce: ${guardianName}. SHA-256: ${pdfSha}`,
      attachments: [{ filename: fileName, content: pdfBase64 }],
    });
    if (!mail.ok) {
      console.error("approve_mail_failed", mail.status);
      return json(502, { ok: false, message: "Odeslání e-mailu selhalo." }, origin);
    }

    if (event.temp_pdf_path) {
      await admin.storage.from(BUCKET).remove([event.temp_pdf_path]);
    }
    // Soft GDPR: clear guardian contact after send; audit keeps member name + hash
    const { data: updated, error: updErr } = await admin
      .from("document_signatures")
      .update({
        status: "approved",
        pdf_sha256: pdfSha,
        guardian_name: null,
        guardian_email: null,
        temp_pdf_path: null,
        access_token: null,
        token_expires_at: null,
        signed_at: new Date().toISOString(),
        field_values: {},
      })
      .eq("id", event.id)
      .select("*")
      .single();
    if (updErr) return json(500, { ok: false, message: updErr.message }, origin);
    return json(200, { ok: true, event: updated }, origin);
  }

  if (action === "guardian_sign" || action === "cosign") {
    if (expired) return json(410, { ok: false, message: "Odkaz vypršel." }, origin);
    const expected =
      action === "cosign" ? "awaiting_cosigner" : "awaiting_guardian";
    if (event.status !== expected) {
      return json(409, { ok: false, message: "Dokument už byl zpracován." }, origin);
    }
    if (action === "guardian_sign" && !guardianMustSign) {
      return json(400, { ok: false, message: "Použij schválení, ne podpis." }, origin);
    }

    const typedFullName = String(body.typedFullName || body.guardianName || "").trim();
    const pdfBase64 = String(body.pdfBase64 || "");
    if (typedFullName.length < 3 || !pdfBase64) {
      return json(400, { ok: false, message: "Vyplň jméno a podpis (PDF)." }, origin);
    }

    const pdfBytes = base64ToBytes(pdfBase64);
    const pdfSha = await sha256Hex(pdfBytes);
    const from = Deno.env.get("RESEND_FROM_EMAIL")?.trim() || DEFAULT_FROM;
    const fileName = `${(template?.title || "dokument").replace(/[^\w\-]+/g, "_")}_podepsano.pdf`;

    const recipients = [INFO_EMAIL];
    if (action === "guardian_sign" && event.guardian_email) recipients.push(event.guardian_email);
    if (action === "cosign" && event.cosigner_email) recipients.push(event.cosigner_email);
    recipients.push(...(await memberRecipients(admin, event.profile_id)));

    const mail = await sendResend(resendKey, {
      from,
      to: [...new Set(recipients.filter(Boolean))],
      subject:
        action === "cosign"
          ? `Spolupodepsaný dokument: ${template?.title || "Dokument"}`
          : `Podepsaný dokument: ${template?.title || "Dokument"}`,
      html:
        action === "cosign"
          ? `<p>Dokument <strong>${escapeHtml(template?.title || "")}</strong> byl spolupodepsán.</p>
<p>První podpis: ${escapeHtml(event.typed_full_name || "—")}<br/>Spolupodpis: ${escapeHtml(typedFullName)}<br/>SHA-256: <code>${pdfSha}</code></p>`
          : `<p>Dokument <strong>${escapeHtml(template?.title || "")}</strong> podepsal zákonný zástupce <strong>${escapeHtml(typedFullName)}</strong>.</p>
<p>Účastník: ${escapeHtml(event.typed_full_name || "—")}<br/>SHA-256: <code>${pdfSha}</code></p>`,
      text: `Dokument ${template?.title} — ${typedFullName}. SHA-256: ${pdfSha}`,
      attachments: [{ filename: fileName, content: pdfBase64 }],
    });
    if (!mail.ok) {
      console.error("public_sign_mail_failed", mail.status);
      return json(502, { ok: false, message: "Odeslání e-mailu selhalo." }, origin);
    }

    if (event.temp_pdf_path) {
      await admin.storage.from(BUCKET).remove([event.temp_pdf_path]);
    }

    const patch =
      action === "cosign"
        ? {
            status: "signed",
            pdf_sha256: pdfSha,
            cosigner_name: typedFullName,
            cosigner_email: null,
            cosigner_signed_at: new Date().toISOString(),
            temp_pdf_path: null,
            access_token: null,
            token_expires_at: null,
            field_values: {},
          }
        : {
            status: "approved",
            pdf_sha256: pdfSha,
            guardian_name: null,
            guardian_email: null,
            signed_at: new Date().toISOString(),
            temp_pdf_path: null,
            access_token: null,
            token_expires_at: null,
            field_values: {},
          };

    const { data: updated, error: updErr } = await admin
      .from("document_signatures")
      .update(patch)
      .eq("id", event.id)
      .select("*")
      .single();
    if (updErr) return json(500, { ok: false, message: updErr.message }, origin);
    return json(200, { ok: true, event: updated }, origin);
  }

  if (action === "external_sign") {
    if (expired) return json(410, { ok: false, message: "Odkaz vypršel." }, origin);
    if (event.status !== "pending") {
      return json(409, { ok: false, message: "Dokument už byl zpracován." }, origin);
    }
    const typedFullName = String(body.typedFullName || "").trim();
    const pdfBase64 = String(body.pdfBase64 || "");
    if (typedFullName.length < 3 || !pdfBase64) {
      return json(400, { ok: false, message: "Vyplň jméno a podpis." }, origin);
    }
    const from = Deno.env.get("RESEND_FROM_EMAIL")?.trim() || DEFAULT_FROM;
    const fileName = `${(template?.title || "dokument").replace(/[^\w\-]+/g, "_")}_podepsano.pdf`;
    const recipients = [INFO_EMAIL];
    if (event.external_email) recipients.push(event.external_email);

    const pdfBytes = base64ToBytes(pdfBase64);
    const pdfSha = await sha256Hex(pdfBytes);

    const mail = await sendResend(resendKey, {
      from,
      to: [...new Set(recipients)],
      subject: `Podepsaný dokument: ${template?.title || "Dokument"}`,
      html: `<p>Externí podpis dokumentu <strong>${escapeHtml(template?.title || "")}</strong>.</p>
<p>Podepsal/a: ${escapeHtml(typedFullName)}<br/>SHA-256: <code>${pdfSha}</code></p>`,
      text: `Externí podpis ${template?.title}: ${typedFullName}. SHA-256: ${pdfSha}`,
      attachments: [{ filename: fileName, content: pdfBase64 }],
    });
    if (!mail.ok) return json(502, { ok: false, message: "Odeslání e-mailu selhalo." }, origin);

    if (event.temp_pdf_path) {
      await admin.storage.from(BUCKET).remove([event.temp_pdf_path]);
    }
    const { data: updated, error: updErr } = await admin
      .from("document_signatures")
      .update({
        status: "signed",
        typed_full_name: typedFullName,
        external_name: typedFullName,
        pdf_sha256: pdfSha,
        temp_pdf_path: null,
        access_token: null,
        token_expires_at: null,
        signed_at: new Date().toISOString(),
        agreed_at: new Date().toISOString(),
        field_values: {},
      })
      .eq("id", event.id)
      .select("*")
      .single();
    if (updErr) return json(500, { ok: false, message: updErr.message }, origin);
    return json(200, { ok: true, event: updated }, origin);
  }

  return json(400, { ok: false, message: "Neznámá akce." }, origin);
});
