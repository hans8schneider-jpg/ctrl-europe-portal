type Template = {
  active: boolean;
  doc_kind: string;
  form_schema: string | null;
  version: number;
};

export const SIGNATURE_SUMMARY =
  "id,template_id,template_version,profile_id,status,agreed_at,signed_at,pdf_sha256";

export function memberAction(template: Template) {
  if (!template.active) return null;
  if (["ack", "read"].includes(template.doc_kind)) return "ack";
  if (template.doc_kind === "guardian_event") return "invite_guardian_sign";
  if (template.doc_kind !== "sign") return null;
  return template.form_schema === "souhlas_akce" ? "invite_guardian_sign" : "sign";
}

export function needsCosigner(template: Template) {
  return template.form_schema === "predavaci" || template.form_schema === "plna_moc";
}

// The date is declared on the form; it is not an independently verified identity.
export function guardianRequired(template: Template, birthDate: unknown, now = new Date()) {
  if (!["vstupni", "prihlaska"].includes(template.form_schema ?? "")) return false;
  if (typeof birthDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const birth = new Date(birthDate);
  if (!Number.isFinite(birth.getTime()) || birth.toISOString().slice(0, 10) !== birthDate || birth > now) return null;
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(now.getUTCFullYear() - 18);
  return birth > cutoff;
}

export function invitationAction(template: Template | null, event: {
  status: string;
  template_version: number;
  token_expires_at: string | null;
  temp_pdf_path: string | null;
}, now = Date.now()) {
  if (!template?.active || template.version !== event.template_version ||
      !event.token_expires_at || !(Date.parse(event.token_expires_at) > now)) return null;
  if (event.status === "pending") return template.doc_kind === "external" ? "external_sign" : null;
  if (!event.temp_pdf_path?.startsWith("temp/")) return null;
  if (event.status === "awaiting_cosigner" && memberAction(template) === "sign" && needsCosigner(template)) {
    return "cosign";
  }
  if (event.status !== "awaiting_guardian") return null;
  if (memberAction(template) === "invite_guardian_sign") return "guardian_sign";
  if (memberAction(template) === "sign" && ["vstupni", "prihlaska"].includes(template.form_schema ?? "")) {
    return "approve";
  }
  return null;
}
