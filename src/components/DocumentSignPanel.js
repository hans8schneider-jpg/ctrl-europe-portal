import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/utils";
import { Sec } from "./ui/Sec";
import { SignaturePad } from "./SignaturePad";
import { PdfPagesPreview } from "./PdfPagesPreview";
import { useAppData } from "../context/AppDataContext";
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
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg";

const DESKTOP_QUERY = "(min-width: 1024px)";

function useIsDesktop() {
  const [matches, setMatches] = useState(
    () => typeof window !== "undefined" && window.matchMedia(DESKTOP_QUERY).matches,
  );
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return matches;
}

export function DocumentSignPanel({ template, profile, existingEvent, onClose, onSigned }) {
  const { members } = useAppData();
  const schema = getFormSchema(template?.form_schema);
  const formFields = useMemo(() => formFieldsFromTemplate(template), [template]);
  const kind = template?.doc_kind || "sign";
  const isAck = kind === "ack" || kind === "read";
  const guardianSignsOnly = Boolean(schema?.guardianSigns) || kind === "guardian_event";
  const requiresCosign = Boolean(schema?.requiresCosign);

  const [previewUrl, setPreviewUrl] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [fieldValues, setFieldValues] = useState(() => ({
    full_name: profile?.name || "",
    email: profile?.contact_email || "",
  }));
  const [typedFullName, setTypedFullName] = useState(profile?.name || "");
  const [agreed, setAgreed] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState(null);
  const [cosignerProfileId, setCosignerProfileId] = useState("");
  const [cosignerEmail, setCosignerEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [doneEvent, setDoneEvent] = useState(existingEvent || null);
  const isDesktop = useIsDesktop();
  const [stepIdx, setStepIdx] = useState(0);
  const bodyRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const under18 = isUnder18(fieldValues.birth_date);
  const needsGuardian =
    !isAck &&
    !guardianSignsOnly &&
    (schema?.needsGuardianUnder18 ? under18 : false);
  const guardianFields =
    schema?.guardianFields || (needsGuardian ? GUARDIAN_DEFAULT_FIELDS : []);

  const memberOptions = useMemo(
    () =>
      (members || [])
        .filter((m) => String(m.id) !== String(profile?.id))
        .slice()
        .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "cs")),
    [members, profile?.id],
  );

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
  const alreadyDone = [
    "signed",
    "approved",
    "acknowledged",
    "awaiting_guardian",
    "awaiting_cosigner",
  ].includes(status);

  const formOk = formFields.every(
    (f) => !f.required || String(fieldValues[f.key] || "").trim() || fieldValues[f.key] === true,
  );
  const guardianOk =
    !needsGuardian ||
    guardianFields.every((f) => !f.required || String(fieldValues[f.key] || "").trim());
  const cosignOk =
    !requiresCosign ||
    Boolean(cosignerProfileId) ||
    String(cosignerEmail || "").trim().includes("@");

  const canSubmitAck = agreed && !submitting && !alreadyDone;
  const canSubmitGuardianInvite =
    agreed &&
    !submitting &&
    !alreadyDone &&
    formOk &&
    String(fieldValues.guardian_email || "").trim().includes("@") &&
    String(fieldValues.guardian_name || "").trim().length >= 3;
  const canSubmitSign =
    agreed &&
    typedFullName.trim().length >= 3 &&
    Boolean(signatureDataUrl) &&
    !submitting &&
    !alreadyDone &&
    formOk &&
    guardianOk &&
    cosignOk;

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

  const submitGuardianInvite = async () => {
    if (!canSubmitGuardianInvite) return;
    setSubmitting(true);
    setError(null);
    try {
      const guardianEmail = String(fieldValues.guardian_email || "").trim().toLowerCase();
      const memberEmail = String(fieldValues.email || profile?.contact_email || "")
        .trim()
        .toLowerCase();
      if (guardianEmail && memberEmail && guardianEmail === memberEmail) {
        throw new Error("E-mail zákonného zástupce nesmí být stejný jako e-mail člena.");
      }

      const values = { ...fieldValues };
      const templateBytes = await fetchTemplateBytes(template.storage_path);
      // Fill fields only — parent signs; sensitive data goes into temp PDF, not DB.
      const filledBytes = await fillAndSignPdf({
        templateBytes,
        fields: template.fields || [],
        fieldValues: values,
        typedFullName: values.child_name || profile?.name || "",
        signatureDataUrl: null,
        appendCertPage: false,
      });

      const data = await finalizeDocumentSignature({
        action: "invite_guardian_sign",
        templateId: template.id,
        typedFullName: String(values.child_name || profile?.name || "").trim() || "Účastník",
        pdfBase64: bytesToBase64(filledBytes),
        guardianEmail,
        guardianName: String(fieldValues.guardian_name || "").trim(),
      });
      setDoneEvent(data.event);
      onSigned?.(data.event);
    } catch (err) {
      setError(err?.message || "Odeslání rodiči selhalo.");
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

      let cosignerEmailResolved = String(cosignerEmail || "").trim().toLowerCase();
      let cosignerNameResolved = String(fieldValues.authorized_name || "").trim();
      if (cosignerProfileId) {
        const m = memberOptions.find((x) => String(x.id) === String(cosignerProfileId));
        if (m) {
          cosignerNameResolved = m.name || cosignerNameResolved;
          cosignerEmailResolved =
            String(m.contact_email || "").trim().toLowerCase() || cosignerEmailResolved;
        }
      }
      if (requiresCosign && !cosignerEmailResolved) {
        throw new Error("Vyber spolupodepisujícího nebo vyplň jeho e-mail.");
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
        signerRoleLabel: schema?.firstSignerLabel || null,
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
        needsCosign: requiresCosign,
        cosignerProfileId: requiresCosign && cosignerProfileId ? cosignerProfileId : undefined,
        cosignerEmail: requiresCosign ? cosignerEmailResolved : undefined,
        cosignerName: requiresCosign ? cosignerNameResolved || undefined : undefined,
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

  const statusTitle =
    status === "awaiting_guardian"
      ? "Čeká na zákonného zástupce"
      : status === "awaiting_cosigner"
        ? "Čeká na spolupodpis"
        : status === "acknowledged"
          ? "Vzato na vědomí"
          : status === "approved"
            ? "Schváleno"
            : "Podepsáno";

  const statusHint =
    status === "awaiting_guardian"
      ? guardianSignsOnly
        ? "Rodiči odešel e-mail s odkazem k podpisu. Finální PDF dorazí až po jeho podpisu (tobě, rodiči a info@)."
        : "Rodiči / zákonnému zástupci odešel e-mail s odkazem ke schválení. Finální PDF dorazí až po schválení."
      : status === "awaiting_cosigner"
        ? "Spolupodepisujícímu odešel e-mail s odkazem. Finální PDF dorazí až po druhém podpisu."
        : "Finální PDF bylo odesláno e-mailem (tobě a info@ctrleurope.com). V portálu se neukládá — zůstává jen auditní záznam a otisk SHA-256.";

  const hasDetails =
    !isAck && (formFields.length > 0 || needsGuardian || requiresCosign);
  const detailsOk = formOk && guardianOk && cosignOk;
  const canSubmit = isAck
    ? canSubmitAck
    : guardianSignsOnly
      ? canSubmitGuardianInvite
      : canSubmitSign;
  const submit = isAck ? submitAck : guardianSignsOnly ? submitGuardianInvite : submitSign;
  const submitLabel = submitting
    ? "Zpracovávám…"
    : isAck
      ? "Beru na vědomí"
      : guardianSignsOnly
        ? "Odeslat rodiči k podpisu"
        : needsGuardian
          ? "Odeslat ke schválení rodiči"
          : requiresCosign
            ? "Podepsat a poslat ke spolupodpisu"
            : "Podepsat a odeslat e-mailem";

  const steps = alreadyDone
    ? [
        { id: "read", label: "Dokument" },
        { id: "status", label: "Stav" },
      ]
    : [
        { id: "read", label: "Přečíst" },
        ...(hasDetails ? [{ id: "details", label: "Údaje" }] : []),
        {
          id: "confirm",
          label: isAck ? "Potvrdit" : guardianSignsOnly ? "Odeslat" : "Podepsat",
        },
      ];
  const safeIdx = Math.min(stepIdx, steps.length - 1);
  const step = steps[safeIdx];
  const isLastStep = safeIdx === steps.length - 1;
  const nextDisabled = step.id === "details" && !detailsOk;

  const goTo = (idx) => {
    const target = Math.max(0, Math.min(idx, steps.length - 1));
    // SignaturePad remounts blank, so a kept data URL would no longer match what the user sees.
    if (step.id === "confirm" && steps[target]?.id !== "confirm") setSignatureDataUrl(null);
    setStepIdx(target);
    bodyRef.current?.scrollTo({ top: 0 });
  };

  const updateField = (key, value) =>
    setFieldValues((prev) => ({ ...prev, [key]: value }));

  const fieldLabelCls = "text-[11px] tracking-[1.2px] text-ctrl-text2 mb-1 block";

  const previewSection = (
    <div>
      <div className="flex items-center justify-between gap-3 mb-3">
        <span className="text-[11px] text-ctrl-text2">Náhled dokumentu</span>
        {previewUrl && (
          <a
            href={previewUrl}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] py-1 px-2 border border-ctrl-border text-ctrl-text2 hover:text-ctrl-text hover:border-ctrl-text2 rounded-lg"
          >
            Otevřít PDF
          </a>
        )}
      </div>
      {loadError ? (
        <p className="text-[11px] text-ctrl-danger">{loadError}</p>
      ) : previewUrl ? (
        <PdfPagesPreview sourceUrl={previewUrl} />
      ) : (
        <p className="text-[11px] text-ctrl-text2 py-8 text-center">Načítám dokument…</p>
      )}
    </div>
  );

  const detailsSection = hasDetails && (
    <div className="space-y-3">
      {formFields.length > 0 && (
        <div className="space-y-2.5">
          <div className="text-[12px] font-semibold text-ctrl-text">
            {guardianSignsOnly
              ? "Údaje (pošlou se rodiči v PDF, v portálu se neukládají)"
              : "Údaje do dokumentu"}
          </div>
          {formFields.map((field) =>
            field.type === "checkbox" ? (
              <label key={field.key} className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 accent-ctrl-accent"
                  checked={Boolean(fieldValues[field.key])}
                  onChange={(e) => updateField(field.key, e.target.checked)}
                />
                <span className="text-[12px] text-ctrl-text leading-snug">
                  {field.label}
                  {!field.required && " (nepovinné)"}
                </span>
              </label>
            ) : (
              <label key={field.key} className="block">
                <span className={fieldLabelCls}>
                  {field.label}
                  {!field.required && " (nepovinné)"}
                </span>
                <input
                  type={field.type || "text"}
                  className={inputCls}
                  value={fieldValues[field.key] || ""}
                  onChange={(e) => updateField(field.key, e.target.value)}
                  required={field.required}
                />
              </label>
            ),
          )}
        </div>
      )}

      {needsGuardian && (
        <div className="pt-3 border-t border-ctrl-border space-y-2.5">
          <div className="text-[12px] font-semibold text-ctrl-warning">
            Zákonný zástupce (pod 18)
          </div>
          {guardianFields.map((field) => (
            <label key={field.key} className="block">
              <span className={fieldLabelCls}>{field.label}</span>
              <input
                type={field.type || "text"}
                className={inputCls}
                value={fieldValues[field.key] || ""}
                onChange={(e) => updateField(field.key, e.target.value)}
                required
              />
            </label>
          ))}
        </div>
      )}

      {requiresCosign && (
        <div className="pt-3 border-t border-ctrl-border space-y-2.5">
          <div className="text-[12px] font-semibold text-ctrl-warning">
            Spolupodpis — {schema?.cosignLabel || "druhá osoba"}
          </div>
          <label className="block">
            <span className={fieldLabelCls}>Vybrat člena portálu</span>
            <select
              className={inputCls}
              value={cosignerProfileId}
              onChange={(e) => {
                setCosignerProfileId(e.target.value);
                const m = memberOptions.find((x) => String(x.id) === String(e.target.value));
                if (m?.contact_email) setCosignerEmail(m.contact_email);
                if (m?.name && !fieldValues.authorized_name) {
                  updateField("authorized_name", m.name);
                }
              }}
            >
              <option value="">—</option>
              {memberOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={fieldLabelCls}>Nebo e-mail spolupodepisujícího</span>
            <input
              type="email"
              className={inputCls}
              value={cosignerEmail}
              onChange={(e) => setCosignerEmail(e.target.value)}
            />
          </label>
        </div>
      )}
    </div>
  );

  const confirmSection = (
    <div className="space-y-4">
      <label className="flex items-start gap-2.5 cursor-pointer p-3 border border-ctrl-border bg-ctrl-bg2/40 rounded-lg">
        <input
          type="checkbox"
          className="mt-0.5 accent-ctrl-accent"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        <span className="text-[12px] text-ctrl-text leading-snug">
          {isAck
            ? "Přečetl/a jsem dokument a beru ho na vědomí."
            : guardianSignsOnly
              ? "Potvrzuji správnost údajů. Podepisuje zákonný zástupce přes e-mailový odkaz — citlivé údaje se v portálu neuchovávají."
              : "Přečetl/a jsem dokument a souhlasím. Elektronický podpis nahrazuje parafy na stránkách. Osobní údaje se do portálu neukládají."}
        </span>
      </label>

      {!isAck && !guardianSignsOnly && (
        <>
          <label className="block">
            <span className={fieldLabelCls}>
              Celé jméno (povinné)
              {schema?.firstSignerLabel ? ` — ${schema.firstSignerLabel}` : ""}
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
            <div className="text-[11px] text-ctrl-text2 mb-2">Podpis (povinný)</div>
            <SignaturePad onChange={setSignatureDataUrl} />
          </div>
        </>
      )}

      {!isDesktop && hasDetails && !detailsOk && (
        <p className="text-[11px] text-ctrl-warning">
          V kroku „Údaje“ chybí povinné údaje.
        </p>
      )}

      {error && <p className="text-[11px] text-ctrl-danger">{error}</p>}
    </div>
  );

  const statusSection = (
    <div className="space-y-3">
      <p className="text-[13px] font-semibold text-ctrl-success">{statusTitle}</p>
      <p className="text-[13px] text-ctrl-text2 leading-relaxed">{statusHint}</p>
      {doneEvent?.pdf_sha256 && (
        <p className="text-[11px] text-ctrl-text3 break-all">SHA-256: {doneEvent.pdf_sha256}</p>
      )}
      {error && <p className="text-[11px] text-ctrl-danger">{error}</p>}
      {template.allows_revoke && ["signed", "approved", "acknowledged"].includes(status) && (
        <button
          type="button"
          onClick={revoke}
          disabled={submitting}
          className="text-[11px] tracking-[1.2px] py-1.5 px-2.5 border border-ctrl-danger text-ctrl-danger rounded-lg"
        >
          Odvolat
        </button>
      )}
    </div>
  );

  const primaryBtnCls = (enabled) =>
    cn(
      "border-0 py-2.5 px-4 text-[13px] font-semibold font-sans transition-all duration-200 rounded-lg",
      enabled
        ? "bg-ctrl-accent text-white hover:bg-ctrl-accent2 cursor-pointer"
        : "bg-ctrl-bg2 text-ctrl-text3 cursor-not-allowed",
    );

  const submitButton = (
    <button
      type="button"
      disabled={!canSubmit}
      onClick={submit}
      className={cn("w-full", primaryBtnCls(canSubmit))}
    >
      {submitLabel}
    </button>
  );

  const header = (
    <div className="relative px-5 pt-5 pb-3 border-b border-ctrl-border shrink-0 max-lg:px-4 max-lg:pt-[max(1rem,env(safe-area-inset-top))]">
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center bg-transparent border border-ctrl-border text-ctrl-text2 text-lg leading-none rounded-lg hover:text-ctrl-text hover:border-ctrl-text2 max-lg:top-[max(0.75rem,env(safe-area-inset-top))] max-lg:right-3 max-lg:w-9 max-lg:h-9"
        aria-label="Zavřít"
      >
        ×
      </button>
      <Sec className="!mb-1.5 pr-10">
        {isAck
          ? "Dokument — vzít na vědomí"
          : guardianSignsOnly
            ? "Dokument — podpis zákonného zástupce"
            : "Dokument k podpisu"}
      </Sec>
      <h2 className="text-[15px] font-semibold pr-10 leading-snug">
        {template.title}
        <span className="ml-2 text-[11px] text-ctrl-text3 font-normal">
          v{template.version || 1}
        </span>
      </h2>
      {template.description && (
        <p className="text-xs text-ctrl-text2 mt-1 leading-relaxed pr-10 max-lg:line-clamp-2">
          {template.description}
        </p>
      )}
      {!isAck && Array.isArray(template.fields) && template.fields.length === 0 && (
        <p className="text-[11px] text-ctrl-warning mt-2 pr-10">
          Admin ještě nenamapoval pole do PDF — údaje z formuláře se doplní až po mapování.
          Podpisová stránka se připojí vždy.
        </p>
      )}

      {!isDesktop && (
        <ol className="flex gap-1.5 mt-3">
          {steps.map((s, i) => (
            <li key={s.id} className="flex-1 min-w-0">
              <button
                type="button"
                onClick={() => i < safeIdx && goTo(i)}
                disabled={i >= safeIdx}
                className="w-full text-left bg-transparent border-0 p-0 disabled:cursor-default"
              >
                <div
                  className={cn(
                    "h-1 rounded-full transition-colors",
                    i <= safeIdx ? "bg-ctrl-accent" : "bg-ctrl-border",
                  )}
                />
                <div
                  className={cn(
                    "mt-1.5 text-[11px] truncate",
                    i === safeIdx ? "text-ctrl-text font-semibold" : "text-ctrl-text3",
                  )}
                >
                  {i + 1}. {s.label}
                </div>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );

  const desktopBody = (
    <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-h-0 overflow-y-auto p-5 border-r border-ctrl-border bg-ctrl-bg2/15">
        {previewSection}
      </div>
      <div className="min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {alreadyDone ? (
            statusSection
          ) : (
            <>
              {detailsSection}
              {hasDetails && <div className="border-t border-ctrl-border" />}
              {confirmSection}
            </>
          )}
        </div>
        {!alreadyDone && (
          <div className="shrink-0 p-4 border-t border-ctrl-border">{submitButton}</div>
        )}
      </div>
    </div>
  );

  const mobileBody = (
    <>
      <div
        ref={bodyRef}
        className={cn(
          "flex-1 min-h-0 overflow-y-auto p-4",
          step.id === "read" && "bg-ctrl-bg2/15",
        )}
      >
        {step.id === "read" && previewSection}
        {step.id === "details" && detailsSection}
        {step.id === "confirm" && confirmSection}
        {step.id === "status" && statusSection}
      </div>
      <div className="shrink-0 flex gap-2 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-ctrl-border bg-ctrl-panel">
        {safeIdx > 0 && (
          <button
            type="button"
            onClick={() => goTo(safeIdx - 1)}
            className="py-2.5 px-4 text-[13px] font-semibold border border-ctrl-border text-ctrl-text2 bg-transparent rounded-lg"
          >
            Zpět
          </button>
        )}
        <div className="flex-1">
          {!isLastStep ? (
            <button
              type="button"
              disabled={nextDisabled}
              onClick={() => goTo(safeIdx + 1)}
              className={cn("w-full", primaryBtnCls(!nextDisabled))}
            >
              {nextDisabled ? "Vyplň povinné údaje" : "Pokračovat"}
            </button>
          ) : step.id === "status" ? (
            <button
              type="button"
              onClick={onClose}
              className={cn("w-full", primaryBtnCls(true))}
            >
              Zavřít
            </button>
          ) : (
            submitButton
          )}
        </div>
      </div>
    </>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[350] flex items-center justify-center p-5 bg-[rgba(0,0,0,0.78)] backdrop-blur-sm max-lg:p-0 max-lg:bg-ctrl-panel"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={template.title}
        className="bg-ctrl-panel border border-ctrl-border w-full max-w-[1180px] h-full max-h-[min(940px,calc(100dvh-2.5rem))] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.6)] flex flex-col rounded-lg max-lg:max-h-none max-lg:max-w-none max-lg:rounded-none max-lg:border-0 max-lg:shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        {header}
        {isDesktop ? desktopBody : mobileBody}
      </div>
    </div>,
    document.body,
  );
}
