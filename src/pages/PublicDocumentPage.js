import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { createClient } from "@supabase/supabase-js";
import { SignaturePad } from "../components/SignaturePad";
import { PdfPagesPreview } from "../components/PdfPagesPreview";
import {
  appendApprovalPageToPdf,
  bytesToBase64,
  fetchTemplateBytes,
  fillAndSignPdf,
} from "../lib/documentSigning";

const inputCls =
  "w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none focus:border-ctrl-accent";

const publicClient = createClient(
  process.env.REACT_APP_SUPABASE_URL,
  process.env.REACT_APP_SUPABASE_ANON_KEY,
);

async function publicAction(body) {
  const { data, error } = await publicClient.functions.invoke(
    "document-public-action",
    { body },
  );
  if (error) throw error;
  if (!data?.ok) throw new Error(data?.message || "Akce selhala.");
  return data;
}

async function loadPdfBytesFromUrl(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Stažení PDF selhalo.");
  return new Uint8Array(await res.arrayBuffer());
}

export function PublicDocumentPage() {
  const { token } = useParams();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [guardianName, setGuardianName] = useState("");
  const [typedFullName, setTypedFullName] = useState("");
  const [signatureDataUrl, setSignatureDataUrl] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await publicAction({ action: "info", token });
        if (!cancelled) {
          setInfo(data);
          setGuardianName(data.guardianNameHint || "");
          setTypedFullName(
            data.cosignerNameHint || data.guardianNameHint || data.memberName || "",
          );
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Odkaz je neplatný.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const approve = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const preview = info?.previewUrl;
      if (!preview) throw new Error("Náhled PDF není dostupný.");
      const tempBytes = await loadPdfBytesFromUrl(preview);
      const finalBytes = await appendApprovalPageToPdf(tempBytes, {
        title: "Schválení zákonného zástupce",
        subtitle: "Schválení elektronického dokumentu zákonným zástupcem.",
        name: guardianName.trim(),
        extraLines: [
          "Prohlášení: Schvaluji jako zákonný zástupce obsah dokumentu a podpis člena.",
        ],
      });
      await publicAction({
        action: "approve",
        token,
        guardianName: guardianName.trim(),
        pdfBase64: bytesToBase64(finalBytes),
      });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const guardianSign = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const preview = info?.previewUrl || info?.templatePreviewUrl;
      if (!preview) throw new Error("PDF není dostupné.");
      const baseBytes = await loadPdfBytesFromUrl(preview);
      const finalBytes = await appendApprovalPageToPdf(baseBytes, {
        title: "Podpis zákonného zástupce",
        subtitle: "Elektronický podpis zákonného zástupce.",
        name: typedFullName.trim(),
        signatureDataUrl,
        extraLines: [
          "Prohlášení: Přečetl/a jsem dokument a souhlasím s účastí / obsahem.",
        ],
      });
      await publicAction({
        action: "guardian_sign",
        token,
        typedFullName: typedFullName.trim(),
        pdfBase64: bytesToBase64(finalBytes),
      });
      setDone(true);
    } catch (err) {
      setError(err.message || "Podpis selhal.");
    } finally {
      setSubmitting(false);
    }
  };

  const cosign = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const preview = info?.previewUrl;
      if (!preview) throw new Error("PDF není dostupné.");
      const baseBytes = await loadPdfBytesFromUrl(preview);
      const finalBytes = await appendApprovalPageToPdf(baseBytes, {
        title: "Spolupodpis",
        subtitle: "Druhý elektronický podpis dokumentu.",
        name: typedFullName.trim(),
        signatureDataUrl,
        extraLines: [
          "Prohlášení: Přečetl/a jsem dokument a spolupodepisuji.",
        ],
      });
      await publicAction({
        action: "cosign",
        token,
        typedFullName: typedFullName.trim(),
        pdfBase64: bytesToBase64(finalBytes),
      });
      setDone(true);
    } catch (err) {
      setError(err.message || "Spolupodpis selhal.");
    } finally {
      setSubmitting(false);
    }
  };

  const externalSign = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const meta = await publicAction({ action: "info", token });
      if (!meta.storagePath && !meta.templatePreviewUrl) {
        throw new Error("Šablona není dostupná.");
      }
      let templateBytes;
      if (String(meta.storagePath || "").startsWith("public:")) {
        templateBytes = await fetchTemplateBytes(meta.storagePath);
      } else {
        const res = await fetch(meta.templatePreviewUrl);
        if (!res.ok) throw new Error("Stažení šablony selhalo.");
        templateBytes = new Uint8Array(await res.arrayBuffer());
      }
      const signedBytes = await fillAndSignPdf({
        templateBytes,
        fields: meta.fields || [],
        fieldValues: { full_name: typedFullName.trim() },
        typedFullName: typedFullName.trim(),
        signatureDataUrl,
        appendCertPage: true,
      });
      await publicAction({
        action: "external_sign",
        token,
        typedFullName: typedFullName.trim(),
        pdfBase64: bytesToBase64(signedBytes),
      });
      setDone(true);
    } catch (err) {
      setError(err.message || "Podpis selhal.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-ctrl-bg flex items-center justify-center text-ctrl-text2 font-mono text-[11px] tracking-[2px] uppercase">
        Načítám dokument…
      </div>
    );
  }

  if (error && !info) {
    return (
      <div className="min-h-screen bg-ctrl-bg flex items-center justify-center p-6">
        <p className="font-mono text-[12px] text-ctrl-danger">{error}</p>
      </div>
    );
  }

  const mode = info?.mode;
  const canSignPad =
    agreed && typedFullName.trim().length >= 3 && Boolean(signatureDataUrl) && !submitting;

  return (
    <div className="min-h-screen bg-ctrl-bg text-ctrl-text">
      <div className="max-w-[960px] mx-auto p-4 sm:p-6 space-y-4">
        <div className="flex items-center gap-3">
          <img src="/ctrl_logo_bez_pozadi.png" alt="CTRL" className="h-10 w-auto" />
          <div>
            <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2">
              CTRL Europe — dokument
            </div>
            <h1 className="text-lg font-semibold">{info?.title}</h1>
          </div>
        </div>

        {info?.expired && (
          <p className="font-mono text-[11px] text-ctrl-danger">Tento odkaz už vypršel.</p>
        )}
        {done && (
          <p className="font-mono text-[11px] text-ctrl-success">
            Hotovo. Finální PDF bylo odesláno e-mailem.
          </p>
        )}

        {(info?.previewUrl || info?.templatePreviewUrl) && (
          <div className="border border-ctrl-border bg-ctrl-panel p-3 max-h-[55vh] overflow-y-auto">
            <PdfPagesPreview
              sourceUrl={info.previewUrl || info.templatePreviewUrl}
            />
          </div>
        )}

        {!done && !info?.expired && mode === "guardian_approve" && (
          <div className="border border-ctrl-border bg-ctrl-panel p-4 space-y-3">
            <p className="text-[13px] text-ctrl-text2 leading-relaxed">
              Člen <strong>{info.memberName}</strong> podepsal dokument. Napiš
              své jméno a schval jako zákonný zástupce — teprve potom se
              vygeneruje finální PDF a odešle e-mailem.
            </p>
            <label className="block">
              <span className="font-mono text-[9px] tracking-[1.2px] uppercase text-ctrl-text2 mb-1 block">
                Jméno zákonného zástupce
              </span>
              <input
                className={inputCls}
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
              />
            </label>
            {error && <p className="font-mono text-[10px] text-ctrl-danger">{error}</p>}
            <button
              type="button"
              disabled={submitting || guardianName.trim().length < 3}
              onClick={approve}
              className="border-0 py-2.5 px-4 text-[11px] font-bold tracking-[2px] uppercase bg-ctrl-accent text-white disabled:opacity-50"
            >
              {submitting ? "Odesílám…" : "Schválit jako zákonný zástupce"}
            </button>
          </div>
        )}

        {!done && !info?.expired && (mode === "guardian_sign" || mode === "cosign") && (
          <div className="border border-ctrl-border bg-ctrl-panel p-4 space-y-3">
            <p className="text-[13px] text-ctrl-text2">
              {mode === "cosign"
                ? `Dokument podepsal/a ${info.memberName || "člen"}. Doplň své jméno a spolupodepiš.`
                : "Přečti dokument, vyplň jméno a podepiš jako zákonný zástupce. Finální PDF přijde e-mailem."}
            </p>
            <label className="block">
              <span className="font-mono text-[9px] tracking-[1.2px] uppercase text-ctrl-text2 mb-1 block">
                Celé jméno
              </span>
              <input
                className={inputCls}
                value={typedFullName}
                onChange={(e) => setTypedFullName(e.target.value)}
              />
            </label>
            <label className="flex items-start gap-2 text-[12px]">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5"
              />
              Přečetl/a jsem a souhlasím
            </label>
            <SignaturePad onChange={setSignatureDataUrl} />
            {error && <p className="font-mono text-[10px] text-ctrl-danger">{error}</p>}
            <button
              type="button"
              disabled={!canSignPad}
              onClick={mode === "cosign" ? cosign : guardianSign}
              className="border-0 py-2.5 px-4 text-[11px] font-bold tracking-[2px] uppercase bg-ctrl-accent text-white disabled:opacity-50"
            >
              {submitting
                ? "Odesílám…"
                : mode === "cosign"
                  ? "Spolupodepsat"
                  : "Podepsat jako zákonný zástupce"}
            </button>
          </div>
        )}

        {!done && !info?.expired && mode === "external_sign" && (
          <div className="border border-ctrl-border bg-ctrl-panel p-4 space-y-3">
            <p className="text-[13px] text-ctrl-text2">
              Přečti dokument, vyplň jméno a podepiš. Finální PDF přijde e-mailem.
            </p>
            <label className="block">
              <span className="font-mono text-[9px] tracking-[1.2px] uppercase text-ctrl-text2 mb-1 block">
                Celé jméno
              </span>
              <input
                className={inputCls}
                value={typedFullName}
                onChange={(e) => setTypedFullName(e.target.value)}
              />
            </label>
            <label className="flex items-start gap-2 text-[12px]">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-0.5"
              />
              Přečetl/a jsem a souhlasím
            </label>
            <SignaturePad onChange={setSignatureDataUrl} />
            {error && <p className="font-mono text-[10px] text-ctrl-danger">{error}</p>}
            <button
              type="button"
              disabled={!canSignPad}
              onClick={externalSign}
              className="border-0 py-2.5 px-4 text-[11px] font-bold tracking-[2px] uppercase bg-ctrl-accent text-white disabled:opacity-50"
            >
              {submitting ? "Podepisuji…" : "Podepsat"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
