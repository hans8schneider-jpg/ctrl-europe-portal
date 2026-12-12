import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "https://www.ctrl-portal.xyz",
  "https://ctrl-portal.xyz",
  "https://ctrl-europe-portal.vercel.app",
]);

const RECENT_CHANGE_MS = 15 * 60 * 1000;
const DEFAULT_FROM = "CTRL Europe <noreply@ctrleurope.com>";
const DEFAULT_PORTAL = "https://www.ctrl-portal.xyz";
const LOGIN_DOMAIN = "users.ctrl.invalid";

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

function escapeHtml(value: string) {
  return value.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char] || char));
}

function portalUrl() {
  const configured = Deno.env.get("PORTAL_URL")?.trim().replace(/\/$/, "");
  return configured || DEFAULT_PORTAL;
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("cs-CZ", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Prague",
  }).format(date);
}

function idempotencyKey(userId: string, updatedAt: string) {
  const stamp = updatedAt.replace(/[^a-zA-Z0-9]/g, "");
  return `password-changed/${userId}/${stamp}`.slice(0, 256);
}

function noticeEmail(name: string, when: string, profileLink: string) {
  const safeName = escapeHtml(name);
  const safeWhen = escapeHtml(when);
  const safeLink = escapeHtml(profileLink);
  return `<!DOCTYPE html>
<html lang="cs">
  <head>
    <meta charset="UTF-8" />
    <title>Heslo bylo změněno</title>
  </head>
  <body style="margin:0;padding:0;background:#f5f5f3;font-family:Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#0b1020;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f3;">
      <tr>
        <td align="center" style="padding:40px 20px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;">
            <tr>
              <td style="background:#0b1020;border-radius:12px 12px 0 0;padding:28px 32px;">
                <p style="margin:0 0 8px;font-family:Geist Mono,Consolas,monospace;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:#4a7bff;">CTRL portál</p>
                <h1 style="margin:0;font-size:26px;line-height:1.15;color:#f5f5f3;">Heslo bylo změněno</h1>
              </td>
            </tr>
            <tr>
              <td style="background:#ffffff;border:1px solid rgba(11,16,32,0.08);border-top:none;border-radius:0 0 12px 12px;padding:32px;">
                <p style="margin:0 0 12px;font-size:16px;line-height:1.5;">Ahoj ${safeName},</p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#4b5563;">heslo k tvému účtu v portálu CTRL se právě změnilo. Samotné heslo v tomhle mailu není.</p>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#0b1020;"><strong>Kdy:</strong> ${safeWhen}</p>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b5563;">Když jsi to byl ty, nic dalšího dělat nemusíš. Když ne, napiš správci spolku a heslo si hned změň znovu na Profilu.</p>
                <a href="${safeLink}" style="display:inline-block;background:#2a6bff;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:1px;padding:12px 18px;">OTEVŘÍT PROFIL</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function noticeText(name: string, when: string, profileLink: string) {
  return [
    `Ahoj ${name},`,
    "",
    "heslo k tvému účtu v portálu CTRL se právě změnilo. Samotné heslo v tomhle mailu není.",
    `Kdy: ${when}`,
    "",
    "Když jsi to byl ty, nic dalšího dělat nemusíš. Když ne, napiš správci spolku a heslo si hned změň znovu na Profilu.",
    profileLink,
  ].join("\n");
}

async function sendNotice(resendKey: string, from: string, to: string, html: string, text: string, key: string) {
  let lastStatus = 502;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: "Heslo bylo změněno — CTRL portál",
          html,
          text,
        }),
      });
      if (response.ok || (response.status !== 429 && response.status < 500)) return response;
      lastStatus = response.status;
    } catch (error) {
      console.error("resend_request_failed", error instanceof Error ? error.message : "network");
    }
    if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return new Response(null, { status: lastStatus });
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    if (!isAllowedOrigin(origin)) return new Response("Forbidden", { status: 403 });
    return new Response("ok", { status: 200, headers: corsHeaders(origin) });
  }

  if (req.method !== "POST") return json(405, { message: "Method not allowed" }, origin);
  if (origin && !isAllowedOrigin(origin)) return json(403, { message: "Forbidden" }, null);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!supabaseUrl || !serviceRoleKey || !resendKey) {
    console.error("missing_function_secret");
    return json(500, { sent: false, message: "Upozornění teď nejde odeslat." }, origin);
  }

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return json(401, { sent: false, message: "Nejsi přihlášený." }, origin);

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser(jwt);
  if (userError || !userData?.user) return json(401, { sent: false, message: "Nejsi přihlášený." }, origin);
  const userId = userData.user.id;

  const { data: adminData, error: adminError } = await supabase.auth.admin.getUserById(userId);
  const updatedAt = adminData?.user?.updated_at;
  if (adminError || !updatedAt) return json(500, { sent: false, message: "Upozornění se nepovedlo odeslat." }, origin);

  const changedAt = new Date(updatedAt).getTime();
  if (!Number.isFinite(changedAt) || Math.abs(Date.now() - changedAt) > RECENT_CHANGE_MS) {
    return json(409, { sent: false, message: "Heslo se právě nezměnilo." }, origin);
  }

  const { data: account, error: accountError } = await supabase
    .from("account_emails")
    .select("email, email_verified_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (accountError) return json(500, { sent: false, message: "Upozornění se nepovedlo odeslat." }, origin);

  const email = typeof account?.email === "string" ? account.email.trim().toLowerCase() : "";
  if (!account?.email_verified_at || !email || email.endsWith(`@${LOGIN_DOMAIN}`)) {
    return json(200, { sent: false, message: "Účet nemá ověřený e-mail." }, origin);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("name")
    .eq("id", userId)
    .maybeSingle();
  if (profileError || !profile) return json(403, { sent: false, message: "Profil k tomuhle přihlášení neexistuje." }, origin);

  const when = formatWhen(updatedAt);
  const link = `${portalUrl()}/profil`;
  const name = profile.name || "člene";
  const from = Deno.env.get("RESEND_FROM_EMAIL")?.trim() || DEFAULT_FROM;
  const response = await sendNotice(
    resendKey,
    from,
    email,
    noticeEmail(name, when, link),
    noticeText(name, when, link),
    idempotencyKey(userId, updatedAt),
  );

  if (!response.ok) {
    console.error("resend_failed", response.status);
    return json(502, { sent: false, message: "E-mail se nepodařilo odeslat." }, origin);
  }

  return json(200, { sent: true }, origin);
});
