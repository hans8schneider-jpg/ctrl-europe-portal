/** Form schemas for association documents (values stay client-side until PDF is built). */

export const FORM_SCHEMAS = {
  vstupni: {
    label: "Vstupní dokument člena",
    fields: [
      { key: "full_name", label: "Jméno a příjmení", type: "text", required: true },
      { key: "birth_date", label: "Datum narození", type: "date", required: true },
      { key: "nationality", label: "Státní příslušnost", type: "text", required: true },
      { key: "address", label: "Adresa bydliště", type: "text", required: true },
      { key: "email", label: "E-mail", type: "email", required: true },
      { key: "phone", label: "Telefon", type: "tel", required: true },
      { key: "school_employer", label: "Škola / zaměstnavatel", type: "text", required: false },
      {
        key: "consent_web",
        label: "Souhlas: jméno a funkce na webu (čl. B2)",
        type: "checkbox",
        required: false,
      },
      {
        key: "consent_newsletter",
        label: "Souhlas: newsletter (čl. B2)",
        type: "checkbox",
        required: false,
      },
    ],
    needsGuardianUnder18: true,
  },
  prihlaska: {
    label: "Přihláška do klubu",
    fields: [
      { key: "full_name", label: "Jméno a příjmení", type: "text", required: true },
      { key: "birth_date", label: "Datum narození", type: "date", required: true },
      { key: "class_grade", label: "Třída", type: "text", required: true },
      { key: "club", label: "Klub (škola / tým)", type: "text", required: true },
      { key: "email", label: "E-mail", type: "email", required: true },
      { key: "phone", label: "Telefon", type: "tel", required: true },
      {
        key: "consent_newsletter",
        label: "Souhlas s novinkami",
        type: "checkbox",
        required: false,
      },
    ],
    needsGuardianUnder18: true,
    guardianFields: [
      { key: "guardian_name", label: "Jméno zákonného zástupce", type: "text", required: true },
      { key: "guardian_phone", label: "Telefon zákonného zástupce", type: "tel", required: true },
      { key: "guardian_email", label: "E-mail zákonného zástupce", type: "email", required: true },
    ],
  },
  predavaci: {
    label: "Předávací protokol",
    fields: [
      { key: "full_name", label: "Jméno odcházejícího", type: "text", required: true },
      { key: "authorized_name", label: "Pověřená osoba", type: "text", required: true },
    ],
    needsGuardianUnder18: false,
    requiresCosign: true,
    cosignLabel: "Pověřená osoba",
    firstSignerLabel: "Odcházející člen",
  },
  plna_moc: {
    label: "Plná moc",
    fields: [
      { key: "full_name", label: "Zmocněnec — jméno", type: "text", required: true },
      { key: "birth_date", label: "Datum narození", type: "date", required: true },
      { key: "role_title", label: "Funkce", type: "text", required: true },
      {
        key: "scope_representation",
        label: "Rozsah: zastupování spolku",
        type: "checkbox",
        required: false,
      },
      {
        key: "scope_contracts",
        label: "Rozsah: podepisování smluv",
        type: "checkbox",
        required: false,
      },
      {
        key: "scope_other",
        label: "Rozsah — jiné (text)",
        type: "text",
        required: false,
      },
    ],
    needsGuardianUnder18: false,
    requiresCosign: true,
    cosignLabel: "Předseda",
    firstSignerLabel: "Zmocněnec",
  },
  souhlas_akce: {
    label: "Souhlas zákonného zástupce s účastí na akci",
    fields: [
      { key: "child_name", label: "Jméno účastníka", type: "text", required: true },
      { key: "birth_date", label: "Datum narození", type: "date", required: true },
      { key: "insurance", label: "Zdravotní pojišťovna", type: "text", required: true },
      { key: "emergency_contact", label: "Nouzový kontakt", type: "text", required: true },
      { key: "guardian_name", label: "Jméno zákonného zástupce", type: "text", required: true },
      { key: "guardian_email", label: "E-mail zákonného zástupce", type: "email", required: true },
    ],
    needsGuardianUnder18: false,
    guardianSigns: true,
  },
  generic: {
    label: "Obecný dokument",
    fields: [
      { key: "full_name", label: "Jméno a příjmení", type: "text", required: true },
      { key: "email", label: "E-mail", type: "email", required: true },
    ],
    needsGuardianUnder18: false,
  },
};

export const GUARDIAN_DEFAULT_FIELDS = [
  { key: "guardian_name", label: "Jméno zákonného zástupce", type: "text", required: true },
  { key: "guardian_email", label: "E-mail zákonného zástupce", type: "email", required: true },
];

export function getFormSchema(key) {
  return FORM_SCHEMAS[key] || null;
}

export function isUnder18(birthDateValue, at = new Date()) {
  if (!birthDateValue) return false;
  const d = new Date(birthDateValue);
  if (Number.isNaN(d.getTime())) return false;
  const cutoff = new Date(at);
  cutoff.setFullYear(cutoff.getFullYear() - 18);
  return d > cutoff;
}

export const DOC_KIND_LABELS = {
  sign: "K podpisu",
  ack: "Beru na vědomí",
  read: "Ke čtení",
  external: "Externí podpis",
  guardian_event: "Podpis zákonného zástupce",
};

export const SIGN_STATUS_LABELS = {
  pending: "Čeká",
  signed: "Podepsáno",
  awaiting_guardian: "Čeká na rodiče",
  awaiting_cosigner: "Čeká na spolupodpis",
  approved: "Schváleno",
  revoked: "Odvoláno",
  acknowledged: "Vzato na vědomí",
};
