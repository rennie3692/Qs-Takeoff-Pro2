import * as pdfjsLib from 'pdfjs-dist';

// Initialize worker in browser environment
if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();
  } catch {
    // Fallback if URL resolution fails
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
  }
}

export interface RenderedPlanResult {
  dataUrl: string;
  width: number;
  height: number;
  pageCount: number;
  currentPage: number;
  extractedText?: string;
}

export interface UploadProgressUpdate {
  percent: number;
  label: string;
}

export type UploadProgressCallback = (update: UploadProgressUpdate) => void;

/**
 * Cached PDF document instances to allow fast, non-transferring page switching
 */
const pdfDocCache = new Map<string, any>();

export function clearPdfDocCache(key?: string) {
  if (key) {
    const doc = pdfDocCache.get(key);
    if (doc) {
      try {
        doc.destroy?.();
      } catch {
        // ignore
      }
      pdfDocCache.delete(key);
    }
  } else {
    pdfDocCache.forEach(doc => {
      try {
        doc.destroy?.();
      } catch {
        // ignore
      }
    });
    pdfDocCache.clear();
  }
}

/**
 * Check if an ArrayBuffer has been detached by a Web Worker transfer
 */
export function isBufferDetached(buffer: ArrayBuffer): boolean {
  if (!buffer) return true;
  if ((buffer as any).detached === true) return true;
  if (buffer.byteLength === 0) return true;
  try {
    new Uint8Array(buffer, 0, 0);
    return false;
  } catch {
    return true;
  }
}

/**
 * Render a specific page of a PDF file to a high-resolution data URL.
 * Safely clones buffers to prevent PDF.js Web Worker transfers from detaching original buffers.
 * Supports optional rotation in 90-degree increments and progress reporting.
 */
export async function renderPdfPage(
  fileOrBuffer: File | Blob | ArrayBuffer | Uint8Array,
  pageNum: number = 1,
  targetWidth: number = 1200,
  cacheKey?: string,
  rotation: 0 | 90 | 180 | 270 = 0,
  onProgress?: UploadProgressCallback
): Promise<RenderedPlanResult> {
  let pdf: any = null;

  onProgress?.({ percent: 15, label: 'Reading PDF file...' });

  // 1. Try to retrieve existing loaded document from cache to avoid re-parsing
  if (cacheKey && pdfDocCache.has(cacheKey)) {
    try {
      pdf = pdfDocCache.get(cacheKey);
      if (!pdf || pdf.destroyed) {
        pdfDocCache.delete(cacheKey);
        pdf = null;
      }
    } catch {
      pdfDocCache.delete(cacheKey);
      pdf = null;
    }
  }

  // 2. If not cached, load and parse document safely
  if (!pdf) {
    let safeBufferCopy: ArrayBuffer;

    if (fileOrBuffer instanceof File || fileOrBuffer instanceof Blob) {
      const freshBuffer = await fileOrBuffer.arrayBuffer();
      safeBufferCopy = freshBuffer.slice(0);
    } else if (fileOrBuffer instanceof ArrayBuffer) {
      if (isBufferDetached(fileOrBuffer)) {
        throw new Error('The PDF file data needs to be reloaded. Please re-upload or retry.');
      }
      safeBufferCopy = fileOrBuffer.slice(0);
    } else if (ArrayBuffer.isView(fileOrBuffer)) {
      const view = fileOrBuffer as Uint8Array;
      if (isBufferDetached(view.buffer)) {
        throw new Error('The PDF file data needs to be reloaded. Please re-upload or retry.');
      }
      safeBufferCopy = view.slice().buffer;
    } else {
      throw new Error('Unsupported PDF data format.');
    }

    onProgress?.({ percent: 35, label: 'Opening PDF document...' });

    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(safeBufferCopy),
      cMapUrl: 'https://unpkg.com/pdfjs-dist@4.10.38/cmaps/',
      cMapPacked: true
    });

    pdf = await loadingTask.promise;

    if (cacheKey) {
      pdfDocCache.set(cacheKey, pdf);
    }
  }

  const pageCount = pdf.numPages;
  const safePageNum = Math.min(Math.max(1, pageNum), pageCount);

  onProgress?.({
    percent: 60,
    label:
      pageCount > 1
        ? `Rendering page ${safePageNum} of ${pageCount}...`
        : 'Rendering drawing page...'
  });

  const page = await pdf.getPage(safePageNum);

  const effectiveRotation = (((page.rotate || 0) + rotation) % 360 + 360) % 360;
  const unscaledViewport = page.getViewport({ scale: 1.0, rotation: effectiveRotation });
  const scale = targetWidth / unscaledViewport.width;
  const viewport = page.getViewport({
    scale: Math.max(scale, 1.5),
    rotation: effectiveRotation
  });

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    throw new Error('Your browser could not initialize the drawing renderer.');
  }

  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);

  const renderContext = {
    canvasContext: context,
    viewport: viewport
  };

  await page.render(renderContext as any).promise;

  let extractedText = '';
  try {
    const textContent = await page.getTextContent();
    extractedText = (textContent?.items || [])
      .map((item: any) => (typeof item?.str === 'string' ? item.str : ''))
      .filter(Boolean)
      .join(' ')
      .slice(0, 3000);
  } catch {
    // Non-fatal: scanned PDFs may not contain text layers
  }

  onProgress?.({ percent: 92, label: 'Preparing preview...' });
  const dataUrl = canvas.toDataURL('image/png', 0.95);
  onProgress?.({ percent: 100, label: 'Drawing ready' });

  return {
    dataUrl,
    width: canvas.width,
    height: canvas.height,
    pageCount,
    currentPage: safePageNum,
    extractedText: extractedText || undefined
  };
}

/**
 * Load an image file (PNG, JPG, SVG, WebP) to a data URL with measured dimensions
 */
export async function renderImageFile(
  file: File,
  onProgress?: UploadProgressCallback
): Promise<RenderedPlanResult> {
  onProgress?.({ percent: 25, label: 'Reading image file...' });
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const dataUrl = e.target?.result as string;
      onProgress?.({ percent: 65, label: 'Preparing drawing preview...' });
      const img = new Image();
      img.onload = () => {
        onProgress?.({ percent: 100, label: 'Drawing ready' });
        resolve({
          dataUrl,
          width: img.naturalWidth || 1100,
          height: img.naturalHeight || 750,
          pageCount: 1,
          currentPage: 1
        });
      };
      img.onerror = () => {
        reject(new Error('This image could not be decoded. Please try a PNG, JPG, or PDF file.'));
      };
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error('Could not read the selected file. Please retry.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Rotate a raster dataUrl cleanly by +90 or -90 degrees and return the new upright dataUrl + swapped dimensions.
 */
export async function rotateImageDataUrl(
  dataUrl: string,
  deltaDegrees: 90 | -90
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const srcW = img.naturalWidth || img.width || 1100;
      const srcH = img.naturalHeight || img.height || 750;
      const canvas = document.createElement('canvas');
      canvas.width = srcH;
      canvas.height = srcW;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable for rotation'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((deltaDegrees * Math.PI) / 180);
      ctx.drawImage(img, -srcW / 2, -srcH / 2);
      resolve({
        dataUrl: canvas.toDataURL('image/png', 0.95),
        width: canvas.width,
        height: canvas.height
      });
    };
    img.onerror = () => reject(new Error('Could not rotate drawing image.'));
    img.src = dataUrl;
  });
}

/**
 * Process any uploaded file (PDF or image) and return a rendered plan
 */
export async function processUploadedPlanFile(
  file: File,
  pageNum: number = 1,
  cacheKey?: string,
  onProgress?: UploadProgressCallback
): Promise<RenderedPlanResult> {
  if (file.size === 0) {
    throw new Error('The selected file appears to be empty.');
  }

  const lower = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
  const isSupportedImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|svg|bmp|gif)$/i.test(lower);

  if (!isPdf && !isSupportedImage) {
    throw new Error('Unsupported file format. Please upload a PDF, PNG, JPG, or SVG drawing.');
  }

  if (isPdf) {
    return await renderPdfPage(file, pageNum, 1200, cacheKey, 0, onProgress);
  } else {
    return await renderImageFile(file, onProgress);
  }
}
