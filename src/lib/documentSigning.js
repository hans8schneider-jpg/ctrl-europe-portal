import { PDFDocument, rgb } from "pdf-lib";
import { supabase } from "../supabase";
import { getFormSchema } from "./documentForms";

export const ASSOCIATION_DOCS_BUCKET = "association-documents";
export const SIGNED_URL_TTL_SEC = 3600;
export const INFO_EMAIL = "info@ctrleurope.com";

export const DOC_CATEGORIES = [
  { id: "all", label: "Vše" },
  { id: "zakladni", label: "Základní" },
  { id: "rady", label: "Řády" },
  { id: "kluby", label: "Kluby" },
  { id: "clenstvi", label: "Členství" },
  { id: "formulare", label: "Formuláře" },
];

export const FIELD_TYPES = [
  { type: "full_name", label: "Jméno a příjmení", defaultWidth: 220, defaultHeight: 18 },
  { type: "birth_date", label: "Datum narození", defaultWidth: 140, defaultHeight: 18 },
  { type: "address", label: "Adresa", defaultWidth: 260, defaultHeight: 18 },
  { type: "text", label: "Volný text", defaultWidth: 200, defaultHeight: 18 },
  { type: "date_signed", label: "Datum podpisu", defaultWidth: 120, defaultHeight: 18 },
  { type: "signature", label: "Podpis", defaultWidth: 180, defaultHeight: 56 },
];

export function fieldTypeLabel(type) {
  return FIELD_TYPES.find((f) => f.type === type)?.label || type;
}

export function categoryLabel(id) {
  return DOC_CATEGORIES.find((c) => c.id === id)?.label || id;
}

export function normalizeSearch(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function isPublicStoragePath(path) {
  return typeof path === "string" && path.startsWith("public:");
}

export function publicDokumentyUrl(path) {
  const file = String(path || "").replace(/^public:/, "");
  return `/dokumenty/${encodeURIComponent(file)}`;
}

export async function resolveTemplateUrl(storagePath) {
  if (!storagePath) throw new Error("Chybí cesta k dokumentu.");
  if (isPublicStoragePath(storagePath)) {
    return publicDokumentyUrl(storagePath);
  }
  const { data, error } = await supabase.storage
    .from(ASSOCIATION_DOCS_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SEC);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Nepodařilo se načíst dokument.");
  }
  return data.signedUrl;
}

export async function fetchTemplateBytes(storagePath) {
  const url = await resolveTemplateUrl(storagePath);
  const res = await fetch(url);
  if (!res.ok) throw new Error("Stažení PDF selhalo.");
  return new Uint8Array(await res.arrayBuffer());
}

function dataUrlToBytes(dataUrl) {
  const match = String(dataUrl || "").match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error("Neplatný podpis.");
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export async function sha256Hex(bytes) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function formatTodayCs() {
  return new Date().toLocaleDateString("cs-CZ");
}

function formatDateTimeCs(value = new Date()) {
  return new Date(value).toLocaleString("cs-CZ");
}

function formatDateCs(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split("-");
    return `${Number(d)}. ${Number(m)}. ${y}`;
  }
  return raw;
}

export function resolveFieldValue(field, fieldValues, typedFullName) {
  const values = fieldValues || {};
  const raw = values[field.key] ?? values[field.id];
  if (typeof raw === "boolean") return raw ? "Ano" : "";
  switch (field.type) {
    case "full_name":
      return String(typedFullName || values.full_name || values[field.key] || "").trim();
    case "birth_date":
      return formatDateCs(values.birth_date || values[field.key] || "");
    case "address":
      return String(values.address || values[field.key] || "").trim();
    case "date_signed":
      return formatDateCs(values.date_signed || formatTodayCs());
    case "text":
      return String(values[field.key] || values[field.id] || "").trim();
    default:
      return String(values[field.key] || "").trim();
  }
}

/** Prefer form_schema fields; fall back to mapped PDF fields. */
export function formFieldsFromTemplate(template) {
  const schema = getFormSchema(template?.form_schema);
  if (schema?.fields?.length) {
    return schema.fields.map((f) => ({ ...f }));
  }
  const list = Array.isArray(template?.fields) ? template.fields : [];
  const seen = new Set();
  const out = [];
  for (const field of list) {
    if (!field || field.type === "signature" || field.type === "date_signed") continue;
    const key = field.type === "text" ? field.key || field.id : field.type;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      key,
      type: field.type === "birth_date" ? "date" : "text",
      label: field.label || fieldTypeLabel(field.type),
      required: field.type !== "text",
    });
  }
  return out;
}

let fontBytesPromise = null;
async function loadPdfFontBytes() {
  if (!fontBytesPromise) {
    fontBytesPromise = fetch("/fonts/NotoSans-Regular.ttf").then(async (res) => {
      if (!res.ok) throw new Error("Nepodařilo se načíst font pro PDF.");
      return new Uint8Array(await res.arrayBuffer());
    });
  }
  return fontBytesPromise;
}

async function appendCertPage(pdfDoc, {
  title,
  subtitle,
  lines,
  signatureImage,
  font,
}) {
  const page = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  page.drawText(title || "Potvrzení elektronického podpisu", {
    x: 48,
    y: height - 72,
    size: 16,
    font,
    color: rgb(0.05, 0.05, 0.08),
  });
  if (subtitle) {
    page.drawText(subtitle, {
      x: 48,
      y: height - 96,
      size: 10,
      font,
      color: rgb(0.25, 0.25, 0.3),
      maxWidth: width - 96,
    });
  }

  let y = height - (subtitle ? 140 : 120);
  for (const line of lines || []) {
    page.drawText(String(line), {
      x: 48,
      y,
      size: 11,
      font,
      color: rgb(0.05, 0.05, 0.08),
      maxWidth: width - 96,
    });
    y -= 22;
  }

  if (signatureImage) {
    const drawW = 220;
    const aspect = signatureImage.width / signatureImage.height;
    const drawH = drawW / aspect;
    page.drawText("Podpis:", {
      x: 48,
      y: y - 12,
      size: 11,
      font,
      color: rgb(0.05, 0.05, 0.08),
    });
    page.drawImage(signatureImage, {
      x: 48,
      y: y - 24 - drawH,
      width: drawW,
      height: drawH,
    });
  }
}

async function appendSignaturePage(pdfDoc, {
  typedFullName,
  signatureImage,
  font,
  signedAt,
  roleLabel,
}) {
  await appendCertPage(pdfDoc, {
    title: roleLabel
      ? `Potvrzení elektronického podpisu — ${roleLabel}`
      : "Potvrzení elektronického podpisu",
    subtitle:
      "Jeden elektronický podpis nahrazuje parafy na jednotlivých stránkách dokumentu.",
    lines: [
      `Jméno: ${typedFullName || "—"}`,
      `Datum a čas: ${formatDateTimeCs(signedAt)}`,
      "Prohlášení: Přečetl/a jsem dokument a souhlasím s jeho obsahem.",
    ],
    signatureImage,
    font,
  });
}

/** Append guardian / cosigner certification page onto an existing PDF. */
export async function appendApprovalPageToPdf(pdfBytes, {
  title,
  subtitle,
  name,
  signedAt = new Date(),
  signatureDataUrl = null,
  extraLines = [],
}) {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const fontBytes = await loadPdfFontBytes();
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });
  let signatureImage = null;
  if (signatureDataUrl) {
    const signatureBytes = dataUrlToBytes(signatureDataUrl);
    signatureImage = await pdfDoc.embedPng(signatureBytes);
  }
  await appendCertPage(pdfDoc, {
    title: title || "Schválení zákonného zástupce",
    subtitle:
      subtitle ||
      "Schválení / spolupodpis elektronického dokumentu.",
    lines: [
      `Jméno: ${name || "—"}`,
      `Datum a čas: ${formatDateTimeCs(signedAt)}`,
      ...extraLines,
    ],
    signatureImage,
    font,
  });
  return pdfDoc.save();
}

/**
 * Stamp mapped fields + signature onto a template PDF and append signature page.
 */
export async function fillAndSignPdf({
  templateBytes,
  fields,
  fieldValues,
  typedFullName,
  signatureDataUrl,
  signedAt = new Date(),
  appendCertPage = true,
  signerRoleLabel = null,
}) {
  const pdfDoc = await PDFDocument.load(templateBytes);
  const fontBytes = await loadPdfFontBytes();
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });
  const pages = pdfDoc.getPages();
  const signatureBytes = signatureDataUrl ? dataUrlToBytes(signatureDataUrl) : null;
  const signatureImage = signatureBytes
    ? await pdfDoc.embedPng(signatureBytes)
    : null;

  const mapped = Array.isArray(fields) ? fields : [];
  let drewSignature = false;

  for (const field of mapped) {
    const pageIndex = Math.max(0, Number(field.page || 1) - 1);
    const page = pages[pageIndex];
    if (!page) continue;
    const x = Number(field.x) || 0;
    const y = Number(field.y) || 0;
    const width = Math.max(8, Number(field.width) || 100);
    const height = Math.max(8, Number(field.height) || 16);

    if (field.type === "signature") {
      if (!signatureImage) continue;
      const aspect = signatureImage.width / signatureImage.height;
      let drawW = width;
      let drawH = width / aspect;
      if (drawH > height) {
        drawH = height;
        drawW = height * aspect;
      }
      page.drawImage(signatureImage, { x, y, width: drawW, height: drawH });
      drewSignature = true;
      continue;
    }

    const text = resolveFieldValue(field, fieldValues, typedFullName);
    if (!text) continue;
    const size = Math.min(12, Math.max(8, height * 0.72));
    page.drawText(text, {
      x,
      y: y + Math.max(1, (height - size) / 3),
      size,
      font,
      color: rgb(0.05, 0.05, 0.08),
      maxWidth: width,
    });
  }

  if (signatureImage && !drewSignature && pages.length && !appendCertPage) {
    const page = pages[pages.length - 1];
    const { width: pw } = page.getSize();
    const drawW = Math.min(180, pw * 0.35);
    const aspect = signatureImage.width / signatureImage.height;
    const drawH = drawW / aspect;
    page.drawImage(signatureImage, {
      x: pw - drawW - 48,
      y: 36,
      width: drawW,
      height: drawH,
    });
  }

  if (appendCertPage && signatureImage) {
    await appendSignaturePage(pdfDoc, {
      typedFullName,
      signatureImage,
      font,
      signedAt,
      roleLabel: signerRoleLabel,
    });
  }

  return pdfDoc.save();
}

/** Resolve members who should see / sign a template (for admin pending overview). */
export function audienceMembersForTemplate(template, members) {
  const list = Array.isArray(members) ? members : [];
  const audience = template?.audience_type || "all";
  if (audience === "all" || audience === "new_members") return list;
  if (audience === "bucket") {
    const buckets = template.audience_buckets || [];
    return list.filter((m) => {
      const mine = (m.memberships || []).map((x) => x.bucket);
      if (m.bucket) mine.push(m.bucket);
      return buckets.some((b) => mine.includes(b));
    });
  }
  if (audience === "members") {
    const ids = new Set((template.audience_member_ids || []).map(String));
    return list.filter((m) => ids.has(String(m.id)));
  }
  return list;
}

export async function uploadTemplatePdf(templateId, file) {
  const path = `templates/${templateId}.pdf`;
  const { error } = await supabase.storage
    .from(ASSOCIATION_DOCS_BUCKET)
    .upload(path, file, { contentType: "application/pdf", upsert: true });
  if (error) throw error;
  return path;
}

export function newFieldId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `f_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createFieldDraft(type, page, pdfX, pdfY) {
  const meta = FIELD_TYPES.find((f) => f.type === type) || FIELD_TYPES[0];
  const width = meta.defaultWidth;
  const height = meta.defaultHeight;
  return {
    id: newFieldId(),
    key: type === "text" ? `text_${Date.now()}` : type,
    type,
    label: meta.label,
    page,
    x: Math.max(0, pdfX - width / 2),
    y: Math.max(0, pdfY - height / 2),
    width,
    height,
  };
}

export async function finalizeDocumentSignature(body) {
  const { data, error } = await supabase.functions.invoke(
    "finalize-document-signature",
    { body },
  );
  if (error) throw error;
  if (data?.error || data?.ok === false) {
    throw new Error(data?.message || data?.error || "Finalizace podpisu selhala.");
  }
  return data;
}

export async function invokeDocumentPublicAction(body) {
  const { data, error } = await supabase.functions.invoke(
    "document-public-action",
    { body },
  );
  if (error) throw error;
  if (data?.error || data?.ok === false) {
    throw new Error(data?.message || data?.error || "Akce selhala.");
  }
  return data;
}

export function latestEventForTemplate(events, templateId) {
  const rows = (events || []).filter((e) => e.template_id === templateId);
  if (!rows.length) return null;
  return rows.sort((a, b) => {
    const va = Number(a.template_version || 0);
    const vb = Number(b.template_version || 0);
    if (vb !== va) return vb - va;
    return new Date(b.signed_at || b.agreed_at || 0) - new Date(a.signed_at || a.agreed_at || 0);
  })[0];
}

export function isCompleteStatus(status) {
  return ["signed", "approved", "acknowledged"].includes(status);
}
