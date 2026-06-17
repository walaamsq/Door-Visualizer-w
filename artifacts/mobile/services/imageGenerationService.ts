/**
 * Photorealistic garage door installation preview.
 *
 * Strategy: "Dual-reference generation" (not composite enhancement)
 *   Image 1 — Original house photo  → scene base (what to keep)
 *   Image 2 — Door catalog photo    → exact product to render
 *   Image 3 — Placement composite  → shows exact position/size of opening
 *   Prompt  — Generate a real photograph with the door installed
 *
 * This uses Gemini's generative strengths, not its editing weaknesses.
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string | null {
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? null;
}

// ── Per-door-type structural descriptions (for accurate AI generation) ────────
const DOOR_SPEC: Record<string, { structure: string; material: string; gloss: string }> = {
  sectional: {
    structure: "sectional overhead garage door — 4 to 5 horizontal steel panels with visible horizontal grooves between each panel; panels fold upward on side tracks to the ceiling; bottom panel has a rubber weather seal at the floor level; door frame has visible aluminium/steel jamb trim on all four sides",
    material:  "powder-coated steel sheet metal with a subtle embossed texture",
    gloss:     "satin",
  },
  panorama: {
    structure: "panoramic full-glass sectional garage door — 3 large aluminium-framed glass sections with wide horizontal aluminium rails; glass panels are floor-to-ceiling in each section with clear or frosted tempered glass; slim aluminium frame with minimalist profile; door opens overhead on ceiling tracks",
    material:  "anodized aluminium frame with 10mm tempered safety glass infill",
    gloss:     "semi-gloss aluminium frame; glass has sky and driveway reflections",
  },
  roll: {
    structure: "roll-up garage door — constructed from many narrow horizontal interlocking aluminium or steel slats (each slat about 7–8 cm tall) that coil up inside a drum box at the top of the opening; no visible tracks on the sides; compact drum housing visible at the top when open",
    material:  "roll-formed galvanised steel or extruded aluminium slats",
    gloss:     "satin to matte",
  },
  sliding: {
    structure: "sliding gate — two vertical solid panels that slide horizontally away from the centre on a floor rail and overhead guide; each panel fills half the opening width; panels meet in the centre when closed; visible floor rail and overhead guide channel",
    material:  "welded steel or aluminium framework with sheet infill panels",
    gloss:     "satin",
  },
};

// ── Accurate colour descriptions (for precise AI colour matching) ──────────────
const COLOR_SPEC: Record<string, { english: string; ral: string; appearance: string }> = {
  أبيض:  { english: "Pure White",            ral: "RAL 9016", appearance: "bright white with a very slight warm undertone; clean and crisp; NOT off-white or cream" },
  بيج:   { english: "Sandy Beige",           ral: "RAL 1001", appearance: "warm sandy desert beige; like warm sand; medium warmth" },
  رمادي: { english: "Window Grey",           ral: "RAL 7040", appearance: "medium cool grey; neutral; NOT dark charcoal, NOT light silver" },
  أسود:  { english: "Jet Black",             ral: "RAL 9005", appearance: "deep jet black; almost no reflected light; very dark; NOT dark grey, NOT charcoal — MUST appear fully black" },
  خشبي:  { english: "Natural Woodgrain",     ral: "custom",   appearance: "realistic natural oak or walnut wood grain; warm brown with visible grain lines; NOT painted" },
  ذهبي:  { english: "Champagne Gold",        ral: "RAL 1036", appearance: "warm metallic champagne/gold; shimmery; like brushed anodised aluminium in gold tone" },
  فضي:   { english: "Brushed Silver",        ral: "custom",   appearance: "brushed aluminium silver; cool metallic sheen; like anodised aluminium" },
  أزرق:  { english: "Dark Navy Blue",        ral: "RAL 5011", appearance: "deep dark navy blue; almost black-blue; rich dark tone" },
};

// ── Window-style descriptions for AI ─────────────────────────────────────────
function windowDesc(style: string): string {
  const map: Record<string, string> = {
    "مسطر":           "long narrow horizontal windows in the top panel; single row of 4 rectangular windows spanning the width of the door",
    "مربعات":         "square windows in the top panel; 4 squares evenly spaced",
    "بدون نوافذ":     "NO windows — solid panels with no glass cutouts whatsoever",
    "صلب بدون نوافذ": "NO windows — fully solid panel surface without any glass",
    "solid":          "NO windows — fully solid",
    "بانوراما كامل":  "full glass from top to bottom — all panels are glass",
  };
  return map[style] ?? `windows: ${style}`;
}

// ── Bounding box → readable percentage description ────────────────────────────
function boxDescription(box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined): string {
  if (!box) return "The garage opening is in the centre of the image — refer to Image 3 for exact placement.";
  const x1 = Math.round(box.xPct * 100);
  const y1 = Math.round(box.yPct * 100);
  const x2 = Math.round((box.xPct + box.wPct) * 100);
  const y2 = Math.round((box.yPct + box.hPct) * 100);
  return `Garage opening pixel region (as % of image):
    Left edge:   ${x1}% from left
    Right edge:  ${x2}% from left
    Top edge:    ${y1}% from top
    Bottom edge: ${y2}% from top
  The door must fill EXACTLY this region — no more, no less.`;
}

// ── Master prompt ─────────────────────────────────────────────────────────────
function buildPrompt(opts: {
  doorKey:     string;
  color:       string;
  windowStyle: string;
  width:       number;
  height:      number;
  hasCatalog:  boolean;
  box:         { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined;
}): string {
  const { doorKey, color, windowStyle, width, height, hasCatalog, box } = opts;

  const doorSpec  = DOOR_SPEC[doorKey]  ?? DOOR_SPEC.sectional;
  const colorSpec = COLOR_SPEC[color]   ?? { english: color, ral: "", appearance: color };
  const winLine   = windowDesc(windowStyle);
  const boxLine   = boxDescription(box);

  return `You are a world-class CGI artist specialising in photorealistic architectural product visualisation for a Saudi Arabian automatic door manufacturer.

═══════════════════════════════════════════════════════
TASK
═══════════════════════════════════════════════════════
Generate a PHOTOREALISTIC photograph of a residential property with a brand-new garage door installed.
The result must be completely indistinguishable from a real professional photograph taken after physical installation.

═══════════════════════════════════════════════════════
REFERENCE IMAGES
═══════════════════════════════════════════════════════
• IMAGE 1 — The customer's house (ORIGINAL PHOTO — use this as the exact scene base)
${hasCatalog ? "• IMAGE 2 — Catalog photo of the exact door product to be installed" : ""}
• IMAGE ${hasCatalog ? "3" : "2"} — Placement diagram showing the door position and size already composited

Your output must look like IMAGE 1 with the door from IMAGE ${hasCatalog ? "2" : "the specification below"} installed at the location shown in IMAGE ${hasCatalog ? "3" : "2"}.

═══════════════════════════════════════════════════════
GARAGE OPENING LOCATION
═══════════════════════════════════════════════════════
${boxLine}

═══════════════════════════════════════════════════════
DOOR PRODUCT SPECIFICATIONS  ← MUST MATCH EXACTLY
═══════════════════════════════════════════════════════
DOOR TYPE:   ${doorSpec.structure}

COLOR:       ${colorSpec.english} (${colorSpec.ral})
             Appearance: ${colorSpec.appearance}
             ⚠ CRITICAL: The door color MUST match this specification exactly.
             If the color is black, the door MUST be black — not dark grey, not charcoal.
             If the color is white, the door MUST be white — not off-white, not cream.

WINDOWS:     ${winLine}

FINISH:      ${doorSpec.gloss} ${doorSpec.material}

REAL SIZE:   ${width}m wide × ${height}m tall

═══════════════════════════════════════════════════════
GENERATION REQUIREMENTS
═══════════════════════════════════════════════════════

1. SCENE BASE (PRESERVE IMAGE 1 EXACTLY)
   ─ Everything outside the garage door opening must be 100% identical to Image 1.
   ─ Walls, roof, windows, driveway, landscaping, sky, vehicles — pixel-perfect unchanged.
   ─ Same framing, same crop, same aspect ratio as Image 1.
   ─ Do NOT brighten, sharpen, recolor, or alter anything outside the garage.

2. PRECISE INSTALLATION FIT
   ─ The door must fill the garage opening exactly — no gaps at edges, no overflow beyond the frame.
   ─ Match the perspective of the camera: if the house wall is slightly angled, the door must recede correctly.
   ─ The door bottom rail must sit flush at floor/driveway level.
   ─ Visible door frame/jamb trim must surround all four edges, integrated with the existing wall.

3. PHOTOREALISTIC MATERIAL & SURFACE
   ─ Apply realistic surface texture for ${doorSpec.material}.
   ─ Micro-grain texture, panel depth, and structural detail must be clearly visible.
   ─ The door must NOT look flat, illustrated, rendered, or computer-generated.
   ─ Panel grooves/ridges must have real depth and cast micro-shadows.

4. SCENE-ACCURATE LIGHTING
   ─ First, analyse the light direction, intensity, and colour temperature from Image 1.
   ─ Apply that EXACT lighting to the door surface.
   ─ Direct-lit face receives full brightness; shadow face is correctly darkened.
   ─ Specular highlights on panel ridges, hardware, and frame corners.
   ─ Colour temperature of highlights must match the scene (warm golden-hour / cool overcast / etc.).

5. REALISTIC SHADOWS
   ─ Cast shadow from the door base onto the driveway — correct direction, soft penumbra.
   ─ Lintel shadow: dark line at the top edge where door meets the header beam.
   ─ Jamb shadows: slight ambient-occlusion darkening where door meets left/right walls.
   ─ Inter-panel shadows: darker groove lines between each horizontal panel/slat.
   ─ All shadows must match the sun direction visible in Image 1.

6. REFLECTIONS & ENVIRONMENT
   ─ Metallic finish: faint reflection of the sky and surroundings on the door surface.
   ─ Glass panels (panorama): sky reflection + partial transparency showing interior.
   ─ Gloss/satin finish: subtle environment map matching the scene sky.

7. SEAMLESS EDGE BLENDING
   ─ The door boundary must blend naturally into the existing door frame — absolutely no:
     • Hard cut lines
     • White halos or glow
     • Soft blurring at edges
     • Visible composite seam
   ─ Match the photographic sharpness, noise/grain, and JPEG compression of Image 1 at the edges.

═══════════════════════════════════════════════════════
QUALITY CHECKLIST — VERIFY BEFORE OUTPUT
═══════════════════════════════════════════════════════
✓ Door color exactly matches specification (black = black, white = white, beige = warm beige)
✓ Door type is correct (sectional = horizontal panels; roll = slats; panorama = glass sections; sliding = horizontal panels on rail)
✓ Window configuration matches (solid = zero glass; striped = narrow horizontal windows)
✓ Perspective and scale are correct for the camera angle
✓ Lighting is consistent with the rest of the scene
✓ All shadows are physically accurate
✓ Everything outside the garage area is 100% identical to Image 1
✓ Result looks like a real photograph, NOT a render or illustration

OUTPUT: The complete house photograph (same dimensions as Image 1) with the new door professionally installed. Photorealistic. Indistinguishable from a real photo taken on-site.`;
}

// ─────────────────────────────────────────────────────────────────────────────

export interface VisualizationParams {
  // Original house photo — the scene base for AI generation
  originalImageBase64?:  string;
  originalMimeType?:     string;
  // Local composite — placement reference
  compositeBase64:       string;
  compositeMimeType?:    string;
  // Optional door catalog image
  doorRefBase64?:        string;
  // Selection
  doorKey:               string;
  color:                 string;
  windowStyle:           string;
  width:                 number;
  height:                number;
  // Opening bounding box for precise placement hint
  openingBox?:           { xPct: number; yPct: number; wPct: number; hPct: number } | null;
}

export interface VisualizationResult {
  base64:      string | null;
  mimeType:    string;
  isMock:      boolean;
  mockReason?: string;
}

async function callGemini(
  model: string,
  parts: object[],
  apiKey: string,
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
  const hasCatalog  = !!(params.doorRefBase64 && params.doorRefBase64.length > 200);

  const prompt = buildPrompt({
    doorKey:    params.doorKey,
    color:      params.color,
    windowStyle: params.windowStyle,
    width:      params.width,
    height:     params.height,
    hasCatalog,
    box:        params.openingBox,
  });

  // ── Build image parts ──────────────────────────────────────────────────────
  // Order: original house (scene base) → catalog (product ref) → composite (placement ref)
  // If no original available, fall back to composite-only
  const parts: object[] = [];

  if (hasOriginal) {
    parts.push({ inlineData: { mimeType: params.originalMimeType ?? "image/jpeg", data: params.originalImageBase64! } });
  }
  if (hasCatalog) {
    parts.push({ inlineData: { mimeType: "image/png", data: params.doorRefBase64! } });
  }
  // Always include composite as placement reference
  parts.push({ inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } });
  parts.push({ text: prompt });

  // ── Attempt 1: Gemini 2.0 Flash Preview Image Generation ──────────────────
  const result1 = await callGemini("gemini-2.0-flash-preview-image-generation", parts, apiKey, 1.0);
  if (result1) {
    return { base64: result1, mimeType: "image/jpeg", isMock: false };
  }

  // ── Attempt 2: Gemini 2.5 Flash ────────────────────────────────────────────
  const result2 = await callGemini("gemini-2.5-flash", parts, apiKey, 0.9);
  if (result2) {
    return { base64: result2, mimeType: "image/jpeg", isMock: false };
  }

  return {
    base64:     null,
    mimeType:   "image/jpeg",
    isMock:     true,
    mockReason: "لم يتمكن Gemini من توليد الصورة حالياً",
  };
}
