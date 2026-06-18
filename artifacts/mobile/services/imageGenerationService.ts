/**
 * Photorealistic garage door installation preview — Albarak Doors
 *
 * ROOT CAUSE FIX (v3):
 *   Sending two images (original + composite) caused Gemini to treat the
 *   composite as something to "blend in" — producing an overlay/paste look.
 *
 *   New strategy: Lead with SINGLE IMAGE inpainting.
 *   Gemini sees the original house photo with an empty opening and is told
 *   to FILL that void with a real door. This is true photo editing, not
 *   image compositing.
 *
 * Model cascade:
 *   1. gemini-2.0-flash-preview-image-generation — original only, inpainting @ 0.20
 *   2. gemini-2.0-flash-preview-image-generation — original only, inpainting @ 0.30
 *   3. gemini-2.0-flash-preview-image-generation — composite-guided @ 0.30
 *   4. gemini-2.0-flash-preview-image-generation — composite-guided @ 0.45
 *   5. gemini-2.5-flash                          — original only, final fallback @ 0.35
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string | null {
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Door structural descriptions — full physical detail for Gemini
// ─────────────────────────────────────────────────────────────────────────────

const DOOR_SPEC: Record<string, {
  oneLiner: string;
  structure: string;
  material: string;
  finish: string;
  depth: string;
  hardware: string;
}> = {
  sectional: {
    oneLiner: "sectional overhead garage door",
    structure:
      "4 or 5 horizontal steel panels stacked vertically. Each panel is 45–55 cm tall. " +
      "Panels travel upward on vertical side-wall tracks, then fold horizontally along ceiling tracks. " +
      "The door OCCUPIES the full interior depth of the opening — it sits inside the wall, not on its face. " +
      "Visible horizontal seam lines between panels with 2–3 mm shadow grooves. " +
      "Bottom panel has a black EPDM rubber weatherseal compressed against the floor. " +
      "Four-sided aluminium jamb frame (60–80 mm wide) borders the opening at the wall face — " +
      "this jamb is part of the installation and is visible at all 4 edges.",
    material: "hot-dip galvanised steel with powder-coat. Subtle embossed horizontal micro-rib texture " +
      "(1–2 mm relief) running across the full panel width. This texture creates micro-highlight and shadow bands.",
    finish: "satin powder-coat (10–20% gloss) — NOT flat matte, NOT glossy mirror",
    depth: "Panel face is recessed 15–20 cm inside the wall opening — a visible reveal at the jamb edges shows wall depth",
    hardware: "torsion spring bar visible above the topmost panel if ceiling is partially visible; " +
      "two vertical guide tracks on each side wall; small lift handle at the centre-bottom of the lowest panel",
  },
  panorama: {
    oneLiner: "panoramic aluminium and full-glass sectional door",
    structure:
      "3 to 4 horizontal sections, each framed by anodised aluminium rails (≤40 mm wide). " +
      "Each section is filled ENTIRELY with tempered glass from rail to rail — " +
      "the full section face is glass with no solid infill. " +
      "Glass area dominates (≥85% of total door face). " +
      "Door opens overhead on ceiling-mounted tracks. Bottom section has a rubber floor seal.",
    material: "6063-T5 anodised aluminium rails with 10 mm structural tempered clear glass. " +
      "Glass edges sealed with black structural silicone.",
    finish: "rails: semi-gloss anodised metal (30–40% reflectance). " +
      "Glass: the tempered panes act as mirrors — they reflect the actual sky colour, clouds, " +
      "driveway surface, and surrounding walls visible in the photograph. " +
      "The reflection is environment-specific, NOT a generic blue gradient.",
    depth: "Slim frame sits near the wall face. Glass face is ~5 mm behind the aluminium rails. " +
      "Interior garage is faintly visible through the glass (dark space, possibly a vehicle silhouette).",
    hardware: "overhead ceiling tracks with roller carriages; bottom rail with rubber seal; " +
      "concealed motorised operator in the ceiling",
  },
  roll: {
    oneLiner: "roll-up garage door",
    structure:
      "22–28 narrow horizontal interlocking aluminium slats, each 65–80 mm tall. " +
      "Slats coil upward into a cylindrical drum housing mounted directly above the opening. " +
      "The drum box (housing) is visible: a rectangular metal box ~200–250 mm tall spanning the full opening width. " +
      "NO side tracks on the walls — only two slim vertical channel guides (U-profiles) at each side. " +
      "All slats are SOLID — no glass cutouts. Bottom slat has a black rubber floor seal.",
    material: "roll-formed galvanised steel or extruded aluminium slats with factory powder-coat. " +
      "Each slat has a slight rounded convex profile; narrow shadow lines at interlocking joints.",
    finish: "satin to low-gloss (10–25%). Slat joint lines clearly visible.",
    depth: "Slats sit flush with or slightly inside the opening. " +
      "Drum box protrudes 50–80 mm in front of the wall plane directly above the opening.",
    hardware: "drum housing box above opening; side channel guides; bottom rubber seal bar",
  },
  sliding: {
    oneLiner: "sliding gate",
    structure:
      "Two solid rectangular gate panels that slide horizontally from centre outward. " +
      "Each panel covers half the opening width and slides on a galvanised floor rail (visible at floor level) " +
      "and an overhead guide track. Panels meet flush at the centre when closed. " +
      "Panels are fabricated steel with welded square-section tubing framework (50×50 mm) " +
      "and 1.5–2 mm steel sheet infill. No overhead clearance mechanism needed.",
    material: "welded square-section steel tubing with steel sheet infill, factory powder-coat.",
    finish: "satin (15–25% gloss)",
    depth: "Gate panels are ~60–80 mm thick. Floor rail adds ~30 mm height at ground level. " +
      "Gate stands proud of the opening threshold by ~80–100 mm.",
    hardware: "galvanised floor rail track; overhead guide channel; motorised sliding operator on one side",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Colour descriptions — RAL-accurate + light behaviour
// ─────────────────────────────────────────────────────────────────────────────

const COLOR_SPEC: Record<string, {
  english: string; ral: string; hex: string; note: string; lightBehaviour: string;
}> = {
  أبيض:  {
    english: "Pure White", ral: "RAL 9016", hex: "#F4F4F4",
    note: "bright crisp white — NOT cream, NOT off-white, NOT warm grey, NOT light grey",
    lightBehaviour: "reflects light evenly; bright face in sunlight; subtle warm tint on lit surface; cool-grey shadows",
  },
  بيج:   {
    english: "Sandy Beige", ral: "RAL 1001", hex: "#C7A882",
    note: "warm sandy desert beige — like warm dune sand. NOT cream, NOT yellow, NOT orange",
    lightBehaviour: "warm highlights in direct sun; mid-tone warm tan in shade; darker warm-brown in deep shadow",
  },
  رمادي: {
    english: "Window Grey", ral: "RAL 7040", hex: "#9DA3A8",
    note: "medium cool grey — NOT charcoal, NOT silver, NOT dark steel, NOT light grey",
    lightBehaviour: "neutral mid-grey; highlights appear slightly blue-grey; shadows are cool dark grey",
  },
  أسود:  {
    english: "Jet Black", ral: "RAL 9005", hex: "#0E0E0E",
    note: "⚠ DEEP JET BLACK — fully and unmistakably BLACK. NEVER dark grey, NEVER charcoal, NEVER very dark blue-grey. The dominant colour of the entire door surface must be pure black.",
    lightBehaviour: "absorbs nearly all light. Only a tiny specular highlight at the sharpest reflection angle on the panel ribs. Shadow areas are near-zero luminance.",
  },
  خشبي:  {
    english: "Natural Woodgrain", ral: "woodgrain foil wrap", hex: "#8C6030",
    note: "realistic warm oak or walnut woodgrain wrap — clearly visible horizontal grain lines across each panel",
    lightBehaviour: "warm brown base with visible grain texture; slight sheen on raised grain; darker grain valleys",
  },
  ذهبي:  {
    english: "Champagne Gold", ral: "RAL 1036", hex: "#C4A030",
    note: "warm metallic champagne gold — like brushed anodised aluminium with a gold tint. NOT yellow, NOT orange-gold.",
    lightBehaviour: "bright warm gold highlights; mid-range warm amber; shadow areas retain warm golden undertone",
  },
  فضي:   {
    english: "Brushed Silver", ral: "brushed aluminium", hex: "#B0BEC5",
    note: "brushed aluminium silver — directional brush texture, cool metallic. NOT chrome, NOT mirror-bright.",
    lightBehaviour: "bright cool silver highlights perpendicular to brush direction; mid-grey at other angles",
  },
  أزرق:  {
    english: "Deep Navy Blue", ral: "RAL 5011", hex: "#142A4F",
    note: "deep dark navy blue — almost black-blue; rich dark tone. NEVER sky blue, NEVER medium blue, NEVER bright blue.",
    lightBehaviour: "very dark base; subtle blue-tinted specular highlight only at direct reflection angle; near-black shadow areas",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Glass / window spec
// ─────────────────────────────────────────────────────────────────────────────

function getWindowSpec(doorKey: string, windowStyle: string): string {
  if (doorKey === "panorama") {
    return (
      "⚠ MANDATORY FULL GLASS — every section filled entirely with tempered glass. " +
      "The glass panes mirror the actual sky (colour + cloud positions), driveway surface, " +
      "and surrounding walls visible in the photograph. " +
      "Faint interior darkness (and possibly a vehicle silhouette) is visible through the glass. " +
      "This is real environmental reflection — NOT a generic blue or grey fill."
    );
  }
  if (doorKey === "roll" || doorKey === "sliding") {
    return "⚠ NO GLASS anywhere — entirely solid metal surface across every slat and panel.";
  }
  const map: Record<string, string> = {
    "مسطر": (
      "ONE ROW OF WINDOWS in the top panel only. " +
      "4 narrow horizontal rectangular panes (~80 mm tall × 350 mm wide each), " +
      "evenly spaced across the panel width with 50 mm solid steel dividers. " +
      "Windows are flush-mounted tempered glass. " +
      "ALL panels below the top are 100% solid steel — zero glass anywhere else."
    ),
    "زجاج بانوراما": (
      "LARGE GLASS PANELS in the top two panels — each top panel is ~70% glass " +
      "with aluminium dividers creating 3–4 window sections per panel. " +
      "Bottom panel(s) are 100% solid steel."
    ),
    "صلب بدون نوافذ": (
      "⚠ COMPLETELY SOLID — every single panel is 100% solid steel. " +
      "Absolutely zero glass, zero windows, zero cutouts anywhere on the door surface."
    ),
  };
  return map[windowStyle] ?? "solid steel panels — no glass windows";
}

// ─────────────────────────────────────────────────────────────────────────────
// Opening region — described naturally so Gemini finds it without pixel math
// ─────────────────────────────────────────────────────────────────────────────

function openingDescription(
  box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined
): string {
  if (!box) {
    return (
      "TARGET OPENING: the rectangular garage opening / void in the building facade — " +
      "the dark empty cavity where a garage door should be. " +
      "It is typically in the lower portion of the building front, " +
      "either centred or slightly off-centre."
    );
  }
  const x1 = Math.round(box.xPct * 100);
  const y1 = Math.round(box.yPct * 100);
  const x2 = Math.round((box.xPct + box.wPct) * 100);
  const y2 = Math.round((box.yPct + box.hPct) * 100);
  const cx = Math.round((box.xPct + box.wPct / 2) * 100);
  return (
    `TARGET OPENING (computer-vision measured):\n` +
    `  Spans from ${x1}% to ${x2}% across the image (centre at ~${cx}% from left)\n` +
    `  Spans from ${y1}% to ${y2}% down the image\n` +
    `  This is the dark rectangular void/cavity in the wall where the garage opening currently is.\n` +
    `⚠ Edit ONLY pixels inside this rectangle. Every pixel outside is untouched.`
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PROMPT: Single-image inpainting (PRIMARY strategy)
//
// This is the correct approach for photorealism:
// Gemini sees ONE image — the real house photo — and is told to
// FILL THE VOID with a real door. No compositing, no overlay.
// ─────────────────────────────────────────────────────────────────────────────

function buildInpaintingPrompt(opts: {
  doorKey: string; color: string; windowStyle: string;
  width: number; height: number;
  box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined;
}): string {
  const { doorKey, color, windowStyle, width, height, box } = opts;
  const door = DOOR_SPEC[doorKey] ?? DOOR_SPEC.sectional;
  const col  = COLOR_SPEC[color] ?? { english: color, ral: "", hex: "#888", note: color, lightBehaviour: "" };
  const win  = getWindowSpec(doorKey, windowStyle);
  const opening = openingDescription(box);

  return `You are a master photo retoucher at an architectural photography studio. You perform SURGICAL PIXEL EDITING on real photographs. You do NOT composite images. You do NOT overlay artwork. You EDIT the photograph at the pixel level — like Photoshop content-aware fill combined with a 3D rendering engine, all in one pass.

The attached photograph shows a real building in Saudi Arabia. There is a garage opening — a rectangular void or empty cavity in the facade wall.

Your job: edit this ONE photograph so it shows exactly what the building looks like AFTER a new automatic garage door has been professionally installed in that opening.

The output must be completely indistinguishable from a real on-site photograph taken after the installation.

${opening}

═══════════════════════════════════════════════════
STEP 1 — READ THE SCENE (do this before editing)
═══════════════════════════════════════════════════
Study the photograph carefully:
• Sun direction: identify it from the shadow angles cast on the ground, walls, and architectural details
• Light colour temperature: warm golden (low sun) / white (midday) / cool (overcast)
• Wall colour and texture at the edges of the opening (the exact material touching the door frame)
• Ground surface type and colour at the base of the opening (concrete / tile / asphalt / stone)
• Existing shadow softness: hard-edged (bright direct sun) or diffused (overcast)
• Camera perspective angle: straight-on or slightly angled

═══════════════════════════════════════════════════
STEP 2 — INSTALL THE DOOR
═══════════════════════════════════════════════════
Fill the garage opening void with this exact door:

DOOR TYPE: ${door.oneLiner}
PHYSICAL STRUCTURE: ${door.structure}
MATERIAL: ${door.material}
SURFACE FINISH: ${door.finish}
DEPTH IN WALL: ${door.depth}
HARDWARE DETAILS: ${door.hardware}
REAL SIZE: ${width} m wide × ${height} m tall

COLOUR: ${col.english} (${col.ral})
⚠ COLOUR RULE: ${col.note}
HOW LIGHT BEHAVES ON THIS SURFACE: ${col.lightBehaviour}

GLASS / WINDOWS: ${win}

═══════════════════════════════════════════════════
STEP 3 — PHOTOREALISM RULES (all mandatory)
═══════════════════════════════════════════════════

LIGHTING — derive entirely from STEP 1 observations:
• Lit face of the door matches the same sun direction as the rest of the building
• The wall lintel (header beam above the opening) casts a soft shadow on the top 8–15% of the door face
• Side jamb walls (the reveals on left and right inside the opening) cast narrow shadows on the door face edges
• A contact shadow falls on the floor/driveway immediately below the door bottom seal
• If the sun hits the wall at an angle, the door face has a brighter side and a shadow side — consistent with the wall

MATERIAL TEXTURE — never a flat colour fill:
• Panel seams: narrow 2–3 mm shadow grooves between panels visible across the full width
• Surface: the embossed micro-rib texture on each panel catches directional light — micro-highlights on raised ribs, shadow lines in grooves
• For glass panels: environmental reflection exactly matching the sky, driveway, and walls visible in this photo — NOT a generic blue or grey
• For woodgrain: horizontal grain lines are clearly readable; slight sheen on raised grain ridges

DEPTH AND PERSPECTIVE:
• The door face is set ~15–20 cm INSIDE the wall plane — a visible depth reveal shows at all 4 jamb edges
• The door obeys the same perspective and vanishing point as the building architecture
• The door is INSIDE the opening, not placed on top of the wall surface

EDGE INTEGRATION — most critical quality factor:
• The aluminium jamb frame meets the wall surface with zero visible seam, halo, glow, or hard paste edge
• The frame-to-wall junction exactly matches the wall colour and texture pixel by pixel
• The door appears physically bolted into the building — not floating, not composited

CAMERA REALISM:
• Match the photo's apparent lens characteristics (focal length compression, depth of field)
• Add subtle photographic grain that matches the existing grain in the photo (derived from wall texture)
• Colour accuracy: the door colour is rendered under the scene's ambient light — slightly warmer in warm sunlight, slightly cooler in overcast — but the correct RAL colour is clearly identifiable

═══════════════════════════════════════════════════
ABSOLUTE PROHIBITIONS
═══════════════════════════════════════════════════
✗ Do NOT change any pixel outside the garage opening — not one pixel of the wall, ground, sky, or surroundings
✗ Do NOT add HDR effects, bloom, glow, vignette, artificial sharpening, or AI-art stylization
✗ Do NOT render the door as a 3D model, CGI artwork, or illustration — it must look like a real photograph
✗ Do NOT make the door appear to be an image pasted on top — it must be inside the opening
✗ Do NOT invent lighting that contradicts the scene in the photo
✗ Do NOT change the image crop, framing, brightness, contrast, or colour balance of anything outside the opening
✗ Do NOT soften or blur the door surface — photographic sharpness throughout

═══════════════════════════════════════════════════
OUTPUT
═══════════════════════════════════════════════════
The identical photograph — same framing, same dimensions, same lighting — with the ${col.english} ${door.oneLiner} professionally installed inside the garage opening. Every surface detail, shadow, reflection, and texture is photorealistic. The result looks like a photograph taken by the same camera, in the same light, after a real installation.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// PROMPT: Composite-guided (fallback when original-only fails)
//
// Used when original image is unavailable or inpainting attempts fail.
// Sends composite as position/colour reference only.
// ─────────────────────────────────────────────────────────────────────────────

function buildCompositeGuidedPrompt(opts: {
  doorKey: string; color: string; windowStyle: string;
  width: number; height: number;
  box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined;
}): string {
  const { doorKey, color, windowStyle, width, height, box } = opts;
  const door = DOOR_SPEC[doorKey] ?? DOOR_SPEC.sectional;
  const col  = COLOR_SPEC[color] ?? { english: color, ral: "", hex: "#888", note: color, lightBehaviour: "" };
  const win  = getWindowSpec(doorKey, windowStyle);
  const opening = openingDescription(box);

  return `You are a master photo retoucher performing surgical pixel editing on an architectural photograph.

You have been given TWO images:
• IMAGE 1 — the REAL house photograph. This is the authoritative base. Preserve every pixel outside the garage opening exactly as-is.
• IMAGE 2 — a digital reference composite showing door position, size, and colour. Use this ONLY to understand WHERE the door goes and WHAT TYPE and COLOUR it is. IMAGE 2 is a rough reference — do NOT copy its pixels. Render the door photorealistically FROM SCRATCH using IMAGE 1 as the lighting and environment reference.

IMPORTANT: This is NOT image blending or compositing. You are EDITING IMAGE 1 at the pixel level — replacing the empty garage opening with a photorealistic door rendered to match the photography style of IMAGE 1.

${opening}

DOOR TO RENDER FROM SCRATCH:
Type: ${door.oneLiner}
Structure: ${door.structure}
Material: ${door.material}
Finish: ${door.finish}
Depth: ${door.depth}
Colour: ${col.english} (${col.ral}) — ${col.note}
Light behaviour: ${col.lightBehaviour}
Glass: ${win}
Size: ${width}m × ${height}m

SCENE ANALYSIS (read from IMAGE 1):
• Determine sun direction from existing shadows in the photo
• Match light colour temperature to the existing ambient light
• Read the exact wall colour and texture at the opening edges
• Read the ground surface colour and texture at the opening base

MANDATORY PHOTOREALISM:
• Door sits INSIDE the wall opening, 15–20 cm deep — NOT on the wall face
• Panel seam lines, micro-rib texture, and hardware are physically accurate
• Door lighting is derived entirely from the scene in IMAGE 1 — same sun angle
• Jamb frame meets wall with zero seam, halo, or paste edge
• For glass: reflects actual sky + environment from IMAGE 1

PROHIBITIONS:
✗ Do NOT blend, average, or fade IMAGE 2 onto IMAGE 1
✗ Do NOT change any pixels outside the garage opening
✗ Do NOT produce CGI, illustration, or rendered-art look — photographic only
✗ Do NOT add any effects not present in IMAGE 1 (HDR, bloom, vignette)

OUTPUT: IMAGE 1 with the garage opening replaced by a photorealistic ${col.english} ${door.oneLiner}. Indistinguishable from a real installation photo.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

export interface VisualizationParams {
  originalImageBase64?: string;
  originalMimeType?:    string;
  compositeBase64:      string;
  compositeMimeType?:   string;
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
    return { base64: null, mimeType: "image/jpeg", isMock: true, mockReason: "EXPO_PUBLIC_GEMINI_API_KEY غير مضبوط" };
  }

  const hasOriginal =
    typeof params.originalImageBase64 === "string" &&
    params.originalImageBase64.length > 200;

  const inpaintPrompt = buildInpaintingPrompt({
    doorKey:     params.doorKey,
    color:       params.color,
    windowStyle: params.windowStyle,
    width:       params.width,
    height:      params.height,
    box:         params.openingBox,
  });

  const compositePrompt = buildCompositeGuidedPrompt({
    doorKey:     params.doorKey,
    color:       params.color,
    windowStyle: params.windowStyle,
    width:       params.width,
    height:      params.height,
    box:         params.openingBox,
  });

  const GEN_MODEL = "gemini-2.0-flash-preview-image-generation";
  const FALLBACK  = "gemini-2.5-flash";

  // ── Part builders ──────────────────────────────────────────────────────────

  // STRATEGY A: Single image inpainting — original house photo only.
  // No compositing artifact. Gemini fills the void directly.
  const partsOriginalOnly = (): object[] => {
    const img = hasOriginal
      ? { mimeType: params.originalMimeType ?? "image/jpeg", data: params.originalImageBase64! }
      : { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 };
    return [
      { inlineData: img },
      { text: inpaintPrompt },
    ];
  };

  // STRATEGY B: Two-image composite-guided — used as fallback only.
  // Gemini is given explicit instructions NOT to blend the second image.
  const partsCompositeGuided = (): object[] => {
    if (hasOriginal) {
      return [
        { inlineData: { mimeType: params.originalMimeType ?? "image/jpeg",  data: params.originalImageBase64! } },
        { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
        { text: compositePrompt },
      ];
    }
    return [
      { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
      { text: inpaintPrompt },
    ];
  };

  // Attempt 1: single-image inpainting @ 0.20 — lowest temperature for maximum fidelity
  const r1 = await callGemini(GEN_MODEL, partsOriginalOnly(), apiKey, 0.20);
  if (r1) return { base64: r1, mimeType: "image/jpeg", isMock: false };

  // Attempt 2: single-image inpainting @ 0.30 — slight variation if first attempt fails
  const r2 = await callGemini(GEN_MODEL, partsOriginalOnly(), apiKey, 0.30);
  if (r2) return { base64: r2, mimeType: "image/jpeg", isMock: false };

  // Attempt 3: composite-guided @ 0.30 — gives Gemini the position reference
  const r3 = await callGemini(GEN_MODEL, partsCompositeGuided(), apiKey, 0.30);
  if (r3) return { base64: r3, mimeType: "image/jpeg", isMock: false };

  // Attempt 4: composite-guided @ 0.45 — wider variation
  const r4 = await callGemini(GEN_MODEL, partsCompositeGuided(), apiKey, 0.45);
  if (r4) return { base64: r4, mimeType: "image/jpeg", isMock: false };

  // Attempt 5: fallback model, single-image inpainting
  const r5 = await callGemini(FALLBACK, partsOriginalOnly(), apiKey, 0.35);
  if (r5) return { base64: r5, mimeType: "image/jpeg", isMock: false };

  return {
    base64:     null,
    mimeType:   "image/jpeg",
    isMock:     true,
    mockReason: "لم يتمكن الذكاء الاصطناعي من توليد الصورة حالياً — يمكنك المتابعة للتالي",
  };
}
