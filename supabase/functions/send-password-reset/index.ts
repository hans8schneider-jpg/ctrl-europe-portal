import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "https://www.ctrl-portal.xyz",
  "https://ctrl-portal.xyz",
  "https://ctrl-europe-portal.vercel.app",
]);

const ACTIONS = new Set(["readiness", "send"]);
const PORTAL_USERS_ROLE = "Head of Technology and Digital";
const LOGIN_DOMAIN = "users.ctrl.invalid";
const DEFAULT_FROM = "CTRL Europe <noreply@ctrleurope.com>";
const DEFAULT_PORTAL = "https://www.ctrl-portal.xyz";
const COOLDOWN_MS = 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const HOURLY_LIMIT = 5;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function resetPageLink(token: string) {
  return `${portalUrl()}/obnovit-heslo?token=${encodeURIComponent(token)}`;
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

function canReceiveReset(email: unknown, verifiedAt: unknown) {
  if (typeof email !== "string" || !verifiedAt) return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.endsWith(`@${LOGIN_DOMAIN}`)) return false;
  return true;
}

function resetEmail(name: string, link: string) {
  const safeName = escapeHtml(name);
  const safeLink = escapeHtml(link);
  return `<!DOCTYPE html>
<html lang="cs">
  <head>
    <meta charset="UTF-8" />
    <title>Nastavení nového hesla</title>
  </head>
  <body style="margin:0;padding:0;background:#f5f5f3;font-family:Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#0b1020;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f3;">
      <tr>
        <td align="center" style="padding:40px 20px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;">
            <tr>
              <td style="background:#0b1020;border-radius:12px 12px 0 0;padding:28px 32px;">
                <p style="margin:0 0 8px;font-family:Geist Mono,Consolas,monospace;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:#4a7bff;">CTRL portál</p>
                <h1 style="margin:0;font-size:26px;line-height:1.15;color:#f5f5f3;">Nastavení nového hesla</h1>
              </td>
            </tr>
            <tr>
              <td style="background:#ffffff;border:1px solid rgba(11,16,32,0.08);border-top:none;border-radius:0 0 12px 12px;padding:32px;">
                <p style="margin:0 0 12px;font-size:16px;line-height:1.5;">Ahoj ${safeName},</p>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#4b5563;">správa portálu ti poslala odkaz, na kterém si nastavíš nové heslo. Samotné heslo v tomhle mailu není.</p>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b5563;">Odkaz platí omezenou dobu a jde použít jen jednou. Když jsi o něj nežádal, mail ignoruj.</p>
                <a href="${safeLink}" style="display:inline-block;background:#2a6bff;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;letter-spacing:1px;padding:12px 18px;">NASTAVIT HESLO</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function resetText(name: string, link: string) {
  return [
    `Ahoj ${name},`,
    "",
    "správa portálu ti poslala odkaz, na kterém si nastavíš nové heslo. Samotné heslo v tomhle mailu není.",
    "",
    "Odkaz platí omezenou dobu a jde použít jen jednou. Když jsi o něj nežádal, mail ignoruj.",
    link,
  ].join("\n");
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
    return json(500, { message: "Reset hesla teď nejde odeslat." }, origin);
  }

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return json(401, { message: "Nejsi přihlášený." }, origin);

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const userResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${jwt}`,
      apikey: serviceRoleKey,
    },
  });
  if (!userResponse.ok) return json(401, { message: "Nejsi přihlášený." }, origin);
  const userJson = await userResponse.json();
  const callerId = typeof userJson?.id === "string" ? userJson.id : "";
  if (!callerId) return json(401, { message: "Nejsi přihlášený." }, origin);

  const { data: caller, error: callerError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", callerId)
    .maybeSingle();
  if (callerError || caller?.role?.trim() !== PORTAL_USERS_ROLE) {
    return json(403, { message: "Na tohle nemáš oprávnění." }, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { message: "Neplatný požadavek." }, origin);
  }

  const action = String(body?.action || "");
  if (!ACTIONS.has(action)) return json(400, { message: "Neplatný požadavek." }, origin);

  if (action === "readiness") {
    const { data: accounts, error: accountsError } = await supabase
      .from("account_emails")
      .select("user_id, email, email_verified_at");
    if (accountsError) return json(500, { message: "Seznam účtů se nepodařilo načíst." }, origin);
    const readyIds = (accounts ?? [])
      .filter((row) => canReceiveReset(row.email, row.email_verified_at))
      .map((row) => row.user_id);
    return json(200, { ready_ids: readyIds }, origin);
  }

  const targetId = body.user_id;
  if (!isUuid(targetId)) return json(400, { message: "Neplatný uživatel." }, origin);

  const { data: target, error: targetError } = await supabase
    .from("profiles")
    .select("id, name")
    .eq("id", targetId)
    .maybeSingle();
  if (targetError) return json(500, { message: "Reset hesla se nepovedlo odeslat." }, origin);
  if (!target) return json(404, { message: "Uživatel neexistuje." }, origin);

  const { data: account, error: accountError } = await supabase
    .from("account_emails")
    .select("email, email_verified_at")
    .eq("user_id", targetId)
    .maybeSingle();
  if (accountError) return json(500, { message: "Reset hesla se nepovedlo odeslat." }, origin);
  const email = typeof account?.email === "string" ? account.email.trim().toLowerCase() : "";
  if (!canReceiveReset(email, account?.email_verified_at)) {
    return json(409, { message: "Účet nemá ověřený e-mail, kam reset poslat." }, origin);
  }

  const since = new Date(Date.now() - HOUR_MS).toISOString();
  const { data: recent, error: recentError } = await supabase
    .from("password_reset_sends")
    .select("sent_at")
    .eq("target_user_id", targetId)
    .gte("sent_at", since)
    .order("sent_at", { ascending: false });
  if (recentError) return json(500, { message: "Reset hesla se nepovedlo odeslat." }, origin);
  const latest = recent?.[0]?.sent_at ? new Date(recent[0].sent_at).getTime() : 0;
  if (latest && Date.now() - latest < COOLDOWN_MS) {
    return json(429, { message: "Počkej minutu a odkaz pošli znovu." }, origin);
  }
  if ((recent?.length ?? 0) >= HOURLY_LIMIT) {
    return json(429, { message: "Tomuhle účtu už za poslední hodinu odešlo víc resetů." }, origin);
  }

  const { data: authUser, error: authUserError } = await supabase.auth.admin.getUserById(targetId);
  const loginEmail = authUser?.user?.email ?? "";
  if (authUserError || !loginEmail) return json(500, { message: "Reset hesla se nepovedlo odeslat." }, origin);

  const redirectTo = `${portalUrl()}/obnovit-heslo`;
  const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
    type: "recovery",
    email: loginEmail,
    options: { redirectTo },
  });
  const hashedToken = linkData?.properties?.hashed_token;
  if (linkError || !hashedToken) {
    console.error("recovery_link_failed");
    return json(500, { message: "Odkaz na nové heslo se nepodařilo vytvořit." }, origin);
  }
  const actionLink = resetPageLink(hashedToken);

  const from = Deno.env.get("RESEND_FROM_EMAIL")?.trim() || DEFAULT_FROM;
  const sentAt = new Date().toISOString();
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `password-reset/${targetId}/${sentAt}`.slice(0, 256),
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Nastavení nového hesla — CTRL portál",
      html: resetEmail(target.name || "člene", actionLink),
      text: resetText(target.name || "člene", actionLink),
    }),
  });

  if (!response.ok) {
    console.error("resend_failed", response.status);
    return json(502, { message: "E-mail se nepodařilo odeslat." }, origin);
  }

  const { error: logError } = await supabase.from("password_reset_sends").insert({
    target_user_id: targetId,
    sent_by: callerId,
    sent_at: sentAt,
  });
  if (logError) console.error("reset_log_failed");

  return json(200, { sent: true }, origin);
});
