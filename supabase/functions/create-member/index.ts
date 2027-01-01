import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { writeAdminAudit } from "../_shared/adminAudit.ts";

const ALLOWED_ORIGINS = new Set([
  "http://localhost:3000",
  "https://www.ctrl-portal.xyz",
  "https://ctrl-portal.xyz",
  "https://ctrl-europe-portal.vercel.app",
]);

const LOGIN_DOMAIN = "users.ctrl.invalid";
const USERNAME_RE = /^[a-z0-9]+(?:\.[a-z0-9]+)+$/;
const GLOBAL_LAYERS = new Set(["admin", "developer", "pozorovatel"]);
const SPECIAL_LAYERS = ["predsednictvo", "zastupce_predsednictva", "vedouci", "clen"];
const TEAM_LAYERS = ["clen", "vedouci"];
const CALLER_LAYERS = new Set(["admin", "developer"]);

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

function cleanText(value: unknown, min: number, max: number) {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\s+/g, " ");
  if (text.length < min || text.length > max) return null;
  return text;
}

function normalizeUsername(value: unknown) {
  if (typeof value !== "string") return null;
  const username = value.trim().toLowerCase();
  if (!USERNAME_RE.test(username) || username.length > 64) return null;
  return username;
}

function normalizePassword(value: unknown) {
  if (typeof value !== "string") return null;
  if (value.length < 6 || value.length > 72) return null;
  if (/\s/.test(value)) return null;
  return value;
}

type Membership = { bucket: string; layer: string; is_primary: boolean };

function parseMemberships(
  value: unknown,
  buckets: Map<string, string>,
): Membership[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 30) return null;
  const rows: Membership[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const record = item as Record<string, unknown>;
    const bucket = typeof record.bucket === "string" ? record.bucket.trim() : "";
    const layer = typeof record.layer === "string" ? record.layer.trim() : "";
    const kind = buckets.get(bucket);
    if (!kind || seen.has(bucket)) return null;
    const allowed = kind === "special" ? SPECIAL_LAYERS : TEAM_LAYERS;
    if (!allowed.includes(layer)) return null;
    seen.add(bucket);
    rows.push({ bucket, layer, is_primary: rows.length === 0 });
  }
  return rows;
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
  if (!supabaseUrl || !serviceRoleKey) {
    console.error("missing_function_secret");
    return json(500, { message: "Člena se teď nepodařilo přidat." }, origin);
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
    .select("layer")
    .eq("id", callerId)
    .maybeSingle();
  if (callerError || !CALLER_LAYERS.has(caller?.layer ?? "")) {
    return json(403, { message: "Na tohle nemáš oprávnění." }, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json(400, { message: "Neplatný požadavek." }, origin);
  }

  const username = normalizeUsername(body.username);
  const password = normalizePassword(body.password);
  const name = cleanText(body.name, 1, 80);
  const role = cleanText(body.role, 1, 120);
  const rawLayer = body.global_layer;
  const globalLayer = rawLayer == null || rawLayer === ""
    ? null
    : (typeof rawLayer === "string" && GLOBAL_LAYERS.has(rawLayer) ? rawLayer : undefined);

  if (!username) return json(400, { message: "Přihlašovací jméno nemá správný tvar (jmeno.prijmeni)." }, origin);
  if (!password) return json(400, { message: "Heslo musí mít 6 až 72 znaků a nesmí obsahovat mezeru." }, origin);
  if (!name) return json(400, { message: "Vyplň jméno." }, origin);
  if (!role) return json(400, { message: "Vyplň roli v týmu." }, origin);
  if (globalLayer === undefined) return json(400, { message: "Neplatná globální vrstva." }, origin);

  const isAdminLayer = globalLayer === "admin";
  let memberships: Membership[] = [];
  if (!isAdminLayer) {
    const { data: bucketRows, error: bucketError } = await supabase
      .from("buckets")
      .select("name, kind")
      .eq("is_active", true);
    if (bucketError) return json(500, { message: "Člena se nepodařilo přidat." }, origin);
    const bucketKinds = new Map(
      (bucketRows ?? []).map((row) => [String(row.name), row.kind === "special" ? "special" : "team"]),
    );
    const parsed = parseMemberships(body.memberships, bucketKinds);
    if (!parsed) return json(400, { message: "Vyplň platné členství v buňkách." }, origin);
    memberships = parsed;
  }

  const { data: taken, error: takenError } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (takenError) return json(500, { message: "Člena se nepodařilo přidat." }, origin);
  if (taken) return json(409, { message: "Tohle přihlašovací jméno už existuje." }, origin);

  const email = `${username}@${LOGIN_DOMAIN}`;
  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  const userId = created?.user?.id;
  if (createError || !userId) {
    const code = (createError as { code?: string } | null)?.code ?? "";
    const message = createError?.message ?? "";
    if (code === "email_exists" || /already been registered/i.test(message)) {
      return json(409, { message: "Tohle přihlašovací jméno už existuje." }, origin);
    }
    if (code === "weak_password" || /password/i.test(message)) {
      return json(400, { message: "Heslo je příliš slabé. Zvol jiné, aspoň 6 znaků." }, origin);
    }
    console.error("create_user_failed", code || "unknown");
    return json(500, { message: "Účet se nepodařilo založit." }, origin);
  }

  const rollback = async () => {
    await supabase.from("profile_memberships").delete().eq("profile_id", userId);
    await supabase.from("profiles").delete().eq("id", userId);
    const { error: deleteError } = await supabase.auth.admin.deleteUser(userId);
    if (deleteError) console.error("rollback_auth_failed");
  };

  const { error: profileError } = await supabase.from("profiles").insert({
    id: userId,
    name,
    role,
    username,
    bucket: isAdminLayer ? "all" : memberships[0].bucket,
    layer: globalLayer,
  });
  if (profileError) {
    await rollback();
    if (profileError.code === "23505") {
      return json(409, { message: "Tohle přihlašovací jméno už existuje." }, origin);
    }
    console.error("profile_insert_failed", profileError.code);
    return json(500, { message: "Profil se nepodařilo uložit." }, origin);
  }

  if (!isAdminLayer) {
    const { error: membershipError } = await supabase.from("profile_memberships").insert(
      memberships.map((row) => ({
        profile_id: userId,
        bucket: row.bucket,
        layer: row.layer,
        is_primary: row.is_primary,
      })),
    );
    if (membershipError) {
      await rollback();
      console.error("membership_insert_failed", membershipError.code);
      return json(500, { message: "Členství se nepodařilo uložit." }, origin);
    }
  }

  // Auto-assign new members to document templates that opt in
  try {
    const { data: autoTpls } = await supabase
      .from("document_templates")
      .select("id, audience_member_ids, audience_type")
      .eq("active", true)
      .eq("auto_assign_new_members", true);
    for (const tpl of autoTpls || []) {
      const ids = Array.isArray(tpl.audience_member_ids) ? [...tpl.audience_member_ids] : [];
      if (!ids.includes(userId)) ids.push(userId);
      await supabase
        .from("document_templates")
        .update({
          audience_type: tpl.audience_type === "all" ? "members" : tpl.audience_type,
          audience_member_ids: ids,
        })
        .eq("id", tpl.id);
    }
  } catch (autoErr) {
    console.error("document_auto_assign_failed", autoErr);
  }

  await writeAdminAudit(supabase, {
    actorId: callerId,
    action: "create",
    entityType: "member",
    entityId: userId,
    entityLabel: name,
    summary: `Přidal člena ${name}`,
    changes: {
      name: { from: null, to: name },
      username: { from: null, to: username },
      role: { from: null, to: role },
      global_layer: { from: null, to: globalLayer },
      memberships: {
        from: null,
        to: isAdminLayer ? [] : memberships.map((row) => `${row.layer} · ${row.bucket}`),
      },
    },
  });

  return json(200, { created: true, username, name }, origin);
});
