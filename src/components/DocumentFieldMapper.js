import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cn } from "../lib/utils";
import {
  FIELD_TYPES,
  createFieldDraft,
  fieldTypeLabel,
} from "../lib/documentSigning";
import {
  cancelCanvasRender,
  loadPdfDocument,
  renderPdfPageToCanvas,
} from "../lib/pdfjs";

/**
 * Admin UI: place / move / resize field boxes on any PDF page.
 * Fields use PDF coordinates (origin bottom-left).
 */
export function DocumentFieldMapper({
  sourceUrl,
  fields,
  onChange,
  pageCount,
  onPageCount,
}) {
  const canvasRef = useRef(null);
  const layerRef = useRef(null);
  const pdfRef = useRef(null);
  const dragRef = useRef(null);
  const suppressClickRef = useRef(false);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(pageCount || 1);
  const [tool, setTool] = useState("select");
  const [selectedId, setSelectedId] = useState(null);
  const [viewport, setViewport] = useState(null);
  const [pageSize, setPageSize] = useState({ width: 595, height: 842 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const pageFields = useMemo(
    () => (fields || []).filter((f) => Number(f.page) === page),
    [fields, page],
  );

  const fieldsPerPage = useMemo(() => {
    const map = {};
    for (const f of fields || []) {
      const p = Number(f.page) || 1;
      map[p] = (map[p] || 0) + 1;
    }
    return map;
  }, [fields]);

  const loadPdf = useCallback(async () => {
    if (!sourceUrl) return null;
    if (pdfRef.current?.sourceUrl === sourceUrl && pdfRef.current.doc) {
      return pdfRef.current.doc;
    }
    const doc = await loadPdfDocument({ url: sourceUrl });
    pdfRef.current = { sourceUrl, doc };
    const pages = doc.numPages || 1;
    setTotalPages(pages);
    onPageCount?.(pages);
    return doc;
  }, [sourceUrl, onPageCount]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!sourceUrl || !canvasRef.current) return;
      setLoading(true);
      setError(null);
      try {
        const pdf = await loadPdf();
        if (cancelled || !pdf) return;
        const safePage = Math.min(Math.max(1, page), pdf.numPages || 1);
        if (safePage !== page) {
          setPage(safePage);
          return;
        }
        const pdfPage = await pdf.getPage(safePage);
        if (cancelled || !canvasRef.current) return;
        const base = pdfPage.getViewport({ scale: 1 });
        setPageSize({ width: base.width, height: base.height });
        const parentWidth = canvasRef.current.parentElement?.clientWidth || 640;
        const scale = Math.min(1.35, parentWidth / base.width);
        const vp = await renderPdfPageToCanvas(
          pdfPage,
          canvasRef.current,
          scale,
        );
        if (cancelled || !vp) return;
        setViewport(vp);
      } catch (err) {
        if (cancelled) return;
        if (
          err?.name === "RenderingCancelledException" ||
          /cancel/i.test(err?.message || "")
        ) {
          return;
        }
        setError(err?.message || "PDF se nepodařilo načíst.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    run();
    return () => {
      cancelled = true;
      if (canvasRef.current) cancelCanvasRender(canvasRef.current);
    };
  }, [sourceUrl, page, loadPdf]);

  useEffect(() => {
    pdfRef.current = null;
    setPage(1);
  }, [sourceUrl]);

  const toPdf = (clientX, clientY) => {
    if (!layerRef.current || !viewport) return null;
    const rect = layerRef.current.getBoundingClientRect();
    const canvasX = ((clientX - rect.left) / rect.width) * viewport.width;
    const canvasY = ((clientY - rect.top) / rect.height) * viewport.height;
    const scale = viewport.scale || 1;
    const pdfX = canvasX / scale;
    const pdfY = pageSize.height - canvasY / scale;
    return { pdfX, pdfY };
  };

  const cssBox = (field) => {
    if (!viewport) return { display: "none" };
    const scale = viewport.scale || 1;
    const left = field.x * scale;
    const top = (pageSize.height - field.y - field.height) * scale;
    return {
      left: `${(left / viewport.width) * 100}%`,
      top: `${(top / viewport.height) * 100}%`,
      width: `${((field.width * scale) / viewport.width) * 100}%`,
      height: `${((field.height * scale) / viewport.height) * 100}%`,
    };
  };

  const updateField = (id, patch) => {
    onChange((prev) =>
      (prev || []).map((f) => (f.id === id ? { ...f, ...patch } : f)),
    );
  };

  const removeField = (id) => {
    onChange((prev) => (prev || []).filter((f) => f.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const goToPage = (next) => {
    const clamped = Math.min(Math.max(1, next), totalPages || 1);
    if (clamped === page) return;
    setSelectedId(null);
    setPage(clamped);
  };

  const onLayerPointerDown = (e) => {
    if (e.target !== layerRef.current) return;
    if (tool === "select") {
      setSelectedId(null);
      return;
    }
    // Place mode: create on pointerdown so trailing click after drag can't duplicate.
    if (suppressClickRef.current) return;
    const pt = toPdf(e.clientX, e.clientY);
    if (!pt) return;
    const draft = createFieldDraft(tool, page, pt.pdfX, pt.pdfY);
    draft.x = Math.min(Math.max(0, draft.x), pageSize.width - draft.width);
    draft.y = Math.min(Math.max(0, draft.y), pageSize.height - draft.height);
    onChange((prev) => [...(prev || []), draft]);
    setSelectedId(draft.id);
    // Stay in place mode but mark this gesture so mouseup/click doesn't do more.
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 250);
  };

  const startDrag = (e, field, mode) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.button != null && e.button !== 0) return;
    setSelectedId(field.id);
    const pt = toPdf(e.clientX, e.clientY);
    if (!pt) return;

    dragRef.current = {
      id: field.id,
      mode,
      startX: pt.pdfX,
      startY: pt.pdfY,
      orig: { ...field },
      moved: false,
    };
    suppressClickRef.current = true;

    const onMove = (ev) => {
      const drag = dragRef.current;
      if (!drag) return;
      const next = toPdf(ev.clientX, ev.clientY);
      if (!next) return;
      const dx = next.pdfX - drag.startX;
      const dy = next.pdfY - drag.startY;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) drag.moved = true;

      if (drag.mode === "move") {
        updateField(drag.id, {
          x: Math.min(
            Math.max(0, drag.orig.x + dx),
            pageSize.width - drag.orig.width,
          ),
          y: Math.min(
            Math.max(0, drag.orig.y + dy),
            pageSize.height - drag.orig.height,
          ),
        });
      } else if (drag.mode === "resize") {
        const width = Math.min(
          pageSize.width - drag.orig.x,
          Math.max(40, drag.orig.width + dx),
        );
        const height = Math.min(
          pageSize.height - drag.orig.y,
          Math.max(14, drag.orig.height - dy),
        );
        updateField(drag.id, { width, height });
      }
    };

    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      // Keep suppressing canvas place for a beat so the trailing click
      // after resize/drag does not create a new field.
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 280);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const pages = Math.max(totalPages || 1, pageCount || 1);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5 items-center">
        <button
          type="button"
          onClick={() => setTool("select")}
          className={cn(
            "font-mono text-[9px] tracking-[1px] uppercase py-1 px-2 border transition-colors",
            tool === "select"
              ? "border-ctrl-accent text-ctrl-accent bg-[rgba(42,107,255,0.08)]"
              : "border-ctrl-border text-ctrl-text2 hover:text-ctrl-text",
          )}
        >
          Výběr
        </button>
        {FIELD_TYPES.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => setTool(item.type)}
            className={cn(
              "font-mono text-[9px] tracking-[1px] uppercase py-1 px-2 border transition-colors",
              tool === item.type
                ? "border-ctrl-accent text-ctrl-accent bg-[rgba(42,107,255,0.08)]"
                : "border-ctrl-border text-ctrl-text2 hover:text-ctrl-text",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => goToPage(page - 1)}
          className="font-mono text-[9px] tracking-[1px] uppercase py-1 px-2 border border-ctrl-border text-ctrl-text2 disabled:opacity-40"
        >
          ← Předchozí
        </button>
        <span className="font-mono text-[10px] text-ctrl-text tracking-wide">
          Stránka {page} / {pages}
        </span>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => goToPage(page + 1)}
          className="font-mono text-[9px] tracking-[1px] uppercase py-1 px-2 border border-ctrl-border text-ctrl-text2 disabled:opacity-40"
        >
          Další →
        </button>
        <span className="font-mono text-[9px] text-ctrl-text3 tracking-wide">
          {tool === "select"
            ? "Režim výběru — přesouvej a měň velikost bez nových polí"
            : `Klikni do prázdna = nové pole (${fieldTypeLabel(tool)})`}
        </span>
      </div>

      {pages > 1 && (
        <div className="flex flex-wrap gap-1 max-h-[72px] overflow-y-auto border border-ctrl-border bg-ctrl-bg2/20 p-1.5">
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => {
            const count = fieldsPerPage[n] || 0;
            return (
              <button
                key={n}
                type="button"
                onClick={() => goToPage(n)}
                className={cn(
                  "min-w-[36px] font-mono text-[9px] tracking-wide py-1 px-1.5 border transition-colors",
                  page === n
                    ? "border-ctrl-accent text-ctrl-accent bg-[rgba(42,107,255,0.1)]"
                    : "border-ctrl-border text-ctrl-text2 hover:text-ctrl-text",
                )}
                title={count ? `${count} polí` : "Bez polí"}
              >
                {n}
                {count > 0 ? `·${count}` : ""}
              </button>
            );
          })}
        </div>
      )}

      <div className="relative border border-ctrl-border bg-ctrl-bg2/20 overflow-auto">
        {loading && (
          <p className="absolute inset-0 z-10 flex items-center justify-center font-mono text-[10px] text-ctrl-text2 bg-ctrl-panel/70">
            Načítám stránku {page}…
          </p>
        )}
        {error && (
          <p className="p-4 font-mono text-[10px] text-ctrl-danger">{error}</p>
        )}
        <div className="relative inline-block min-w-full">
          <canvas ref={canvasRef} className="block max-w-full h-auto" />
          <div
            ref={layerRef}
            className={cn(
              "absolute inset-0",
              tool === "select" ? "cursor-default" : "cursor-crosshair",
            )}
            onPointerDown={onLayerPointerDown}
          >
            {pageFields.map((field) => (
              <div
                key={field.id}
                style={cssBox(field)}
                className={cn(
                  "absolute border border-ctrl-accent bg-[rgba(42,107,255,0.18)] text-[9px] font-mono text-ctrl-accent overflow-visible select-none touch-none",
                  selectedId === field.id && "ring-1 ring-ctrl-accent z-10",
                )}
                onPointerDown={(e) => startDrag(e, field, "move")}
              >
                <div className="px-1 py-0.5 truncate bg-[rgba(10,11,20,0.55)] text-white pointer-events-none">
                  {field.label || fieldTypeLabel(field.type)}
                </div>
                <button
                  type="button"
                  className="absolute -top-2 -right-2 w-5 h-5 bg-ctrl-danger text-white text-[11px] leading-none z-20"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    removeField(field.id);
                  }}
                  aria-label="Smazat pole"
                >
                  ×
                </button>
                <div
                  className="absolute -right-1 -bottom-1 w-3.5 h-3.5 bg-ctrl-accent cursor-se-resize z-20"
                  onPointerDown={(e) => startDrag(e, field, "resize")}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <p className="font-mono text-[9px] text-ctrl-text3 tracking-wide">
        Celkem polí: {(fields || []).length} · na stránce {page}: {pageFields.length}
      </p>
    </div>
  );
}
