/**
 * Photorealistic garage door installation preview — Albarak Doors
 *
 * Core strategy: PHOTO EDITING (inpainting), not image generation.
 *
 * We send ONLY the original house photograph.
 * We tell the model to surgically edit ONLY the garage opening region.
 * Everything outside the opening must remain pixel-perfect identical.
 *
 * This produces results that look like real "before/after installation" photos,
 * not renders or Photoshop overlays.
 *
 * Model cascade:
 *   1. gemini-2.0-flash-preview-image-generation  @ temp 0.4 — faithful editing
 *   2. gemini-2.0-flash-preview-image-generation  @ temp 0.7 — wider search
 *   3. gemini-2.5-flash                           @ temp 0.5 — fallback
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
// Master prompt — photo-editing / inpainting framing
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

This is NOT image generation. This is NOT creative art. This is precision inpainting.

══════════════════════════════════════════════════════════════
TASK
══════════════════════════════════════════════════════════════
The attached image is a real photograph of a customer's house in Saudi Arabia.
The house has an empty garage opening (no door installed yet).

Your task: edit this photograph to show what the house would look like AFTER a new automatic garage door is professionally installed.

The edit must be indistinguishable from a real photograph taken after the door was physically installed.
Customers use this preview to make a purchase decision — photographic realism is mandatory.

══════════════════════════════════════════════════════════════
WHAT TO EDIT — THE GARAGE OPENING REGION ONLY
══════════════════════════════════════════════════════════════
${region}

Replace the interior of this region with the specified garage door.
Do NOT touch any pixels outside this region — walls, ground, sky, windows, plants stay IDENTICAL to the original photo.

══════════════════════════════════════════════════════════════
DOOR SPECIFICATION (match exactly — no substitutions)
══════════════════════════════════════════════════════════════

TYPE:
${door.structure}

COLOR: ${col.english} (${col.ral})
${col.note}

WINDOWS/GLASS:
${winSpec}

MATERIAL/FINISH: ${door.gloss} ${door.material}

REAL-WORLD SIZE: ${width}m wide × ${height}m tall

══════════════════════════════════════════════════════════════
PHOTOREALISM RULES (all mandatory)
══════════════════════════════════════════════════════════════

PERSPECTIVE & FIT
• The door must fill the opening completely — no gaps at top, bottom, or sides
• The door surface must follow the same perspective/vanishing-point as the surrounding wall
• If the wall appears at a slight angle, the door panels recede at the same angle
• Bottom rail sits flush on the floor/driveway — no floating effect
• The door frame/jamb integrates seamlessly with the existing wall reveal

LIGHTING & SHADOWS (extract from the photo — do not invent)
• Identify the sun/light direction from shadows and highlights already visible in the photo
• Apply the same lighting to the door surface (same direction, same colour temperature)
• Cast a shadow below the bottom rail consistent with existing ground shadows in the photo
• Cast a lintel shadow at the top where wall overhangs the opening (if present in photo)
• Side jamb shadows match the depth of the wall reveal visible in the photo
• For metallic/white doors: add a subtle specular highlight where the light source would hit
• For glass panels: partial sky reflection + slight dark interior visible through glass

TEXTURE & DETAIL
• Panel grooves, ridges, and seams have micro-depth and micro-shadow — not flat
• Hardware (springs, tracks if visible, weather seal) rendered realistically
• Powder-coat or anodised surface shows real material texture, not a flat fill
• Any woodgrain shows realistic wood grain lines, not a pattern tile

EDGE BLENDING
• The boundary between door frame and wall must have ZERO visible seam, halo, or hard edge
• Natural transition: door frame paint meets wall paint exactly as in real construction
• If the existing wall has texture (stucco, paint, cladding), the frame edge integrates cleanly
• No soft blur or feathering at the edge — sharp and real like a physical installation

WHAT NOT TO DO
• Do NOT re-render, recolour, or stylize any part of the image outside the garage opening
• Do NOT add any AI-art glow, bloom, HDR effect, or over-sharpening
• Do NOT change the image crop, aspect ratio, brightness, white balance, or vignette
• Do NOT make the door look like a 3D render, CAD image, or illustration
• Do NOT add a reflection gradient on the door that doesn't match the scene lighting
• Do NOT allow the door to float — it must be firmly grounded

══════════════════════════════════════════════════════════════
VERIFICATION BEFORE OUTPUT
══════════════════════════════════════════════════════════════
✓ Door type matches: ${door.structure.split("—")[0].trim()}
✓ Colour: ${col.english} — ${col.note}
✓ Glass/windows: ${winSpec.split(":")[0]}
✓ Every pixel OUTSIDE the garage opening is identical to the input photo
✓ The result looks like a real on-site photograph, not a render
✓ No floating door, no mismatched perspective, no CGI appearance

OUTPUT: The complete photograph — same dimensions, same framing as the input — with the garage door installed. Photorealistic. Like a real photo taken after installation.`;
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

  const prompt = buildInpaintingPrompt({
    doorKey:     params.doorKey,
    color:       params.color,
    windowStyle: params.windowStyle,
    width:       params.width,
    height:      params.height,
    box:         params.openingBox,
  });

  // ── Send ONLY the original house photo as the image reference.
  // Sending the compositor composite (colored overlay) trains the model to think
  // it's working with a render/mockup, which causes a synthetic-looking output.
  // The original photo alone + precise coordinates + inpainting prompt produces
  // the most photorealistic results with Gemini's editing capability.
  const hasOriginal =
    typeof params.originalImageBase64 === "string" &&
    params.originalImageBase64.length > 200;

  // Build parts: always put the image first, then the instruction
  const makePartsOriginalOnly = (): object[] => {
    if (hasOriginal) {
      return [
        { inlineData: { mimeType: params.originalMimeType ?? "image/jpeg", data: params.originalImageBase64! } },
        { text: prompt },
      ];
    }
    // Fallback: no original → send composite as the base image with a degraded prompt
    return [
      { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
      { text: prompt },
    ];
  };

  // Build parts with both images as a secondary strategy if original-only fails
  const makePartsBothImages = (): object[] => {
    if (hasOriginal) {
      return [
        { inlineData: { mimeType: params.originalMimeType ?? "image/jpeg", data: params.originalImageBase64! } },
        { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
        { text: prompt + "\n\nNote: Image 1 = original house photo (this is the base — preserve everything outside the opening). Image 2 = placement reference showing the door region boundary." },
      ];
    }
    return makePartsOriginalOnly();
  };

  const GEN_MODEL = "gemini-2.0-flash-preview-image-generation";
  const FALLBACK  = "gemini-2.5-flash";

  // Attempt 1: original photo only, low temperature → most faithful edit
  const r1 = await callGemini(GEN_MODEL, makePartsOriginalOnly(), apiKey, 0.4);
  if (r1) return { base64: r1, mimeType: "image/jpeg", isMock: false };

  // Attempt 2: original photo only, slightly higher temperature
  const r2 = await callGemini(GEN_MODEL, makePartsOriginalOnly(), apiKey, 0.7);
  if (r2) return { base64: r2, mimeType: "image/jpeg", isMock: false };

  // Attempt 3: both images, medium temperature
  const r3 = await callGemini(GEN_MODEL, makePartsBothImages(), apiKey, 0.6);
  if (r3) return { base64: r3, mimeType: "image/jpeg", isMock: false };

  // Attempt 4: fallback model with original only
  const r4 = await callGemini(FALLBACK, makePartsOriginalOnly(), apiKey, 0.5);
  if (r4) return { base64: r4, mimeType: "image/jpeg", isMock: false };

  return {
    base64:     null,
    mimeType:   "image/jpeg",
    isMock:     true,
    mockReason: "لم يتمكن الذكاء الاصطناعي من توليد الصورة حالياً — يمكنك المتابعة للتالي",
  };
}
