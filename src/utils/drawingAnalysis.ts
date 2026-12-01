import { DrawingSheet, MeasurementItem, Point } from '../types/takeoff';

export interface ScaleDetectionResponse {
  status: 'reliable' | 'needs_confirmation';
  detectedRatio?: string;
  pixelsPerMeter?: number;
  referenceLabel?: string;
  referenceLengthMeters?: number;
  summary: string;
}

export interface DetectedTakeoffElement {
  name: string;
  kind: 'area' | 'wall' | 'count';
  category: string;
  itemType?: string;
  wallHeight?: number;
  wallThickness?: number;
  slabThickness?: number;
  points: Point[];
}

export interface DrawingAnalysisResponse {
  summary: string;
  elements: DetectedTakeoffElement[];
}

/**
 * Downscale a large PNG data URL to a crisp JPEG/PNG (max 1600px) so server analysis is fast and reliable.
 */
async function prepareImageForAnalysis(
  dataUrl: string,
  originalWidth: number,
  originalHeight: number
): Promise<{ imageDataUrl: string; width: number; height: number }> {
  const maxDim = 1600;
  if (originalWidth <= maxDim && originalHeight <= maxDim && dataUrl.length < 3_500_000) {
    return { imageDataUrl: dataUrl, width: originalWidth, height: originalHeight };
  }

  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || originalWidth) * scale));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || originalHeight) * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ imageDataUrl: dataUrl, width: originalWidth, height: originalHeight });
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      // Note: we pass originalWidth/originalHeight to the server so returned pixel coordinates
      // map 1:1 back to the full-size DrawingSheet coordinate space.
      resolve({
        imageDataUrl: canvas.toDataURL('image/jpeg', 0.88),
        width: originalWidth,
        height: originalHeight
      });
    };
    img.onerror = () =>
      resolve({ imageDataUrl: dataUrl, width: originalWidth, height: originalHeight });
    img.src = dataUrl;
  });
}

export async function detectDrawingScale(sheet: DrawingSheet): Promise<ScaleDetectionResponse> {
  if (!sheet.url) {
    return {
      status: 'reliable',
      detectedRatio: sheet.defaultScale || '1:100',
      pixelsPerMeter: sheet.scaleZones?.[0]?.pixelsPerMeter || 40,
      summary: `This drawing includes a verified ${sheet.defaultScale || '1:100'} scale.`
    };
  }

  const width = sheet.width || 1100;
  const height = sheet.height || 750;
  const prepared = await prepareImageForAnalysis(sheet.url, width, height);

  const response = await fetch('/api/drawing/detect-scale', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageDataUrl: prepared.imageDataUrl,
      width: prepared.width,
      height: prepared.height,
      pdfTextHint: sheet.extractedPdfText,
      fileName: sheet.title
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data?.error ||
        'We could not automatically check the scale on this drawing. Please confirm it below.'
    );
  }

  return data as ScaleDetectionResponse;
}

export async function analyzeDrawingForTakeoff(
  sheet: DrawingSheet,
  pixelsPerMeter: number,
  scaleRatio: string
): Promise<DrawingAnalysisResponse> {
  if (!sheet.url) {
    return {
      summary: 'Existing measurements are ready to review below.',
      elements: []
    };
  }

  const width = sheet.width || 1100;
  const height = sheet.height || 750;
  const prepared = await prepareImageForAnalysis(sheet.url, width, height);

  const response = await fetch('/api/drawing/analyze-takeoff', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageDataUrl: prepared.imageDataUrl,
      width: prepared.width,
      height: prepared.height,
      pixelsPerMeter,
      scaleRatio,
      fileName: sheet.title
    })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data?.error ||
        'We could not complete automatic drawing analysis right now. You can retry or measure directly on the drawing.'
    );
  }

  return data as DrawingAnalysisResponse;
}

const ELEMENT_COLORS: Record<'area' | 'wall' | 'count', string[]> = {
  area: ['#0f766e', '#0369a1', '#047857', '#4338ca', '#0e7490'],
  wall: ['#2563eb', '#1d4ed8', '#334155'],
  count: ['#d97706', '#b45309', '#c2410c']
};

export function convertDetectedElementsToMeasurements(
  elements: DetectedTakeoffElement[],
  defaultFolderId: string,
  scaleZoneId: string
): MeasurementItem[] {
  const now = Date.now();
  return elements.map((el, index) => {
    const palette = ELEMENT_COLORS[el.kind] || ELEMENT_COLORS.area;
    const color = palette[index % palette.length];
    const uid = `uid-ai-${now}-${index}-${Math.random().toString(36).slice(2, 6)}`;
    const id = `m_ai_${now}_${index}`;

    if (el.kind === 'wall') {
      return {
        id,
        uid,
        name: el.name,
        folderId: defaultFolderId,
        tool: 'line',
        points: Array.isArray(el.points) ? el.points : [],
        color,
        scaleZoneId,
        recipeType: 'wall',
        recipeConfig: {
          height: el.wallHeight ?? 2.8,
          thickness: el.wallThickness ?? 0.2,
          outputLinear: true,
          outputArea: true,
          outputVolume: false,
          outputFormwork: false
        },
        hiddenDimensionsPrompted: true,
        isUnlinkedMultiplier: false,
        revision: 'RevA',
        timestamp: now + index,
        source: 'ai',
        verificationStatus: 'unverified',
        notes: 'Identified automatically from drawing — please review and verify.'
      };
    }

    if (el.kind === 'count') {
      const lower = (el.itemType || el.name).toLowerCase();
      const isDoor = lower.includes('door');
      return {
        id,
        uid,
        name: el.name,
        folderId: defaultFolderId,
        tool: 'count',
        points: Array.isArray(el.points) ? el.points : [],
        color,
        scaleZoneId,
        recipeType: 'count',
        recipeConfig: {
          itemType: el.itemType || el.name,
          width: isDoor ? 0.9 : undefined,
          unitRate: isDoor ? 240 : 180
        },
        hiddenDimensionsPrompted: true,
        isUnlinkedMultiplier: false,
        revision: 'RevA',
        timestamp: now + index,
        source: 'ai',
        verificationStatus: 'unverified',
        notes: 'Identified automatically from drawing — please review and verify.'
      };
    }

    // Default: room / floor area
    return {
      id,
      uid,
      name: el.name,
      folderId: defaultFolderId,
      tool: 'polygon',
      points: Array.isArray(el.points) ? el.points : [],
      color,
      scaleZoneId,
      recipeType: 'floor',
      recipeConfig: {
        thickness: el.slabThickness ?? 0.15,
        outputNetArea: true,
        outputPerimeter: false,
        outputSkirting: false,
        autoDeductDoors: false,
        defaultDoorWidth: 0.9,
        outputSlabVolume: false
      },
      hiddenDimensionsPrompted: true,
      isUnlinkedMultiplier: false,
      revision: 'RevA',
      timestamp: now + index,
      source: 'ai',
      verificationStatus: 'unverified',
      notes: 'Identified automatically from drawing — please review and verify.'
    };
  });
}
