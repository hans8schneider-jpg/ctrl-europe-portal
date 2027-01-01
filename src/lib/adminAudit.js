export const AUDIT_ENTITY_LABELS = {
  member: "Člen",
  membership: "Členství",
  bucket: "Buňka",
  document: "Dokument",
  newsletter: "Newsletter",
  news: "Oznámení",
  event: "Akce",
  password: "Heslo",
};

export const AUDIT_ACTION_LABELS = {
  create: "Vytvoření",
  update: "Úprava",
  delete: "Smazání",
  send: "Odeslání",
  invite: "Pozvánka",
  remind: "Připomínka",
};

export const AUDIT_FIELD_LABELS = {
  name: "Jméno",
  role: "Role",
  layer: "Vrstva",
  bucket: "Buňka",
  secondary_bucket: "Další buňka",
  can_see_all_buckets: "Vidí všechny buňky",
  username: "Přihlašovací jméno",
  id: "ID",
  profile_id: "Člen",
  is_primary: "Hlavní buňka",
  kind: "Typ",
  sort_order: "Pořadí",
  is_active: "Aktivní",
  title: "Název",
  description: "Popis",
  category: "Kategorie",
  storage_path: "Soubor",
  page_count: "Počet stran",
  fields: "Pole PDF",
  active: "Aktivní",
  doc_kind: "Druh dokumentu",
  version: "Verze",
  form_schema: "Formulář",
  audience_type: "Komu",
  audience_buckets: "Buňky",
  audience_member_ids: "Členové",
  auto_assign_new_members: "Auto novým členům",
  deadline_at: "Termín",
  allows_revoke: "Povolit odvolání",
  body: "Text",
  tag: "Štítek",
  type: "Typ",
  date: "Datum",
  time: "Čas",
  target_user_id: "Člen",
  subject: "Předmět",
  html: "Obsah",
  mode: "Režim",
  group_key: "Skupina",
  template_name: "Šablona",
  recipient_count: "Příjemci",
  sent_count: "Odesláno",
  failed_count: "Selhalo",
  memberships: "Členství",
  global_layer: "Globální vrstva",
  external_email: "E-mail",
  external_name: "Jméno",
};

export function formatAuditValue(value) {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? "ano" : "ne";
  if (Array.isArray(value)) {
    if (!value.length) return "—";
    return value.map((item) => formatAuditValue(item)).join(", ");
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

export function auditChangeRows(changes) {
  if (!changes || typeof changes !== "object") return [];
  return Object.entries(changes).map(([field, diff]) => ({
    field,
    label: AUDIT_FIELD_LABELS[field] || field,
    from: formatAuditValue(diff?.from),
    to: formatAuditValue(diff?.to),
  }));
}
