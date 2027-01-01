import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

type AuditAction = "create" | "update" | "delete" | "send" | "invite" | "remind";
type AuditEntity =
  | "member"
  | "membership"
  | "bucket"
  | "document"
  | "newsletter"
  | "news"
  | "event"
  | "password";

export async function writeAdminAudit(
  supabase: SupabaseClient,
  entry: {
    actorId: string;
    action: AuditAction;
    entityType: AuditEntity;
    entityId?: string | null;
    entityLabel?: string | null;
    summary: string;
    changes?: Record<string, { from: unknown; to: unknown }>;
  },
) {
  const { data: actor } = await supabase
    .from("profiles")
    .select("name, layer")
    .eq("id", entry.actorId)
    .maybeSingle();

  const { error } = await supabase.from("admin_audit_log").insert({
    actor_id: entry.actorId,
    actor_name: actor?.name ?? null,
    actor_layer: actor?.layer ?? null,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId ?? null,
    entity_label: entry.entityLabel ?? null,
    summary: entry.summary,
    changes: entry.changes ?? {},
  });
  if (error) console.error("admin_audit_failed", error.code);
}
