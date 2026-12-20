import * as pdfjsLib from "pdfjs-dist/build/pdf";
import pdfjsWorker from "pdfjs-dist/build/pdf.worker.entry";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export { pdfjsLib };

/** Track in-flight page.render() tasks so the same canvas is never reused mid-render. */
const canvasRenderTasks = new WeakMap();

export async function loadPdfDocument(source) {
  const loadingTask = pdfjsLib.getDocument(source);
  return loadingTask.promise;
}

export function cancelCanvasRender(canvas) {
  const prev = canvasRenderTasks.get(canvas);
  if (!prev) return;
  try {
    prev.cancel();
  } catch {
    // ignore
  }
  canvasRenderTasks.delete(canvas);
}

export async function renderPdfPageToCanvas(page, canvas, scale = 1.25) {
  cancelCanvasRender(canvas);

  const viewport = page.getViewport({ scale });
  const context = canvas.getContext("2d");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;

  const task = page.render({ canvasContext: context, viewport });
  canvasRenderTasks.set(canvas, task);

  try {
    await task.promise;
    return viewport;
  } catch (err) {
    // pdf.js throws RenderingCancelledException when we cancel — swallow it.
    if (err?.name === "RenderingCancelledException" || /cancel/i.test(err?.message || "")) {
      return null;
    }
    throw err;
  } finally {
    if (canvasRenderTasks.get(canvas) === task) {
      canvasRenderTasks.delete(canvas);
    }
  }
}
