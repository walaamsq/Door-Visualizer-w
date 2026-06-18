/**
 * Photorealistic garage door installation preview — Albarak Doors
 *
 * Strategy: "Triple-reference generation"
 *   Image 1 — Original house photo  → scene base (PRESERVE EXACTLY)
 *   Image 2 — Placement composite   → shows exact door position and size
 *   Prompt   — Door product specification + precise placement coordinates
 *
 * The door type and window/glass style are the PRIMARY constraints.
 * Everything else (lighting, shadows, blending) is secondary.
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string | null {
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? null;
}

// ── Per-door-type structural descriptions ─────────────────────────────────────
const DOOR_SPEC: Record<string, { structure: string; material: string; gloss: string }> = {
  sectional: {
    structure: "SECTIONAL OVERHEAD GARAGE DOOR — exactly 4 or 5 horizontal rectangular steel panels stacked vertically; visible horizontal grooves/ridges between each panel; panels are solid steel with no curves; door rises upward on side-wall tracks parallel to the ceiling; rubber weatherseal at the very bottom; aluminium or steel frame jamb on all 4 sides",
    material:  "powder-coated steel with a subtle embossed horizontal rib texture on each panel",
    gloss:     "satin",
  },
  panorama: {
    structure: "PANORAMIC ALUMINIUM + GLASS SECTIONAL DOOR — 3 to 4 large sections each framed by slim aluminium horizontal rails; each section is filled entirely with clear or lightly tinted tempered safety glass from top to bottom of that section; very slim aluminium profile (≤ 50 mm rails); door opens overhead on ceiling tracks; the overall door face is predominantly glass with thin aluminium separators",
    material:  "anodized aluminium frame with 10 mm tempered glass infill panels",
    gloss:     "semi-gloss aluminium rails; glass panels reflect sky and surroundings",
  },
  roll: {
    structure: "ROLL-UP DOOR — composed entirely of many narrow interlocking horizontal aluminium or steel slats (each slat ~7 cm tall); slats coil up into a cylindrical drum box mounted at the top of the opening; NO side tracks visible on the walls; compact drum housing visible at top; bottom slat has a rubber seal",
    material:  "roll-formed galvanised steel or extruded aluminium slats",
    gloss:     "satin to matte",
  },
  sliding: {
    structure: "SLIDING GATE — two solid rectangular panels that slide horizontally outward from the centre gap; each panel covers half the opening width; panels slide on a visible floor rail and an overhead guide channel; panels meet flush in the centre when fully closed; no overhead clearance needed",
    material:  "welded steel or aluminium framework with solid sheet metal infill",
    gloss:     "satin",
  },
};

// ── Colour descriptions ────────────────────────────────────────────────────────
const COLOR_SPEC: Record<string, { english: string; ral: string; appearance: string }> = {
  أبيض:  { english: "Pure White",        ral: "RAL 9016", appearance: "bright crisp white; slight warm undertone; NOT cream, NOT off-white" },
  بيج:   { english: "Sandy Beige",       ral: "RAL 1001", appearance: "warm sandy desert beige; like warm dune sand; medium warmth" },
  رمادي: { english: "Window Grey",       ral: "RAL 7040", appearance: "medium cool grey; neutral tone; NOT charcoal, NOT silver, NOT dark" },
  أسود:  { english: "Jet Black",         ral: "RAL 9005", appearance: "DEEP JET BLACK — almost zero reflected light; extremely dark; ⚠ MUST NOT be dark grey or charcoal — it must be fully, unmistakably black" },
  خشبي:  { english: "Natural Woodgrain", ral: "custom",   appearance: "realistic natural oak or walnut woodgrain; warm brown with clearly visible wood grain lines; NOT painted; NOT uniform brown" },
  ذهبي:  { english: "Champagne Gold",    ral: "RAL 1036", appearance: "warm metallic champagne gold; subtle shimmery sheen; like brushed anodised aluminium in gold tone" },
  فضي:   { english: "Brushed Silver",    ral: "custom",   appearance: "brushed aluminium silver; cool metallic; like polished anodised aluminium" },
  أزرق:  { english: "Dark Navy Blue",    ral: "RAL 5011", appearance: "deep dark navy blue; almost black-blue; rich dark tone" },
};

// ── Window/glass specification — per door type and selected window style ───────
function getWindowSpec(doorKey: string, windowStyle: string): string {
  if (doorKey === "panorama") {
    return "FULL GLASS: every section of the door is filled with floor-to-ceiling clear or lightly tinted tempered glass — this is the defining feature of a panorama door and CANNOT be changed";
  }
  if (doorKey === "roll") {
    return "SOLID SLATS ONLY: roll-up doors consist entirely of solid metal slats — there are NO glass windows or cutouts of any kind in the slats";
  }
  if (doorKey === "sliding") {
    return "SOLID PANELS: the sliding gate panels are solid metal — there are NO glass windows or cutouts";
  }

  const sectionMap: Record<string, string> = {
    "مسطر": [
      "WINDOWS: a single row of 4 to 5 narrow horizontal rectangular windows is positioned in the TOP panel ONLY;",
      "each window is approximately 10 cm tall and 40 cm wide;",
      "windows are evenly spaced across the full width of the top panel;",
      "all other panels below are completely solid with NO glass."
    ].join(" "),
    "زجاج بانوراما": [
      "WINDOWS: large glass panels fill the top half of the door;",
      "the top 2 panels are predominantly glass with aluminium dividers;",
      "the bottom panels remain solid steel."
    ].join(" "),
    "صلب بدون نوافذ": [
      "NO WINDOWS WHATSOEVER: every single panel is completely solid steel with ZERO glass cutouts;",
      "the entire door surface is solid — no transparency, no windows, no glass of any kind anywhere on the door."
    ].join(" "),
    "solid": "NO WINDOWS: fully solid door, not a single glass element on any panel.",
  };

  return sectionMap[windowStyle] ?? "solid steel panels with no glass windows";
}

// ── Bounding box → precise placement coordinates ──────────────────────────────
function boxDescription(box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined): string {
  if (!box) {
    return "The garage opening is indicated in Image 2 (the composite placement reference) — use the highlighted/coloured door region in Image 2 as the exact boundary.";
  }
  const x1 = Math.round(box.xPct * 100);
  const y1 = Math.round(box.yPct * 100);
  const x2 = Math.round((box.xPct + box.wPct) * 100);
  const y2 = Math.round((box.yPct + box.hPct) * 100);
  return [
    `Pixel region of the garage opening (as % of total image dimensions):`,
    `  Left edge:   ${x1}% from left`,
    `  Right edge:  ${x2}% from left`,
    `  Top edge:    ${y1}% from top`,
    `  Bottom edge: ${y2}% from top`,
    `The new door must fill EXACTLY this region — no gaps at any edge, no door outside this boundary.`,
  ].join("\n");
}

// ── Master prompt — door type is the PRIMARY constraint ───────────────────────
function buildPrompt(opts: {
  doorKey:     string;
  color:       string;
  windowStyle: string;
  width:       number;
  height:      number;
  box:         { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined;
}): string {
  const { doorKey, color, windowStyle, width, height, box } = opts;

  const doorSpec  = DOOR_SPEC[doorKey]  ?? DOOR_SPEC.sectional;
  const colorSpec = COLOR_SPEC[color]   ?? { english: color, ral: "", appearance: color };
  const winSpec   = getWindowSpec(doorKey, windowStyle);
  const boxLine   = boxDescription(box);

  return `You are a world-class CGI artist specialising in photorealistic architectural product visualisation for Albarak, a Saudi Arabian automatic door manufacturer.

╔══════════════════════════════════════════════════════════════╗
║          ⚠  PRIMARY CONSTRAINT — READ FIRST  ⚠              ║
╠══════════════════════════════════════════════════════════════╣
║  The customer has SELECTED a specific door product.          ║
║  You MUST render EXACTLY this door — no substitutions.       ║
║  If you cannot match it precisely, DO NOT generate anything. ║
╚══════════════════════════════════════════════════════════════╝

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
SELECTED DOOR PRODUCT — MATCH EXACTLY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

DOOR TYPE:
${doorSpec.structure}

COLOR:
${colorSpec.english} (${colorSpec.ral})
Exact appearance: ${colorSpec.appearance}
⚠ If colour is black → the door MUST appear fully, deeply black — NOT dark grey, NOT charcoal.
⚠ If colour is white → the door MUST appear clean bright white — NOT cream, NOT off-white.

WINDOWS / GLASS:
${winSpec}
⚠ This window specification is ABSOLUTE — do not add, remove, or change any glass elements.

MATERIAL / FINISH:
${doorSpec.gloss} ${doorSpec.material}

REAL DIMENSIONS:
${width}m wide × ${height}m tall

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
REFERENCE IMAGES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• IMAGE 1 — The customer's house (original photograph — preserve EVERYTHING except the garage opening)
• IMAGE 2 — Placement composite showing the door position and bounding box

Your output must look like Image 1 with the specified door installed at the exact location shown in Image 2.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
GARAGE OPENING LOCATION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${boxLine}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
SCENE PRESERVATION (MANDATORY)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Everything outside the garage opening is 100% identical to Image 1.
• Walls, roof, windows, driveway, sky, vehicles, plants — pixel-perfect unchanged.
• Same framing, same crop, same aspect ratio as Image 1.
• Do NOT brighten, sharpen, recolor, or alter anything outside the garage area.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
INSTALLATION QUALITY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
• Door fills the opening exactly — no gaps at top, sides, or bottom.
• Door bottom rail sits flush with the floor/driveway level.
• Door frame/jamb trim integrates naturally with the existing wall.
• Perspective matches the camera angle — if the wall recedes, the door recedes correctly.
• Apply correct lighting from Image 1 (direction, colour temperature, intensity).
• Realistic cast shadow at the base, lintel shadow at top, jamb shadows at sides.
• For metallic doors: subtle sky reflection on the surface.
• For glass panels (panorama): partial sky reflection + slight interior visibility.
• Panel grooves, ridges, and hardware must have realistic micro-depth and micro-shadows.
• The door-wall boundary has no seam, no halo, no blur — blends naturally.
• The result looks like a real photograph, NOT a CGI render or illustration.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
FINAL VERIFICATION (before generating output)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✓ Door type is correct: "${doorSpec.structure.split("—")[0].trim()}"
✓ Window configuration matches exactly: "${winSpec.split(":")[0]}"
✓ Door colour is exactly: ${colorSpec.english}
✓ Everything outside the garage opening is unchanged from Image 1
✓ Result looks like a professional photograph, not a render

OUTPUT: The complete house photograph (same dimensions as Image 1) with the specified door professionally installed. Photorealistic. Indistinguishable from a real on-site photo.`;
}

// ─────────────────────────────────────────────────────────────────────────────

export interface VisualizationParams {
  originalImageBase64?: string;
  originalMimeType?:    string;
  compositeBase64:      string;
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

async function callGemini(
  model:       string,
  parts:       object[],
  apiKey:      string,
  temperature = 1.0,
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
    const data = (await r.json()) as {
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

export async function generateDoorVisualization(
  params: VisualizationParams
): Promise<VisualizationResult> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return { base64: null, mimeType: "image/jpeg", isMock: true, mockReason: "EXPO_PUBLIC_GEMINI_API_KEY غير مضبوط" };
  }

  const hasOriginal = !!(params.originalImageBase64 && params.originalImageBase64.length > 200);

  const prompt = buildPrompt({
    doorKey:     params.doorKey,
    color:       params.color,
    windowStyle: params.windowStyle,
    width:       params.width,
    height:      params.height,
    box:         params.openingBox,
  });

  const parts: object[] = [];
  if (hasOriginal) {
    parts.push({ inlineData: { mimeType: params.originalMimeType ?? "image/jpeg", data: params.originalImageBase64! } });
  }
  parts.push({ inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } });
  parts.push({ text: prompt });

  const result1 = await callGemini("gemini-2.0-flash-preview-image-generation", parts, apiKey, 1.0);
  if (result1) return { base64: result1, mimeType: "image/jpeg", isMock: false };

  const result2 = await callGemini("gemini-2.5-flash", parts, apiKey, 0.9);
  if (result2) return { base64: result2, mimeType: "image/jpeg", isMock: false };

  return {
    base64:     null,
    mimeType:   "image/jpeg",
    isMock:     true,
    mockReason: "لم يتمكن Gemini من توليد الصورة حالياً",
  };
}
