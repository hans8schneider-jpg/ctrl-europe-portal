import { supabase } from "../supabase";

const GLOBAL_LAYERS = new Set(["admin", "developer", "pozorovatel"]);
const TEAM_LAYERS = new Set(["clen", "vedouci"]);
const SPECIAL_LAYERS = new Set([
  "predsednictvo",
  "zastupce_predsednictva",
  "vedouci",
  "clen",
]);

function fail(error) {
  if (error?.code === "42501" || /layer change not allowed|policy/i.test(error?.message || "")) {
    return "Na tohle nemáš oprávnění.";
  }
  return "Uložení se nepovedlo.";
}

function normalizeGlobalLayer(value) {
  return GLOBAL_LAYERS.has(value) ? value : null;
}

export async function saveMemberRights({
  actorId,
  members,
  member,
  globalLayer,
  seeAllBuckets,
  memberships,
}) {
  if (!member?.id) return { ok: false, message: "Vyber člověka." };
  if (String(actorId) === String(member.id)) {
    return { ok: false, message: "Svoje práva tady neměníš." };
  }

  const layer = normalizeGlobalLayer(globalLayer);
  const seeAll = Boolean(seeAllBuckets);
  const adminCount = (members || []).filter((row) => row.global_layer === "admin").length;
  if (member.global_layer === "admin" && layer !== "admin" && adminCount <= 1) {
    return { ok: false, message: "Poslednímu adminovi práva neber." };
  }

  if (layer === "admin") {
    const { error: profileError } = await supabase
      .from("profiles")
      .update({
        layer: "admin",
        can_see_all_buckets: seeAll,
        bucket: "all",
      })
      .eq("id", member.id);
    if (profileError) return { ok: false, message: fail(profileError) };

    const { error: dropError } = await supabase
      .from("profile_memberships")
      .delete()
      .eq("profile_id", member.id);
    if (dropError) return { ok: false, message: fail(dropError) };

    return {
      ok: true,
      patch: {
        global_layer: "admin",
        layer: "admin",
        can_see_all_buckets: seeAll,
        bucket: "all",
        memberships: [],
        profile_memberships: [],
      },
    };
  }

  const rows = (memberships || []).map((row) => ({
    bucket: typeof row.bucket === "string" ? row.bucket.trim() : "",
    layer: typeof row.layer === "string" ? row.layer.trim() : "",
  }));

  if (rows.some((row) => !row.bucket)) {
    return { ok: false, message: "Vyber buňku v každém řádku, nebo prázdný řádek smaž." };
  }
  if (!rows.length) return { ok: false, message: "Vyber aspoň jednu buňku." };
  if (new Set(rows.map((row) => row.bucket)).size !== rows.length) {
    return { ok: false, message: "Buňky se nesmí opakovat." };
  }

  const { data: bucketRows, error: bucketError } = await supabase
    .from("buckets")
    .select("name, kind")
    .eq("is_active", true);
  if (bucketError) return { ok: false, message: fail(bucketError) };

  const kinds = new Map(
    (bucketRows || []).map((row) => [row.name, row.kind === "special" ? "special" : "team"]),
  );
  for (const row of rows) {
    const kind = kinds.get(row.bucket);
    if (!kind) return { ok: false, message: "Některá buňka už v portálu není." };
    const allowed = kind === "special" ? SPECIAL_LAYERS : TEAM_LAYERS;
    if (!allowed.has(row.layer)) return { ok: false, message: "Neplatné postavení v buňce." };
  }

  const desired = rows.map((row, index) => ({
    profile_id: member.id,
    bucket: row.bucket,
    layer: row.layer,
    is_primary: index === 0,
  }));

  const { error: clearPrimaryError } = await supabase
    .from("profile_memberships")
    .update({ is_primary: false })
    .eq("profile_id", member.id)
    .eq("is_primary", true);
  if (clearPrimaryError) return { ok: false, message: fail(clearPrimaryError) };

  const { error: upsertError } = await supabase
    .from("profile_memberships")
    .upsert(desired, { onConflict: "profile_id,bucket" });
  if (upsertError) return { ok: false, message: fail(upsertError) };

  const keep = new Set(desired.map((row) => row.bucket));
  for (const current of member.memberships || []) {
    if (keep.has(current.bucket)) continue;
    const { error: dropError } = await supabase
      .from("profile_memberships")
      .delete()
      .eq("profile_id", member.id)
      .eq("bucket", current.bucket);
    if (dropError) return { ok: false, message: fail(dropError) };
  }

  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      layer,
      can_see_all_buckets: seeAll,
      bucket: desired[0].bucket,
    })
    .eq("id", member.id);
  if (profileError) return { ok: false, message: fail(profileError) };

  const highest = ["predsednictvo", "zastupce_predsednictva", "vedouci", "clen"].find((item) =>
    desired.some((row) => row.layer === item),
  );

  return {
    ok: true,
    patch: {
      global_layer: layer,
      layer: layer || highest || null,
      can_see_all_buckets: seeAll,
      bucket: desired[0].bucket,
      memberships: desired,
      profile_memberships: desired,
    },
  };
}
