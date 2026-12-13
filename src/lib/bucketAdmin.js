import { BUCKET_COLOR_PRESETS } from "../constants/buckets";
import { bucketToSlug } from "./bucketSlug";
import { supabase } from "../supabase";

export const LOCKED_BUCKETS = ["Předsednictvo", "Rada zástupců", "Developeři"];

function fail(error, fallback) {
  if (error?.code === "23505") return "Tahle buňka už existuje.";
  if (error?.code === "42501" || /policy/i.test(error?.message || "")) {
    return "Na tohle nemáš oprávnění.";
  }
  return fallback;
}

function colorColumns(presetId) {
  const preset = BUCKET_COLOR_PRESETS.find((item) => item.id === presetId) || BUCKET_COLOR_PRESETS[0];
  return {
    av_cls: preset.av_cls,
    dot_cls: preset.dot_cls,
    member_av_cls: preset.member_av_cls,
    leader_ring_cls: preset.leader_ring_cls,
    organ_badge_cls: preset.organ_badge_cls,
    stat_text_cls: preset.stat_text_cls,
  };
}

export function normalizeBucketName(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

export async function saveBucket({ name, kind, colorId, rows }) {
  const trimmed = normalizeBucketName(name);
  if (trimmed.length < 2 || trimmed.length > 40) {
    return { ok: false, message: "Název musí mít 2 až 40 znaků." };
  }
  if (trimmed.toLowerCase() === "all") {
    return { ok: false, message: "Tenhle název nejde použít." };
  }
  const nextKind = kind === "special" ? "special" : "team";
  const slug = bucketToSlug(trimmed);
  if (!slug) return { ok: false, message: "Název musí obsahovat písmeno nebo číslo." };

  const list = rows || [];
  const active = list.filter((row) => row.is_active !== false);
  if (active.some((row) => row.name === trimmed)) {
    return { ok: false, message: "Tahle buňka už existuje." };
  }
  if (active.some((row) => row.name !== trimmed && bucketToSlug(row.name) === slug)) {
    return { ok: false, message: "Buňka s podobným názvem už existuje." };
  }

  const sortOrder = Math.max(0, ...list.map((row) => Number(row.sort_order) || 0)) + 10;
  const colors = colorColumns(colorId);
  const inactive = list.find((row) => row.name === trimmed && row.is_active === false);
  const payload = {
    kind: nextKind,
    sort_order: sortOrder,
    is_active: true,
    ...colors,
  };

  if (inactive) {
    const { data, error } = await supabase
      .from("buckets")
      .update(payload)
      .eq("id", inactive.id)
      .select("id, name, kind, sort_order, is_active")
      .single();
    if (error) return { ok: false, message: fail(error, "Buňku se nepodařilo přidat.") };
    return { ok: true, row: data };
  }

  const { data, error } = await supabase
    .from("buckets")
    .insert({ name: trimmed, ...payload })
    .select("id, name, kind, sort_order, is_active")
    .single();
  if (error) return { ok: false, message: fail(error, "Buňku se nepodařilo přidat.") };
  return { ok: true, row: data };
}

export async function retireBucket(name, members) {
  const bucket = normalizeBucketName(name);
  if (!bucket) return { ok: false, message: "Vyber buňku." };
  if (LOCKED_BUCKETS.includes(bucket)) {
    return { ok: false, message: "Tuhle buňku portál potřebuje, nejde smazat." };
  }

  const affected = (members || []).filter(
    (member) =>
      member.bucket === bucket ||
      (member.memberships || []).some((row) => row.bucket === bucket),
  );

  const { error: dropError } = await supabase
    .from("profile_memberships")
    .delete()
    .eq("bucket", bucket);
  if (dropError) return { ok: false, message: fail(dropError, "Členy se nepodařilo odebrat.") };

  for (const member of affected) {
    const remaining = (member.memberships || []).filter((row) => row.bucket !== bucket);
    const keptPrimary = (member.memberships || []).find(
      (row) => row.is_primary && row.bucket !== bucket,
    );
    const nextBucket = keptPrimary?.bucket || remaining[0]?.bucket || "all";
    if (!keptPrimary && remaining[0]) {
      const { error } = await supabase
        .from("profile_memberships")
        .update({ is_primary: true })
        .eq("profile_id", member.id)
        .eq("bucket", remaining[0].bucket);
      if (error) return { ok: false, message: fail(error, "Členy se nepodařilo přesunout.") };
    }
    const { error } = await supabase
      .from("profiles")
      .update({ bucket: nextBucket })
      .eq("id", member.id);
    if (error) return { ok: false, message: fail(error, "Členy se nepodařilo přesunout.") };
  }

  const { error } = await supabase
    .from("buckets")
    .update({ is_active: false })
    .eq("name", bucket);
  if (error) return { ok: false, message: fail(error, "Buňku se nepodařilo smazat.") };
  return { ok: true };
}
