import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "https://www.ctrl-portal.xyz",
  "https://ctrl-portal.xyz",
  "https://ctrl-europe-portal.vercel.app",
]);

const ACTIONS = new Set(["send", "confirm"]);
const CODE_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;
const DEFAULT_FROM = "CTRL Europe <noreply@ctrleurope.com>";
const LOGIN_DOMAIN = "users.ctrl.invalid";

function corsHeaders(origin: string | null): Headers {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (origin && ALLOWED_ORIGINS.has(origin)) {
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

function normalizeEmail(value: unknown) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 6 || email.length > 200) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (email.endsWith(`@${LOGIN_DOMAIN}`)) return null;
  return email;
}

function normalizeCode(value: unknown) {
  if (typeof value !== "string") return null;
  const code = value.trim();
  if (!/^\d{6}$/.test(code)) return null;
  return code;
}

function bytesToBase64(bytes: ArrayBuffer) {
  const view = new Uint8Array(bytes);
  let binary = "";
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function randomSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToBase64(bytes.buffer);
}

function randomCode() {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(bytes[0] % 1000000).padStart(6, "0");
}

async function hashCode(secret: string, salt: string, userId: string, email: string, code: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${salt}:${userId}:${email}:${code}`),
  );
  return bytesToBase64(signature);
}

function hashesMatch(left: string, right: string) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

function codeEmail(name: string, code: string) {
  const safeName = name.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char] || char));
  return `<!DOCTYPE html>
<html lang="cs">
  <body style="margin:0;padding:0;background:#f5f5f3;font-family:Geist,-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#0b1020;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f3;">
      <tr>
        <td align="center" style="padding:40px 20px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;">
            <tr>
              <td style="background:#0b1020;border-radius:12px 12px 0 0;padding:28px 32px;">
                <p style="margin:0 0 8px;font-family:Geist Mono,Consolas,monospace;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:#4a7bff;">CTRL portál</p>
                <h1 style="margin:0;font-size:26px;line-height:1.15;color:#f5f5f3;">Ověření e-mailu</h1>
              </td>
            </tr>
            <tr>
              <td style="background:#ffffff;border:1px solid rgba(11,16,32,0.08);border-top:none;border-radius:0 0 12px 12px;padding:32px;">
                <p style="margin:0 0 12px;font-size:16px;line-height:1.5;">Ahoj ${safeName},</p>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#4b5563;">Tímhle kódem potvrdíš e-mail u účtu v portálu. Platí 15 minut. Když jsi o něj nežádal, mail ignoruj.</p>
                <p style="margin:0;font-family:Geist Mono,Consolas,monospace;font-size:32px;letter-spacing:8px;font-weight:700;color:#0b1020;">${code}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    if (!origin || !ALLOWED_ORIGINS.has(origin)) return new Response("Forbidden", { status: 403 });
    return new Response("ok", { status: 200, headers: corsHeaders(origin) });
  }

  if (req.method !== "POST") return json(405, { message: "Method not allowed" }, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json(403, { message: "Forbidden" }, null);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!supabaseUrl || !serviceRoleKey || !resendKey) {
    console.error("missing_function_secret");
    return json(500, { message: "Ověření teď nejde odeslat. Zkus to později." }, origin);
  }

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return json(401, { message: "Nejsi přihlášený." }, origin);

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser(jwt);
  if (userError || !userData?.user) return json(401, { message: "Nejsi přihlášený." }, origin);
  const userId = userData.user.id;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { message: "Neplatný požadavek." }, origin);
  }

  const action = String(body?.action || "");
  if (!ACTIONS.has(action)) return json(400, { message: "Neplatný požadavek." }, origin);

  const email = normalizeEmail(body.email);
  if (!email) return json(400, { message: "Zadej platný e-mail." }, origin);

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, name")
    .eq("id", userId)
    .maybeSingle();
  if (profileError || !profile) return json(403, { message: "Profil k tomuhle přihlášení neexistuje." }, origin);

  const { data: taken, error: takenError } = await supabase
    .from("account_emails")
    .select("user_id")
    .eq("email", email)
    .neq("user_id", userId)
    .limit(1);
  if (takenError) return json(500, { message: "Ověření se nepovedlo. Zkus to znovu." }, origin);
  if (taken && taken.length > 0) return json(409, { message: "Tenhle e-mail už je u jiného účtu." }, origin);

  if (action === "send") {
    const { data: current, error: currentError } = await supabase
      .from("email_verifications")
      .select("sent_at")
      .eq("user_id", userId)
      .maybeSingle();
    if (currentError) return json(500, { message: "Ověření se nepovedlo. Zkus to znovu." }, origin);
    if (current?.sent_at && Date.now() - new Date(current.sent_at).getTime() < RESEND_COOLDOWN_MS) {
      return json(429, { message: "Počkej chvíli a kód pošli znovu." }, origin);
    }

    const code = randomCode();
    const salt = randomSalt();
    const codeHash = await hashCode(serviceRoleKey, salt, userId, email, code);
    const { error: saveError } = await supabase.from("email_verifications").upsert({
      user_id: userId,
      email,
      code_salt: salt,
      code_hash: codeHash,
      expires_at: new Date(Date.now() + CODE_TTL_MS).toISOString(),
      attempts: 0,
      sent_at: new Date().toISOString(),
    });
    if (saveError) return json(500, { message: "Ověření se nepovedlo. Zkus to znovu." }, origin);

    const from = Deno.env.get("RESEND_FROM_EMAIL")?.trim() || DEFAULT_FROM;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Ověřovací kód — CTRL portál",
        html: codeEmail(profile.name || "člene", code),
      }),
    });

    if (!response.ok) {
      await supabase.from("email_verifications").delete().eq("user_id", userId);
      console.error("resend_failed", response.status);
      return json(502, { message: "E-mail se nepodařilo odeslat. Zkus to znovu." }, origin);
    }

    return json(200, { ok: true }, origin);
  }

  const code = normalizeCode(body.code);
  if (!code) return json(400, { message: "Zadej šestimístný kód." }, origin);

  const { data: pending, error: pendingError } = await supabase
    .from("email_verifications")
    .select("email, code_salt, code_hash, expires_at, attempts")
    .eq("user_id", userId)
    .maybeSingle();
  if (pendingError) return json(500, { message: "Ověření se nepovedlo. Zkus to znovu." }, origin);
  if (!pending || pending.email !== email) return json(400, { message: "Nejdřív si nech poslat kód na tenhle e-mail." }, origin);
  if (new Date(pending.expires_at).getTime() < Date.now() || pending.attempts >= MAX_ATTEMPTS) {
    await supabase.from("email_verifications").delete().eq("user_id", userId);
    return json(400, { message: "Kód už neplatí. Pošli si nový." }, origin);
  }

  const expected = await hashCode(serviceRoleKey, pending.code_salt, userId, email, code);
  if (!hashesMatch(expected, pending.code_hash)) {
    const attempts = pending.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await supabase.from("email_verifications").delete().eq("user_id", userId);
      return json(400, { message: "Příliš mnoho pokusů. Pošli si nový kód." }, origin);
    }
    await supabase.from("email_verifications").update({ attempts }).eq("user_id", userId);
    return json(400, { message: "Kód nesedí." }, origin);
  }

  const verifiedAt = new Date().toISOString();
  const { error: activateError } = await supabase.from("account_emails").upsert({
    user_id: userId,
    email,
    email_verified_at: verifiedAt,
  });
  if (activateError) {
    if (activateError.code === "23505") return json(409, { message: "Tenhle e-mail už je u jiného účtu." }, origin);
    return json(500, { message: "Účet se nepodařilo aktivovat. Zkus to znovu." }, origin);
  }

  await supabase.from("email_verifications").delete().eq("user_id", userId);
  return json(200, { ok: true, email_verified_at: verifiedAt }, origin);
});
