import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";
import {
  cancelCanvasRender,
  loadPdfDocument,
  renderPdfPageToCanvas,
} from "../lib/pdfjs";

export function PdfPagesPreview({
  sourceUrl,
  className,
  scale = 1.15,
  onPageCount,
}) {
  const containerRef = useRef(null);
  const canvasesRef = useRef([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageCount, setPageCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    canvasesRef.current = [];
    const run = async () => {
      if (!sourceUrl || !containerRef.current) return;
      setLoading(true);
      setError(null);
      containerRef.current.innerHTML = "";
      try {
        const pdf = await loadPdfDocument({ url: sourceUrl, withCredentials: false });
        if (cancelled) return;
        setPageCount(pdf.numPages);
        onPageCount?.(pdf.numPages);
        for (let i = 1; i <= pdf.numPages; i += 1) {
          if (cancelled) return;
          const page = await pdf.getPage(i);
          const wrap = document.createElement("div");
          wrap.className = "mb-3 border border-ctrl-border bg-white last:mb-0";
          const label = document.createElement("div");
          label.className =
            "font-mono text-[9px] tracking-[1.5px] uppercase text-ctrl-text2 px-2 py-1 border-b border-ctrl-border bg-ctrl-bg2";
          label.textContent = `Stránka ${i} / ${pdf.numPages}`;
          const canvas = document.createElement("canvas");
          canvas.className = "block w-full h-auto";
          wrap.appendChild(label);
          wrap.appendChild(canvas);
          containerRef.current.appendChild(wrap);
          canvasesRef.current.push(canvas);
          const viewport = page.getViewport({ scale: 1 });
          const parentWidth = containerRef.current.clientWidth || 640;
          const fitScale = Math.min(scale, parentWidth / viewport.width);
          const vp = await renderPdfPageToCanvas(page, canvas, fitScale);
          if (cancelled || !vp) return;
          canvas.style.width = "100%";
          canvas.style.height = "auto";
        }
      } catch (err) {
        if (cancelled) return;
        if (
          err?.name === "RenderingCancelledException" ||
          /cancel/i.test(err?.message || "")
        ) {
          return;
        }
        setError(err?.message || "Náhled PDF se nepodařilo načíst.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
      for (const canvas of canvasesRef.current) cancelCanvasRender(canvas);
      canvasesRef.current = [];
    };
  }, [sourceUrl, scale, onPageCount]);

  return (
    <div className={cn("relative", className)}>
      {loading && (
        <p className="font-mono text-[10px] text-ctrl-text2 tracking-wide py-6 text-center">
          Načítám PDF…
        </p>
      )}
      {error && (
        <p className="font-mono text-[10px] text-ctrl-danger tracking-wide py-6 text-center">
          {error}
        </p>
      )}
      <div ref={containerRef} className={cn(loading && "min-h-[120px]")} />
      {!loading && !error && pageCount === 0 && (
        <p className="font-mono text-[10px] text-ctrl-text2 tracking-wide py-6 text-center">
          Dokument je prázdný.
        </p>
      )}
    </div>
  );
}
