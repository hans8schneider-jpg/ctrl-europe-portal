import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/utils";
import { Sec } from "./ui/Sec";
import { SignaturePad } from "./SignaturePad";
import { PdfPagesPreview } from "./PdfPagesPreview";
import {
  GUARDIAN_DEFAULT_FIELDS,
  getFormSchema,
  isUnder18,
} from "../lib/documentForms";
import {
  bytesToBase64,
  fetchTemplateBytes,
  fillAndSignPdf,
  finalizeDocumentSignature,
  formFieldsFromTemplate,
  resolveTemplateUrl,
} from "../lib/documentSigning";

const inputCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)]";

export function DocumentSignPanel({ template, profile, existingEvent, onClose, onSigned }) {
  const schema = getFormSchema(template?.form_schema);
  const formFields = useMemo(() => formFieldsFromTemplate(template), [template]);
  const kind = template?.doc_kind || "sign";
  const isAck = kind === "ack" || kind === "read";

  const [previewUrl, setPreviewUrl] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [fieldValues, setFieldValues] = useState(() => ({
    full_name: profile?.name || "",
    email: profile?.contact_email || "",
  }));
  const [typedFullName, setTypedFullName] = useState(profile?.name || "");
  const [agreed, setAgreed] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [doneEvent, setDoneEvent] = useState(existingEvent || null);

  const under18 = isUnder18(fieldValues.birth_date);
  const needsGuardian =
    !isAck &&
    (schema?.needsGuardianUnder18 ? under18 : false) &&
    !schema?.guardianSigns;
  const guardianFields =
    schema?.guardianFields || (needsGuardian ? GUARDIAN_DEFAULT_FIELDS : []);

  useEffect(() => {
    let cancelled = false;
    resolveTemplateUrl(template.storage_path)
      .then((url) => {
        if (!cancelled) setPreviewUrl(url);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err?.message || "Dokument se nepodařilo načíst.");
      });
    return () => {
      cancelled = true;
    };
  }, [template]);

  const status = doneEvent?.status;
  const alreadyDone = ["signed", "approved", "acknowledged", "awaiting_guardian"].includes(
    status,
  );

  const canSubmitAck = agreed && !submitting && !alreadyDone;
  const canSubmitSign =
    agreed &&
    typedFullName.trim().length >= 3 &&
    Boolean(signatureDataUrl) &&
    !submitting &&
    !alreadyDone &&
    formFields.every((f) => !f.required || String(fieldValues[f.key] || "").trim()) &&
    (!needsGuardian ||
      guardianFields.every((f) => !f.required || String(fieldValues[f.key] || "").trim()));

  const submitAck = async () => {
    if (!canSubmitAck) return;
    setSubmitting(true);
    setError(null);
    try {
      const data = await finalizeDocumentSignature({
        action: "ack",
        templateId: template.id,
      });
      setDoneEvent(data.event);
      onSigned?.(data.event);
    } catch (err) {
      setError(err?.message || "Uložení se nezdařilo.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitSign = async () => {
    if (!canSubmitSign) return;
    setSubmitting(true);
    setError(null);
    try {
      const guardianEmail = String(fieldValues.guardian_email || "").trim().toLowerCase();
      const memberEmail = String(fieldValues.email || profile?.contact_email || "")
        .trim()
        .toLowerCase();
      if (needsGuardian && guardianEmail && memberEmail && guardianEmail === memberEmail) {
        throw new Error("E-mail zákonného zástupce nesmí být stejný jako e-mail člena.");
      }

      const values = { ...fieldValues };
      if (!values.full_name) values.full_name = typedFullName.trim();
      const signedAt = new Date();
      const templateBytes = await fetchTemplateBytes(template.storage_path);
      const signedBytes = await fillAndSignPdf({
        templateBytes,
        fields: template.fields || [],
        fieldValues: values,
        typedFullName: typedFullName.trim(),
        signatureDataUrl,
        signedAt,
        appendCertPage: true,
      });

      const data = await finalizeDocumentSignature({
        action: "sign",
        templateId: template.id,
        typedFullName: typedFullName.trim(),
        pdfBase64: bytesToBase64(signedBytes),
        needsGuardian,
        guardianEmail: needsGuardian ? guardianEmail : undefined,
        guardianName: needsGuardian
          ? String(fieldValues.guardian_name || "").trim()
          : undefined,
      });
      setDoneEvent(data.event);
      onSigned?.(data.event);
    } catch (err) {
      setError(err?.message || "Podpis se nepodařil.");
    } finally {
      setSubmitting(false);
    }
  };

  const revoke = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const data = await finalizeDocumentSignature({
        action: "revoke",
        templateId: template.id,
      });
      setDoneEvent(data.event);
      onSigned?.(data.event);
    } catch (err) {
      setError(err?.message || "Odvolání selhalo.");
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-stretch justify-center p-3 sm:p-5 bg-[rgba(0,0,0,0.78)] backdrop-blur-sm max-[900px]:bottom-[70px]"
      onClick={onClose}
    >
      <div
        className="bg-ctrl-panel border border-ctrl-border w-full max-w-[1100px] max-h-[calc(100vh-2rem)] max-[900px]:max-h-[calc(100vh-90px)] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.6)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative px-5 pt-5 pb-3 border-b border-ctrl-border shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-transparent border border-ctrl-border text-ctrl-text2 text-lg leading-none"
            aria-label="Zavřít"
          >
            ×
          </button>
          <Sec className="!mb-2">
            {isAck ? "DOKUMENT — VZÍT NA VĚDOMÍ" : "DOKUMENT K PODPISU"}
          </Sec>
          <h2 className="text-[15px] font-semibold pr-10 leading-snug">
            {template.title}
            <span className="ml-2 font-mono text-[10px] text-ctrl-text3 font-normal">
              v{template.version || 1}
            </span>
          </h2>
          {template.description && (
            <p className="text-xs text-ctrl-text2 mt-1 leading-relaxed pr-10">
              {template.description}
            </p>
          )}
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.8fr)]">
          <div className="min-h-0 overflow-y-auto p-4 border-b lg:border-b-0 lg:border-r border-ctrl-border bg-ctrl-bg2/15">
            {loadError ? (
              <p className="font-mono text-[10px] text-ctrl-danger">{loadError}</p>
            ) : previewUrl ? (
              <PdfPagesPreview sourceUrl={previewUrl} />
            ) : (
              <p className="font-mono text-[10px] text-ctrl-text2 py-8 text-center">
                Načítám dokument…
              </p>
            )}
          </div>

          <div className="min-h-0 overflow-y-auto p-4 space-y-4">
            {alreadyDone ? (
              <div className="space-y-3">
                <p className="font-mono text-[10px] tracking-wide uppercase text-ctrl-success">
                  {status === "awaiting_guardian"
                    ? "Čeká na zákonného zástupce"
                    : status === "acknowledged"
                      ? "Vzato na vědomí"
                      : status === "approved"
                        ? "Schváleno"
                        : "Podepsáno"}
                </p>
                <p className="text-[13px] text-ctrl-text2 leading-relaxed">
                  {status === "awaiting_guardian"
                    ? "Rodiči / zákonnému zástupci odešel e-mail s odkazem ke schválení. Finální PDF dorazí až po schválení."
                    : "Finální PDF bylo odesláno e-mailem (tobě a info@ctrleurope.com). V portálu se neukládá — zůstává jen auditní záznam a otisk SHA-256."}
                </p>
                {doneEvent?.pdf_sha256 && (
                  <p className="font-mono text-[9px] text-ctrl-text3 break-all">
                    SHA-256: {doneEvent.pdf_sha256}
                  </p>
                )}
                {template.allows_revoke &&
                  ["signed", "approved", "acknowledged"].includes(status) && (
                    <button
                      type="button"
                      onClick={revoke}
                      disabled={submitting}
                      className="font-mono text-[9px] tracking-[1.2px] uppercase py-1.5 px-2.5 border border-ctrl-danger text-ctrl-danger"
                    >
                      Odvolat
                    </button>
                  )}
              </div>
            ) : (
              <>
                {!isAck && (
                  <div className="space-y-2.5">
                    <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
                      Údaje do dokumentu
                    </div>
                    {formFields.map((field) => (
                      <label key={field.key} className="block">
                        <span className="font-mono text-[9px] tracking-[1.2px] uppercase text-ctrl-text2 mb-1 block">
                          {field.label}
                          {!field.required && " (nepovinné)"}
                        </span>
                        {field.type === "checkbox" ? (
                          <input
                            type="checkbox"
                            className="accent-[var(--ctrl-accent,#2a6bff)]"
                            checked={Boolean(fieldValues[field.key])}
                            onChange={(e) =>
                              setFieldValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.checked,
                              }))
                            }
                          />
                        ) : (
                          <input
                            type={field.type || "text"}
                            className={inputCls}
                            value={fieldValues[field.key] || ""}
                            onChange={(e) =>
                              setFieldValues((prev) => ({
                                ...prev,
                                [field.key]: e.target.value,
                              }))
                            }
                            required={field.required}
                          />
                        )}
                      </label>
                    ))}

                    {needsGuardian && (
                      <div className="pt-2 border-t border-ctrl-border space-y-2.5">
                        <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-warning">
                          Zákonný zástupce (pod 18)
                        </div>
                        {guardianFields.map((field) => (
                          <label key={field.key} className="block">
                            <span className="font-mono text-[9px] tracking-[1.2px] uppercase text-ctrl-text2 mb-1 block">
                              {field.label}
                            </span>
                            <input
                              type={field.type || "text"}
                              className={inputCls}
                              value={fieldValues[field.key] || ""}
                              onChange={(e) =>
                                setFieldValues((prev) => ({
                                  ...prev,
                                  [field.key]: e.target.value,
                                }))
                              }
                              required
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-[var(--ctrl-accent,#2a6bff)]"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                  />
                  <span className="text-[12px] text-ctrl-text leading-snug">
                    {isAck
                      ? "Beru dokument na vědomí."
                      : "Přečetl/a jsem dokument a souhlasím. Elektronický podpis nahrazuje parafy na stránkách. Osobní údaje se do portálu neukládají."}
                  </span>
                </label>

                {!isAck && (
                  <>
                    <label className="block">
                      <span className="font-mono text-[9px] tracking-[1.2px] uppercase text-ctrl-text2 mb-1 block">
                        Celé jméno (povinné)
                      </span>
                      <input
                        type="text"
                        className={inputCls}
                        value={typedFullName}
                        onChange={(e) => setTypedFullName(e.target.value)}
                        autoComplete="name"
                      />
                    </label>
                    <div>
                      <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-2">
                        Podpis (povinný)
                      </div>
                      <SignaturePad onChange={setSignatureDataUrl} />
                    </div>
                  </>
                )}

                {error && (
                  <p className="font-mono text-[10px] text-ctrl-danger tracking-wide">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  disabled={isAck ? !canSubmitAck : !canSubmitSign}
                  onClick={isAck ? submitAck : submitSign}
                  className={cn(
                    "w-full border-0 py-2.5 px-4 text-[11px] font-bold tracking-[2px] uppercase font-sans transition-all duration-200",
                    (isAck ? canSubmitAck : canSubmitSign)
                      ? "bg-ctrl-accent text-white hover:bg-ctrl-accent2 cursor-pointer"
                      : "bg-ctrl-bg2 text-ctrl-text3 cursor-not-allowed",
                  )}
                >
                  {submitting
                    ? "Zpracovávám…"
                    : isAck
                      ? "Beru na vědomí"
                      : needsGuardian
                        ? "Odeslat ke schválení rodiči"
                        : "Podepsat a odeslat e-mailem"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
