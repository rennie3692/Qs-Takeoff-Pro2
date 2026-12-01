import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_NAME = 'gemini-4-hydrogen';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function extractFriendlyGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 502,
      message:
        'Automatic drawing analysis could not connect because the AI key is missing or invalid. You can still set the scale and measure directly on the drawing.'
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'The drawing analysis service is temporarily busy. Please wait a moment and try again, or measure manually on the drawing.'
    };
  }
  return {
    status: 500,
    message:
      'We could not complete automatic drawing analysis right now. You can retry or measure directly on the drawing.'
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  /**
   * POST /api/drawing/detect-scale
   * Checks whether a reliable scale can be established from an uploaded drawing image
   * (looking for printed scales, scale bars, and clear dimension lines with real lengths).
   */
  app.post('/api/drawing/detect-scale', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'Automatic scale checking is unavailable right now. Please confirm the drawing scale manually below.'
      });
    }

    const { imageDataUrl, width, height, pdfTextHint, fileName } = req.body || {};
    const parsedImage = parseDataUrl(imageDataUrl);
    if (!parsedImage || !Number.isFinite(width) || !Number.isFinite(height)) {
      return res.status(400).json({ error: 'A valid rendered drawing image and dimensions are required.' });
    }

    const prompt = [
      'You are a careful Quantity Surveyor inspecting a construction drawing to check whether its scale can be established reliably.',
      `Drawing filename: ${typeof fileName === 'string' ? fileName : 'Uploaded drawing'}`,
      `Image dimensions: ${Math.round(width)} x ${Math.round(height)} pixels.`,
      pdfTextHint
        ? `Text extracted from the PDF page (may include title block or dimensions): ${String(pdfTextHint).slice(0, 2000)}`
        : 'No PDF text layer available; inspect the image visually.',
      '',
      'Your task:',
      '1. Look for any printed scale ratio in the title block or labels (e.g., "1:100", "1:50", "1:200", "1:20").',
      '2. Look for ONE clearly legible dimension line or graphic scale bar on the drawing whose two endpoints you can locate accurately in normalized 0..1000 image coordinates (where x=0 is left edge, x=1000 is right edge, y=0 is top edge, y=1000 is bottom edge) AND whose real-world length is printed clearly.',
      '3. Be honest and conservative:',
      '   - Set canEstablishReliably=true ONLY if you found a clearly readable dimension line or graphic scale bar with high-confidence endpoints and real length in meters, so pixel-to-meter calibration is geometrically verifiable.',
      '   - If you ONLY see a printed ratio like "1:100" in the title block without a verifiable dimension line, set canEstablishReliably=false (because scanned/exported image DPI varies), put that ratio in detectedRatio, and explain briefly in plain English that the user should confirm it.',
      '   - If no scale or dimension is readable, set canEstablishReliably=false and explain simply.',
      'Keep summary to 1-2 short plain-English sentences without technical jargon.'
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: {
          parts: [
            { inlineData: { mimeType: parsedImage.mimeType, data: parsedImage.data } },
            { text: prompt }
          ]
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              canEstablishReliably: { type: Type.BOOLEAN },
              confidence: { type: Type.STRING, description: 'high, medium, or low' },
              detectedRatio: {
                type: Type.STRING,
                description: 'Printed ratio like 1:100 if found, otherwise empty string'
              },
              referenceLabel: {
                type: Type.STRING,
                description: 'Short label of the dimension used, e.g. "Overall width 12.0 m"'
              },
              referenceLengthMeters: {
                type: Type.NUMBER,
                description: 'Real length in meters of the measured reference line, or 0 if none'
              },
              x1: { type: Type.NUMBER, description: 'Start X in 0..1000 normalized coords' },
              y1: { type: Type.NUMBER, description: 'Start Y in 0..1000 normalized coords' },
              x2: { type: Type.NUMBER, description: 'End X in 0..1000 normalized coords' },
              y2: { type: Type.NUMBER, description: 'End Y in 0..1000 normalized coords' },
              summary: {
                type: Type.STRING,
                description: 'Plain English 1-2 sentence explanation for the user.'
              }
            },
            required: ['canEstablishReliably', 'confidence', 'summary']
          }
        }
      });

      const rawText = (response.text ?? '{}').trim();
      const result = JSON.parse(rawText);

      const detectedRatio =
        typeof result.detectedRatio === 'string' && /^\d+\s*:\s*\d+$/.test(result.detectedRatio.trim())
          ? result.detectedRatio.replace(/\s+/g, '')
          : undefined;

      const refLen = Number(result.referenceLengthMeters || 0);
      const x1 = Number(result.x1);
      const y1 = Number(result.y1);
      const x2 = Number(result.x2);
      const y2 = Number(result.y2);

      const hasCoords =
        Number.isFinite(x1) &&
        Number.isFinite(y1) &&
        Number.isFinite(x2) &&
        Number.isFinite(y2) &&
        x1 >= 0 &&
        x1 <= 1000 &&
        x2 >= 0 &&
        x2 <= 1000 &&
        y1 >= 0 &&
        y1 <= 1000 &&
        y2 >= 0 &&
        y2 <= 1000;

      let pixelsPerMeter: number | undefined;
      if (hasCoords && refLen > 0.2 && refLen < 500) {
        const px1 = (x1 / 1000) * width;
        const py1 = (y1 / 1000) * height;
        const px2 = (x2 / 1000) * width;
        const py2 = (y2 / 1000) * height;
        const measuredPx = Math.hypot(px2 - px1, py2 - py1);
        if (measuredPx >= 40) {
          const computed = Math.round((measuredPx / refLen) * 10) / 10;
          if (computed >= 2 && computed <= 600) {
            pixelsPerMeter = computed;
          }
        }
      }

      const isReliable =
        Boolean(result.canEstablishReliably) &&
        String(result.confidence || '').toLowerCase() === 'high' &&
        typeof pixelsPerMeter === 'number';

      const finalRatio =
        detectedRatio ||
        (pixelsPerMeter ? `1:${Math.max(1, Math.round(4000 / pixelsPerMeter))}` : undefined);

      return res.json({
        status: isReliable ? 'reliable' : 'needs_confirmation',
        detectedRatio: finalRatio,
        pixelsPerMeter: isReliable ? pixelsPerMeter : undefined,
        referenceLabel: typeof result.referenceLabel === 'string' ? result.referenceLabel : undefined,
        referenceLengthMeters: isReliable ? refLen : undefined,
        summary:
          typeof result.summary === 'string' && result.summary.trim()
            ? result.summary.trim()
            : isReliable
            ? `Scale verified automatically (${finalRatio}).`
            : 'Please confirm the drawing scale below before starting your takeoff.'
      });
    } catch (err) {
      const friendly = extractFriendlyGeminiError(err);
      return res.status(friendly.status).json({ error: friendly.message });
    }
  });

  /**
   * POST /api/drawing/analyze-takeoff
   * Analyses an uploaded construction drawing image at its confirmed scale and returns
   * genuine visible building elements (rooms/areas, walls, counted fixtures) in drawing pixel coordinates.
   */
  app.post('/api/drawing/analyze-takeoff', async (req, res) => {
    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'Automatic drawing analysis is currently unavailable. You can measure walls, rooms, and items directly on the drawing.'
      });
    }

    const { imageDataUrl, width, height, pixelsPerMeter, scaleRatio, fileName } = req.body || {};
    const parsedImage = parseDataUrl(imageDataUrl);
    if (
      !parsedImage ||
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      !Number.isFinite(pixelsPerMeter) ||
      pixelsPerMeter <= 0
    ) {
      return res.status(400).json({
        error: 'A valid drawing image and confirmed scale are required for takeoff analysis.'
      });
    }

    const prompt = [
      'You are an experienced Quantity Surveyor performing a preliminary digital takeoff on a construction drawing.',
      `Drawing: ${typeof fileName === 'string' ? fileName : 'Uploaded Plan'}`,
      `Confirmed scale: ${typeof scaleRatio === 'string' ? scaleRatio : 'Calibrated'} (${pixelsPerMeter} pixels per meter on this ${Math.round(width)} x ${Math.round(height)} image).`,
      '',
      'Carefully inspect the drawing and identify clearly visible measurable building elements:',
      '- Rooms or enclosed floor areas (kind="area", recipeType="floor"): trace the room boundary corners in clockwise order using 4 to 8 vertices in normalized 0..1000 image coordinates.',
      '- Major walls (kind="wall", recipeType="wall"): trace major exterior or internal wall centerlines using 2 to 8 connected points in normalized 0..1000 coordinates. Include reasonable wallHeight (default 2.8m) and wallThickness (default 0.20m).',
      '- Countable fixtures/openings (kind="count", recipeType="count"): group clearly visible doors, windows, or structural columns, providing a normalized 0..1000 center point for each visible item.',
      '',
      'CRITICAL RULES:',
      '- Only include elements you can genuinely see on this drawing. Never invent or guess rooms, walls, or fixtures that are not visibly drawn.',
      '- Focus on the clearest, most important building elements (typically 4 to 14 elements so the takeoff table is clean and easy to review).',
      '- Use clear, everyday names (e.g. "Living Room", "Kitchen", "Exterior Walls", "Internal Doors", "Windows").',
      '- If the image is unreadable, blank, or not a construction plan, return an empty elements array and explain why in summary.'
    ].join('\n');

    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: {
          parts: [
            { inlineData: { mimeType: parsedImage.mimeType, data: parsedImage.data } },
            { text: prompt }
          ]
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: '1-2 plain English sentences summarizing what was identified on the drawing.'
              },
              elements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    kind: { type: Type.STRING, description: 'area, wall, or count' },
                    category: {
                      type: Type.STRING,
                      description: 'Short area/location label like Ground Floor, Exterior, or General'
                    },
                    itemType: {
                      type: Type.STRING,
                      description: 'For count items, e.g. Door (900mm), Window, Column'
                    },
                    wallHeight: { type: Type.NUMBER },
                    wallThickness: { type: Type.NUMBER },
                    slabThickness: { type: Type.NUMBER },
                    points: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          x: { type: Type.NUMBER, description: '0..1000 horizontal coord' },
                          y: { type: Type.NUMBER, description: '0..1000 vertical coord' }
                        },
                        required: ['x', 'y']
                      }
                    }
                  },
                  required: ['name', 'kind', 'points']
                }
              }
            },
            required: ['summary', 'elements']
          }
        }
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      const rawElements = Array.isArray(parsed.elements) ? parsed.elements : [];

      const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

      const normalizedElements = rawElements
        .map((el: any) => {
          const kind = String(el?.kind || '').toLowerCase();
          const pts = Array.isArray(el?.points)
            ? el.points
                .filter(
                  (pt: any) =>
                    typeof pt?.x === 'number' &&
                    typeof pt?.y === 'number' &&
                    Number.isFinite(pt.x) &&
                    Number.isFinite(pt.y)
                )
                .map((pt: any) => ({
                  x: Math.round((clamp(pt.x, 0, 1000) / 1000) * width * 10) / 10,
                  y: Math.round((clamp(pt.y, 0, 1000) / 1000) * height * 10) / 10
                }))
            : [];

          if (kind === 'area' && pts.length < 3) return null;
          if (kind === 'wall' && pts.length < 2) return null;
          if (kind === 'count' && pts.length < 1) return null;
          if (kind !== 'area' && kind !== 'wall' && kind !== 'count') return null;

          return {
            name: String(el.name || 'Measured Element').trim(),
            kind,
            category: typeof el.category === 'string' && el.category.trim() ? el.category.trim() : 'General Building',
            itemType: typeof el.itemType === 'string' ? el.itemType.trim() : undefined,
            wallHeight:
              typeof el.wallHeight === 'number' && el.wallHeight > 0.5 && el.wallHeight < 20
                ? el.wallHeight
                : 2.8,
            wallThickness:
              typeof el.wallThickness === 'number' && el.wallThickness > 0.05 && el.wallThickness < 2
                ? el.wallThickness
                : 0.2,
            slabThickness:
              typeof el.slabThickness === 'number' && el.slabThickness > 0.05 && el.slabThickness < 2
                ? el.slabThickness
                : 0.15,
            points: pts
          };
        })
        .filter(Boolean);

      return res.json({
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : normalizedElements.length > 0
            ? `Identified ${normalizedElements.length} measurable building elements on the drawing.`
            : 'No measurable building elements could be reliably identified on this drawing. You can measure items directly on the plan.',
        elements: normalizedElements
      });
    } catch (err) {
      const friendly = extractFriendlyGeminiError(err);
      return res.status(friendly.status).json({ error: friendly.message });
    }
  });

  // Dev vs Production static handling
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`QS-Takeoff Pro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
