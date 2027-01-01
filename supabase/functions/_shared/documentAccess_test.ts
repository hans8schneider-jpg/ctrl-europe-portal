import { guardianRequired, invitationAction, memberAction, needsCosigner } from "./documentAccess.ts";

function equal(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error(`Expected ${expected}, got ${actual}`);
}

const now = Date.parse("2027-01-01T10:00:00Z");
const template = { active: true, version: 2, doc_kind: "sign", form_schema: "prihlaska" };
const invite = {
  template_version: 2, status: "awaiting_guardian",
  temp_pdf_path: "temp/test.pdf", token_expires_at: "2027-01-02T00:00:00Z",
};

Deno.test("Only the action matching the template may be started", () => {
  equal(memberAction(template), "sign");
  equal(memberAction({ ...template, active: false }), null);
  equal(memberAction({ ...template, doc_kind: "external" }), null);
  equal(memberAction({ ...template, doc_kind: "read" }), "ack");
  equal(memberAction({ ...template, form_schema: "souhlas_akce" }), "invite_guardian_sign");
  equal(needsCosigner({ ...template, form_schema: "predavaci" }), true);
  equal(needsCosigner({ ...template, form_schema: "plna_moc" }), true);
});

Deno.test("Age-dependent forms require a valid date and apply the 18th birthday boundary", () => {
  const date = new Date(now);
  equal(guardianRequired(template, "2009-01-01", date), false);
  equal(guardianRequired(template, "2009-01-02", date), true);
  equal(guardianRequired(template, "2009-02-29", date), null);
  equal(guardianRequired(template, undefined, date), null);
  equal(guardianRequired({ ...template, form_schema: "generic" }, undefined), false);
});

Deno.test("Invitation is bound to an active version, valid deadline and pending workflow", () => {
  equal(invitationAction(template, invite, now), "approve");
  equal(invitationAction({ ...template, doc_kind: "guardian_event" }, invite, now), "guardian_sign");
  equal(invitationAction({ ...template, version: 3 }, invite, now), null);
  equal(invitationAction({ ...template, active: false }, invite, now), null);
  for (const token_expires_at of [null, "bad", new Date(now).toISOString()]) {
    equal(invitationAction(template, { ...invite, token_expires_at }, now), null);
  }
  equal(invitationAction(template, { ...invite, status: "signed" }, now), null);
  equal(invitationAction(template, { ...invite, temp_pdf_path: null }, now), null);
  equal(invitationAction({ ...template, form_schema: "plna_moc" },
    { ...invite, status: "awaiting_cosigner" }, now), "cosign");
  equal(invitationAction({ ...template, doc_kind: "external" },
    { ...invite, status: "pending", temp_pdf_path: null }, now), "external_sign");
});
