/**
 * Client-side image generation via Gemini API.
 * Uses EXPO_PUBLIC_GEMINI_API_KEY directly (same pattern as gemini.ts).
 * No server round-trip needed.
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string | null {
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? null;
}

// ── Detailed door-type descriptions for the AI prompt ───────────────────────
const DOOR_LABELS: Record<string, string> = {
  sectional: "sectional overhead garage door with 4 horizontal steel panels that fold upward on ceiling tracks",
  panorama:  "panoramic full-glass sectional garage door with 3 large aluminum-framed glass sections",
  roll:      "roll-up garage door made of horizontal aluminum/steel slats that coil up into a drum at the top",
  sliding:   "sliding gate made of two vertical solid panels that slide horizontally on a floor rail",
};

// ── Color descriptions (English for the AI) ─────────────────────────────────
const COLOR_LABELS: Record<string, string> = {
  أبيض:  "pure white (RAL 9016)",
  بيج:   "warm sandy beige (RAL 1001)",
  رمادي: "medium grey (RAL 7040)",
  أسود:  "matte/satin black (RAL 9005)",
  خشبي:  "natural wood-grain brown",
  ذهبي:  "metallic champagne / brushed gold",
  فضي:   "brushed silver / anodized aluminium",
  أزرق:  "dark navy blue (RAL 5011)",
};

function buildPrompt(opts: {
  doorKey:     string;
  color:       string;
  windowStyle: string;
  width:       number;
  height:      number;
  hasDoorRef:  boolean;
}): string {
  const { doorKey, color, windowStyle, width, height, hasDoorRef } = opts;

  const doorLabel  = DOOR_LABELS[doorKey]  ?? `${doorKey} garage door`;
  const colorLabel = COLOR_LABELS[color]   ?? color;
  const noWindows  = ["صلب بدون نوافذ","بدون نوافذ","solid"].includes(windowStyle);

  return `You are a professional architectural visualization AI.

WHAT YOU HAVE:
  • IMAGE 1 — A composite photo of a house with the new garage door already placed in the opening.
${hasDoorRef ? "  • IMAGE 2 — The product catalog photo of the exact garage door model." : ""}

YOUR ONLY TASK: Make the garage door in IMAGE 1 look like a real, physically installed door.
DO NOT change the door's type, position, design, or color. Only enhance photorealism.

DOOR SPECIFICATIONS (already placed correctly in Image 1):
  • Type:  ${doorLabel}
  • Color: ${colorLabel}
  • Windows: ${noWindows ? "None — solid panel surface" : windowStyle}
  • Size: ${width}m wide × ${height}m tall

ENHANCEMENT STEPS:

1. MATERIAL REALISM
   - Surface must look like real powder-coated or painted steel${doorKey === "panorama" ? " / anodized aluminium and glass" : ""}.
   - Apply micro-texture, subtle grain, and real panel depth.
   - NOT flat cartoon shading — must look photographed.

2. SCENE-MATCHED LIGHTING
   - Read the light direction and color temperature from the house photo.
   - Apply the same lighting to the door: bright side faces the light source, shadowed side away.
   - Add specular highlights on panel ridges, frame edges, and hardware.

3. SHADOWS & OCCLUSION
   - Dark shadow at top where door meets the header (lintel).
   - Ambient occlusion darkening at left/right jambs.
   - Soft contact shadow from door base onto the driveway.
   - Inter-panel groove shadows (darker lines between panels/slats).

4. REFLECTIONS (if applicable)
   - Glossy/metallic finish: faint sky reflection on door surface.
   - Glass panels (panorama/sliding with glass): partial transparency + sky/driveway reflection.

5. EDGE BLENDING
   - Door boundary blends seamlessly into the existing door frame — no cut lines, no halos.
   - Match surrounding photo sharpness and grain at the edges.

6. PRESERVE EVERYTHING ELSE — CRITICAL
   - Every pixel outside the garage door area: 100% unchanged.
   - Walls, roof, windows, driveway, landscaping, sky — completely untouched.
   - Do NOT brighten, recolor, or alter the rest of the image in any way.

DO NOT:
  ✗ Replace the door with a different type or brand
  ✗ Change the door's color or finish
  ✗ Move, resize, or reposition the door
  ✗ Regenerate the house background
  ✗ Add elements that are not in the original image

OUTPUT: The complete house photo (same framing) with only the door area enhanced for photorealism.
The result must be indistinguishable from a real photograph taken after installation.`;
}

export interface VisualizationParams {
  compositeBase64:    string;
  compositeMimeType?: string;
  doorKey:            string;
  color:              string;
  windowStyle:        string;
  width:              number;
  height:             number;
  doorRefBase64?:     string;   // optional — pre-loaded catalog image
}

export interface VisualizationResult {
  base64:      string | null;
  mimeType:    string;
  isMock:      boolean;
  mockReason?: string;
}

export async function generateDoorVisualization(
  params: VisualizationParams
): Promise<VisualizationResult> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      base64:     null,
      mimeType:   "image/jpeg",
      isMock:     true,
      mockReason: "EXPO_PUBLIC_GEMINI_API_KEY غير مضبوط",
    };
  }

  const hasDoorRef = !!(params.doorRefBase64 && params.doorRefBase64.length > 100);

  const prompt = buildPrompt({
    doorKey:     params.doorKey,
    color:       params.color,
    windowStyle: params.windowStyle,
    width:       params.width,
    height:      params.height,
    hasDoorRef,
  });

  // Parts: composite → (optional door reference) → prompt
  const parts: object[] = [
    { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
  ];
  if (hasDoorRef) {
    parts.push({ inlineData: { mimeType: "image/png", data: params.doorRefBase64! } });
  }
  parts.push({ text: prompt });

  // ── Attempt 1: Gemini 2.0 Flash Preview Image Generation ──────────────────
  try {
    const r = await fetch(
      `${GEMINI_BASE}/models/gemini-2.0-flash-preview-image-generation:generateContent?key=${apiKey}`,
      {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseModalities: ["IMAGE", "TEXT"] },
        }),
      }
    );

    if (r.ok) {
      const data = (await r.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
        }>;
      };
      const imgPart = (data?.candidates?.[0]?.content?.parts ?? []).find(
        (p) => (p as { inlineData?: { data?: string } }).inlineData?.data
      ) as { inlineData?: { data?: string; mimeType?: string } } | undefined;

      if (imgPart?.inlineData?.data) {
        return {
          base64:   imgPart.inlineData.data,
          mimeType: imgPart.inlineData.mimeType ?? "image/jpeg",
          isMock:   false,
        };
      }
    }
  } catch {
    // fall through to attempt 2
  }

  // ── Attempt 2: Gemini 2.5 Flash ────────────────────────────────────────────
  try {
    const r = await fetch(
      `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseModalities: ["IMAGE", "TEXT"], temperature: 0.75 },
        }),
      }
    );

    if (r.ok) {
      const data = (await r.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
        }>;
      };
      const imgPart = (data?.candidates?.[0]?.content?.parts ?? []).find(
        (p) => (p as { inlineData?: { data?: string } }).inlineData?.data
      ) as { inlineData?: { data?: string; mimeType?: string } } | undefined;

      if (imgPart?.inlineData?.data) {
        return {
          base64:   imgPart.inlineData.data,
          mimeType: imgPart.inlineData.mimeType ?? "image/jpeg",
          isMock:   false,
        };
      }
    }
  } catch {
    // fall through
  }

  return {
    base64:     null,
    mimeType:   "image/jpeg",
    isMock:     true,
    mockReason: "لم يتمكن Gemini من توليد الصورة حالياً",
  };
}
