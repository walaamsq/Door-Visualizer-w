/**
 * Photorealistic garage door installation preview — Albarak Doors
 *
 * Core strategy: COMPOSITE-GUIDED PHOTO ENHANCEMENT
 *
 * We send TWO images to Gemini:
 *   Image 1 — the real house photograph (background / lighting reference)
 *   Image 2 — our local canvas composite showing the door at the correct
 *              position, size, color, and type (structure reference)
 *
 * We ask Gemini to:
 *   a) Keep every pixel outside the garage opening identical to Image 1
 *   b) Replace the garage opening with a photorealistic door that matches
 *      the structure from Image 2 but with real material textures,
 *      accurate lighting from Image 1, and seamless edge integration
 *
 * This works better than pure inpainting because Gemini can see exactly
 * where the door should be and what type/color to render.
 *
 * Model cascade:
 *   1. gemini-2.0-flash-preview-image-generation  @ temp 0.35 — composite-guided
 *   2. gemini-2.0-flash-preview-image-generation  @ temp 0.55 — composite-guided retry
 *   3. gemini-2.0-flash-preview-image-generation  @ temp 0.4  — original-only fallback
 *   4. gemini-2.5-flash                           @ temp 0.45 — final fallback
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string | null {
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Door structural descriptions
// ─────────────────────────────────────────────────────────────────────────────

const DOOR_SPEC: Record<string, { structure: string; material: string; gloss: string }> = {
  sectional: {
    structure:
      "SECTIONAL OVERHEAD GARAGE DOOR — 4 or 5 horizontal steel panels stacked vertically; " +
      "visible horizontal panel seams; panels rise on side-wall tracks parallel to the ceiling; " +
      "rubber weatherseal at the very bottom edge; aluminium frame jamb on all 4 sides",
    material: "powder-coated steel with a subtle embossed horizontal rib texture on each panel",
    gloss: "satin",
  },
  panorama: {
    structure:
      "PANORAMIC ALUMINIUM + FULL-GLASS SECTIONAL DOOR — 3 to 4 sections each framed by slim " +
      "aluminium horizontal rails (≤50 mm); each section filled entirely with clear or lightly " +
      "tinted tempered glass from top to bottom; overall door face is predominantly glass; " +
      "door opens overhead on ceiling tracks",
    material: "anodized aluminium frame with 10 mm tempered glass infill panels",
    gloss: "semi-gloss aluminium rails; glass panels reflect sky and surroundings",
  },
  roll: {
    structure:
      "ROLL-UP DOOR — many narrow interlocking horizontal aluminium or steel slats (~7 cm each); " +
      "slats coil into a cylindrical drum housing at the top of the opening; " +
      "NO side tracks on the walls; compact drum box visible at top; rubber seal at bottom slat; " +
      "all slats are solid with no glass windows",
    material: "roll-formed galvanised steel or extruded aluminium slats",
    gloss: "satin to matte",
  },
  sliding: {
    structure:
      "SLIDING GATE — two solid rectangular panels that slide horizontally from the centre; " +
      "each panel covers half the opening width and slides on a floor rail and overhead guide; " +
      "panels meet flush in the centre when closed; no overhead clearance needed; solid panels",
    material: "welded steel or aluminium framework with solid sheet metal infill",
    gloss: "satin",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Colour descriptions
// ─────────────────────────────────────────────────────────────────────────────

const COLOR_SPEC: Record<string, { english: string; ral: string; note: string }> = {
  أبيض:  { english: "Pure White",        ral: "RAL 9016", note: "bright crisp white — NOT cream, NOT off-white, NOT grey" },
  بيج:   { english: "Sandy Beige",       ral: "RAL 1001", note: "warm sandy desert beige — like warm dune sand" },
  رمادي: { english: "Window Grey",       ral: "RAL 7040", note: "medium cool grey — NOT charcoal, NOT silver, NOT dark" },
  أسود:  { english: "Jet Black",         ral: "RAL 9005", note: "⚠ DEEP JET BLACK — zero reflected light, fully unmistakably black — NEVER dark grey or charcoal" },
  خشبي:  { english: "Natural Woodgrain", ral: "custom",   note: "realistic oak/walnut woodgrain texture; warm brown with clearly visible grain lines" },
  ذهبي:  { english: "Champagne Gold",    ral: "RAL 1036", note: "warm metallic champagne gold; subtle shimmery sheen like brushed anodised aluminium" },
  فضي:   { english: "Brushed Silver",    ral: "custom",   note: "brushed aluminium silver; cool metallic like polished anodised aluminium" },
  أزرق:  { english: "Dark Navy Blue",    ral: "RAL 5011", note: "deep dark navy blue; almost black-blue; rich dark tone" },
};

// ─────────────────────────────────────────────────────────────────────────────
// Window / glass specification
// ─────────────────────────────────────────────────────────────────────────────

function getWindowSpec(doorKey: string, windowStyle: string): string {
  if (doorKey === "panorama") {
    return (
      "FULL GLASS (mandatory for panorama type): every section filled with floor-to-ceiling " +
      "clear or lightly tinted tempered glass — the defining structural feature of this door type"
    );
  }
  if (doorKey === "roll" || doorKey === "sliding") {
    return "SOLID ONLY: no glass windows or cutouts of any kind — entirely solid metal";
  }
  const map: Record<string, string> = {
    "مسطر": (
      "ONE ROW OF WINDOWS in the top panel only: 4–5 narrow horizontal rectangular windows " +
      "(~10 cm tall × 40 cm wide), evenly spaced across the full width; " +
      "every other panel is completely solid steel with ZERO glass"
    ),
    "زجاج بانوراما": (
      "LARGE GLASS PANELS: top 2 panels are predominantly glass with aluminium dividers; " +
      "bottom panels remain solid steel"
    ),
    "صلب بدون نوافذ": (
      "NO WINDOWS WHATSOEVER — every single panel is 100% solid steel; " +
      "ZERO glass, ZERO cutouts, ZERO transparency anywhere on the door surface"
    ),
  };
  return map[windowStyle] ?? "solid steel panels — no glass windows";
}

// ─────────────────────────────────────────────────────────────────────────────
// Opening-region description
// ─────────────────────────────────────────────────────────────────────────────

function regionDescription(
  box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined
): string {
  if (!box) {
    return (
      "The garage opening is the main rectangular cavity in the facade — " +
      "typically centred or slightly off-centre; fills the lower portion of the building face."
    );
  }
  const x1 = Math.round(box.xPct * 100);
  const y1 = Math.round(box.yPct * 100);
  const x2 = Math.round((box.xPct + box.wPct) * 100);
  const y2 = Math.round((box.yPct + box.hPct) * 100);
  return (
    `Exact garage opening region (as % of image dimensions, precision-measured by computer vision):\n` +
    `  Left:   ${x1}% from left\n` +
    `  Right:  ${x2}% from left\n` +
    `  Top:    ${y1}% from top\n` +
    `  Bottom: ${y2}% from top\n` +
    `Edit ONLY the pixels inside this rectangle. Touch NOTHING outside it.`
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Prompt A — composite-guided (two images): primary strategy
// Image 1 = original house photo (lighting/background reference)
// Image 2 = canvas composite (door position/type/color reference)
// ─────────────────────────────────────────────────────────────────────────────

function buildCompositeGuidedPrompt(opts: {
  doorKey:     string;
  color:       string;
  windowStyle: string;
  width:       number;
  height:      number;
  box:         { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined;
}): string {
  const { doorKey, color, windowStyle, width, height, box } = opts;
  const door    = DOOR_SPEC[doorKey]  ?? DOOR_SPEC.sectional;
  const col     = COLOR_SPEC[color]   ?? { english: color, ral: "", note: color };
  const winSpec = getWindowSpec(doorKey, windowStyle);
  const region  = regionDescription(box);

  return `You are a photo retoucher creating a realistic "after installation" preview for a garage door company.

You have been given TWO images:
• IMAGE 1 — the REAL house photograph. This is the base. Every pixel outside the garage opening must be preserved exactly from this image.
• IMAGE 2 — a digital composite showing the garage door placed at the correct location, size, and color. Use this ONLY as a reference for the door's position, dimensions, and color. The composite door rendering is rough — your job is to replace it with a photorealistic version.

══════════════════════════════════════════════════════════════
YOUR TASK
══════════════════════════════════════════════════════════════
Produce a single output image:
1. Take IMAGE 1 as the base (real house photo — preserve all pixels outside the garage opening)
2. In the garage opening region (defined below), render a photorealistic version of the garage door shown in IMAGE 2
3. The result must look like a professional installation photograph — indistinguishable from a real photo taken after the door was physically installed

${region}

══════════════════════════════════════════════════════════════
DOOR TO RENDER (match exactly)
══════════════════════════════════════════════════════════════

TYPE: ${door.structure}

COLOR: ${col.english} (${col.ral})
${col.note}

GLASS/WINDOWS: ${winSpec}

SURFACE: ${door.gloss} ${door.material}
REAL SIZE: ${width}m wide × ${height}m tall

══════════════════════════════════════════════════════════════
PHOTOREALISM REQUIREMENTS
══════════════════════════════════════════════════════════════

LIGHTING (derive from IMAGE 1 — do not invent):
• Read the sun direction from shadows visible in the house photo
• Apply identical lighting direction and color temperature to the door surface
• Lintel (wall header above opening) casts shadow on the top portion of the door
• Cast shadow below the door bottom rail onto the floor/driveway — consistent with existing ground shadows
• Side jambs cast shadow on the door face edges, consistent with the wall depth

MATERIAL:
• Painted steel/aluminum: powder-coat surface with subtle directional grain — NOT a flat fill
• Panels show micro-depth: grooves between panels cast narrow shadows
• For glass/panoramic: glass reflects the sky color and surroundings from IMAGE 1 — NOT a blue gradient
• Weatherseal rubber strip at the very bottom edge

EDGE INTEGRATION (most important for realism):
• The door frame meets the wall with NO visible seam, halo, glow, or hard edge
• Match the exact wall texture/color at the junction from IMAGE 1
• The door looks physically bolted into the wall — not floating, not pasted on

DO NOT:
• Change any pixel outside the garage opening region
• Change the crop, brightness, white balance, or aspect ratio of the image
• Add bloom, glow, over-sharpening, HDR effects, or AI-art stylization
• Make the door look like a 3D render, CAD drawing, or illustration
• Invent lighting that doesn't match IMAGE 1

══════════════════════════════════════════════════════════════
OUTPUT
══════════════════════════════════════════════════════════════
The complete house photograph — same framing and dimensions as IMAGE 1 — with the ${col.english} ${door.structure.split("—")[0].trim()} installed in the garage opening. Photorealistic. Looks like a real on-site photo.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Prompt B — original-only fallback (inpainting framing)
// ─────────────────────────────────────────────────────────────────────────────

function buildInpaintingPrompt(opts: {
  doorKey:     string;
  color:       string;
  windowStyle: string;
  width:       number;
  height:      number;
  box:         { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined;
}): string {
  const { doorKey, color, windowStyle, width, height, box } = opts;
  const door     = DOOR_SPEC[doorKey]  ?? DOOR_SPEC.sectional;
  const col      = COLOR_SPEC[color]   ?? { english: color, ral: "", note: color };
  const winSpec  = getWindowSpec(doorKey, windowStyle);
  const region   = regionDescription(box);

  return `You are performing SURGICAL PHOTO EDITING on a real architectural photograph.

The attached image is a real photograph of a customer's house in Saudi Arabia with an empty garage opening.

Your task: edit this photograph to show what the house would look like AFTER a new automatic garage door is professionally installed. The result must be indistinguishable from a real installation photo.

${region}

DOOR TO INSTALL:
TYPE: ${door.structure}
COLOR: ${col.english} (${col.ral}) — ${col.note}
GLASS: ${winSpec}
FINISH: ${door.gloss} ${door.material}
SIZE: ${width}m × ${height}m

RULES:
• Touch ONLY the pixels inside the garage opening region — nothing outside changes
• Door lighting must match the scene (same sun direction, same color temperature)
• Door edges integrate seamlessly with the wall — no seam, halo, or hard edge
• Panel grooves and material texture must be photorealistic — not flat fills
• For glass panels: reflect the actual sky color visible in the photo
• Ground shadow below door matches existing ground shadows in the photo
• No 3D render look, no CGI, no AI-art glow — pure photo realism

OUTPUT: Complete photograph with the ${col.english} garage door installed. Looks like a real photo taken after installation.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface VisualizationParams {
  originalImageBase64?: string;
  originalMimeType?:    string;
  compositeBase64:      string;   // kept for interface compat — not sent to API now
  compositeMimeType?:   string;
  doorRefBase64?:       string;
  doorKey:              string;
  color:                string;
  windowStyle:          string;
  width:                number;
  height:               number;
  openingBox?:          { xPct: number; yPct: number; wPct: number; hPct: number } | null;
}

export interface VisualizationResult {
  base64:      string | null;
  mimeType:    string;
  isMock:      boolean;
  mockReason?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Low-level Gemini call
// ─────────────────────────────────────────────────────────────────────────────

async function callGemini(
  model:       string,
  parts:       object[],
  apiKey:      string,
  temperature: number,
): Promise<string | null> {
  try {
    const r = await fetch(
      `${GEMINI_BASE}/models/${model}:generateContent?key=${apiKey}`,
      {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            responseModalities: ["IMAGE", "TEXT"],
            temperature,
          },
        }),
      }
    );
    if (!r.ok) return null;
    const data = await r.json() as {
      candidates?: Array<{
        content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
      }>;
    };
    const imgPart = (data?.candidates?.[0]?.content?.parts ?? []).find(
      (p) => (p as { inlineData?: { data?: string } }).inlineData?.data
    ) as { inlineData?: { data?: string; mimeType?: string } } | undefined;
    return imgPart?.inlineData?.data ?? null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main export
// ─────────────────────────────────────────────────────────────────────────────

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

  const hasOriginal =
    typeof params.originalImageBase64 === "string" &&
    params.originalImageBase64.length > 200;

  const compositeGuidePrompt = buildCompositeGuidedPrompt({
    doorKey:     params.doorKey,
    color:       params.color,
    windowStyle: params.windowStyle,
    width:       params.width,
    height:      params.height,
    box:         params.openingBox,
  });
  const inpaintPrompt = buildInpaintingPrompt({
    doorKey:     params.doorKey,
    color:       params.color,
    windowStyle: params.windowStyle,
    width:       params.width,
    height:      params.height,
    box:         params.openingBox,
  });

  // Strategy A — composite-guided (primary): send original + composite so the
  // model can see exactly where the door goes and what it looks like, then
  // render it photorealistically into the real house photo background.
  const makePartsCompositeGuided = (): object[] => {
    if (hasOriginal) {
      return [
        { inlineData: { mimeType: params.originalMimeType ?? "image/jpeg",  data: params.originalImageBase64! } },
        { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
        { text: compositeGuidePrompt },
      ];
    }
    // No original — send just the composite and ask to enhance realism
    return [
      { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
      { text: compositeGuidePrompt },
    ];
  };

  // Strategy B — original only, inpainting framing
  const makePartsOriginalOnly = (): object[] => {
    if (hasOriginal) {
      return [
        { inlineData: { mimeType: params.originalMimeType ?? "image/jpeg", data: params.originalImageBase64! } },
        { text: inpaintPrompt },
      ];
    }
    return [
      { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
      { text: inpaintPrompt },
    ];
  };

  const GEN_MODEL = "gemini-2.0-flash-preview-image-generation";
  const FALLBACK  = "gemini-2.5-flash";

  // Attempt 1: composite-guided, low temperature → most faithful integration
  const r1 = await callGemini(GEN_MODEL, makePartsCompositeGuided(), apiKey, 0.35);
  if (r1) return { base64: r1, mimeType: "image/jpeg", isMock: false };

  // Attempt 2: composite-guided retry, slightly higher temperature
  const r2 = await callGemini(GEN_MODEL, makePartsCompositeGuided(), apiKey, 0.55);
  if (r2) return { base64: r2, mimeType: "image/jpeg", isMock: false };

  // Attempt 3: original only, inpainting framing
  const r3 = await callGemini(GEN_MODEL, makePartsOriginalOnly(), apiKey, 0.4);
  if (r3) return { base64: r3, mimeType: "image/jpeg", isMock: false };

  // Attempt 4: fallback model, composite-guided
  const r4 = await callGemini(FALLBACK, makePartsCompositeGuided(), apiKey, 0.45);
  if (r4) return { base64: r4, mimeType: "image/jpeg", isMock: false };

  return {
    base64:     null,
    mimeType:   "image/jpeg",
    isMock:     true,
    mockReason: "لم يتمكن الذكاء الاصطناعي من توليد الصورة حالياً — يمكنك المتابعة للتالي",
  };
}
