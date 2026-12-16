import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";

export function SignaturePad({
  onChange,
  className,
  height = 140,
  disabled = false,
}) {
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const last = useRef(null);
  const [empty, setEmpty] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent?.clientWidth || 320;
      const ratio = window.devicePixelRatio || 1;
      const prev = canvas.toDataURL("image/png");
      canvas.width = Math.floor(w * ratio);
      canvas.height = Math.floor(height * ratio);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${height}px`;
      const ctx = canvas.getContext("2d");
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#e8eaf0";
      ctx.lineWidth = 2;
      if (!empty && prev) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, w, height);
        img.src = prev;
      }
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [height, empty]);

  const emit = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (empty) {
      onChange?.(null);
      return;
    }
    onChange?.(canvas.toDataURL("image/png"));
  };

  const pointFromEvent = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const src = e.touches?.[0] || e;
    return {
      x: src.clientX - rect.left,
      y: src.clientY - rect.top,
    };
  };

  const start = (e) => {
    if (disabled) return;
    e.preventDefault();
    drawing.current = true;
    last.current = pointFromEvent(e);
  };

  const move = (e) => {
    if (!drawing.current || disabled) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const next = pointFromEvent(e);
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
    last.current = next;
    if (empty) setEmpty(false);
  };

  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    emit();
  };

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setEmpty(true);
    onChange?.(null);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <div className="border border-ctrl-border bg-ctrl-bg2/40 touch-none">
        <canvas
          ref={canvasRef}
          className={cn(
            "block w-full cursor-crosshair",
            disabled && "opacity-50 cursor-not-allowed",
          )}
          style={{ height }}
          onMouseDown={start}
          onMouseMove={move}
          onMouseUp={end}
          onMouseLeave={end}
          onTouchStart={start}
          onTouchMove={move}
          onTouchEnd={end}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[9px] text-ctrl-text3 tracking-wide">
          {empty ? "Podepiš se prstem nebo myší" : "Podpis připraven"}
        </span>
        <button
          type="button"
          onClick={clear}
          disabled={disabled || empty}
          className="font-mono text-[9px] tracking-[1.2px] uppercase py-1 px-2 border border-ctrl-border text-ctrl-text2 disabled:opacity-40 hover:border-ctrl-text2 hover:text-ctrl-text"
        >
          Vymazat
        </button>
      </div>
    </div>
  );
}
