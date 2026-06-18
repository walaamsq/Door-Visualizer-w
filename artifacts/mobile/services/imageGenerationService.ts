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
 * Gemini is instructed to:
 *   a) Keep every pixel outside the garage opening IDENTICAL to Image 1
 *   b) Replace the garage opening with a photorealistic door matching
 *      Image 2 structure — but with real material textures, accurate
 *      lighting from Image 1, and seamless edge integration
 *
 * Model cascade:
 *   1. gemini-2.0-flash-preview-image-generation  @ temp 0.30 — composite-guided, primary
 *   2. gemini-2.0-flash-preview-image-generation  @ temp 0.45 — composite-guided retry
 *   3. gemini-2.0-flash-preview-image-generation  @ temp 0.35 — original-only inpainting
 *   4. gemini-2.5-flash                           @ temp 0.40 — final fallback
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string | null {
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Door structural descriptions — exhaustive physical detail
// ─────────────────────────────────────────────────────────────────────────────

const DOOR_SPEC: Record<string, { structure: string; material: string; gloss: string; depth: string }> = {
  sectional: {
    structure:
      "SECTIONAL OVERHEAD GARAGE DOOR — precisely 4 or 5 horizontal steel panels stacked vertically. " +
      "Each panel is ~45–55 cm tall. Visible horizontal seam lines between panels with a shallow " +
      "V-groove shadow. Panels travel upward on side-wall vertical tracks, then curve along horizontal " +
      "ceiling tracks. Bottom panel has a black EPDM rubber weatherseal strip flush with the floor. " +
      "Four-sided aluminium jamb frame (60–80 mm wide) borders the entire opening — it is PART of " +
      "the installation and must be visible at all 4 edges. Hardware: small torsion spring mechanism " +
      "visible above the top panel if ceiling track is visible.",
    material:
      "hot-dip galvanised steel with factory powder-coat finish. Surface has a subtle embossed " +
      "horizontal micro-rib texture (1–2 mm depth) running across the full width of each panel. " +
      "This texture catches directional light and creates micro-highlight/shadow bands across the face.",
    gloss: "satin powder-coat (10–20% gloss) — NOT flat matte, NOT high-gloss mirror",
    depth:
      "The door panel face sits ~15–20 cm inside the wall opening plane, creating a visible reveal " +
      "at the jamb edges. The aluminium jamb frame sits proud of the door face.",
  },
  panorama: {
    structure:
      "PANORAMIC ALUMINIUM + FULL-GLASS SECTIONAL DOOR — 3 or 4 horizontal sections. Each section " +
      "is framed by slim anodised aluminium rails (top rail ≤40 mm, intermediate rails ≤30 mm). " +
      "Each section is filled ENTIRELY with clear or lightly tinted 10 mm tempered glass from the " +
      "top rail to the bottom rail — the full section face is glass, not partially glass. " +
      "The glass area must dominate the door surface (≥85% glass, ≤15% aluminium). " +
      "Door opens overhead on ceiling-mounted tracks. Bottom rail has a rubber floor seal.",
    material:
      "extruded 6063-T5 anodised aluminium rails (silver or dark bronze anodised finish) " +
      "with 10 mm structural tempered glass infill. Glass edges are polished and sealed with " +
      "black structural silicone.",
    gloss:
      "rails: semi-gloss anodised metal (30–40% reflectance). " +
      "GLASS PANELS: tempered glass reflects the sky, driveway, and surrounding walls visible in " +
      "the photo — the reflection must be a mirror image of the actual environment in Image 1, " +
      "NOT a generic blue gradient or plain sky colour.",
    depth:
      "Slim frame sits flush with the wall surface. Glass face is ~5 mm behind the aluminium rails. " +
      "Visible interior depth through the glass panels (see the garage interior faintly through the glass).",
  },
  roll: {
    structure:
      "ROLL-UP DOOR — 22–28 narrow horizontal interlocking aluminium slats, each ~65–80 mm tall. " +
      "Slats coil into a cylindrical drum housing mounted at the top of the opening. " +
      "The drum box (housing) is visible above the opening — a rectangular metal box ~200–250 mm tall " +
      "spanning the full width of the opening. NO side tracks on the walls. " +
      "Bottom slat has a black rubber seal touching the floor. All slats are SOLID — no glass cutouts. " +
      "Side guides: two slim vertical channel guides (U-profiles) at each side of the opening.",
    material:
      "roll-formed galvanised steel or extruded aluminium slats with factory powder-coat. " +
      "Each slat has a slight rounded convex profile with shadow lines at the interlocking joints.",
    gloss: "satin to low-gloss (10–25%). Slat joints show narrow shadow lines.",
    depth:
      "Slats sit flush with or slightly inside the opening. Drum box protrudes slightly " +
      "in front of the wall plane at the top.",
  },
  sliding: {
    structure:
      "SLIDING GATE — two equal solid rectangular gate panels that slide horizontally from the " +
      "centre outward (or one panel slides to one side). Each panel covers half the opening width. " +
      "Panels glide on a galvanised floor rail (visible at floor level) and an overhead guide track. " +
      "Panels meet flush at the centre when closed. Panels are solid fabricated steel with vertical " +
      "or diagonal bracing pattern (welded framework). No overhead clearance mechanism needed.",
    material:
      "welded square-section steel tubing framework (50×50 mm) with 1.5–2 mm steel sheet infill " +
      "panels. Factory powder-coat finish.",
    gloss: "satin (15–25% gloss)",
    depth:
      "Gate panels are ~60–80 mm thick. Floor rail track adds ~30 mm height at ground level. " +
      "The gate panels stand proud of the opening threshold by ~80–100 mm.",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Colour descriptions — RAL-accurate, contextual
// ─────────────────────────────────────────────────────────────────────────────

const COLOR_SPEC: Record<string, { english: string; ral: string; note: string; lightBehaviour: string }> = {
  أبيض:  {
    english: "Pure White",
    ral: "RAL 9016",
    note: "bright crisp white — NOT cream, NOT off-white, NOT warm grey",
    lightBehaviour: "reflects diffuse light evenly; slight warm tint in direct sunlight; subtle cool shadow tones",
  },
  بيج:   {
    english: "Sandy Beige",
    ral: "RAL 1001",
    note: "warm sandy desert beige — like warm dune sand; NOT cream, NOT yellow",
    lightBehaviour: "warm highlights in sunlight; slightly darker warm-brown in shadow areas",
  },
  رمادي: {
    english: "Window Grey",
    ral: "RAL 7040",
    note: "medium cool grey — NOT charcoal, NOT silver, NOT dark steel",
    lightBehaviour: "neutral mid-grey; highlights appear slightly blue-grey; shadows go dark cool grey",
  },
  أسود:  {
    english: "Jet Black",
    ral: "RAL 9005",
    note: "⚠ DEEP JET BLACK — fully and unmistakably black. NEVER dark grey, NEVER charcoal, NEVER dark blue-grey",
    lightBehaviour: "absorbs most light; only tiny specular highlight visible at the sharpest reflection angle; texture micro-highlights remain dark",
  },
  خشبي:  {
    english: "Natural Woodgrain",
    ral: "custom foil",
    note: "realistic warm oak or walnut woodgrain wrap — visible grain lines running horizontally across each panel",
    lightBehaviour: "warm brown base; grain lines create subtle value variation; slight warm sheen on raised grain",
  },
  ذهبي:  {
    english: "Champagne Gold",
    ral: "RAL 1036",
    note: "warm metallic champagne gold — like brushed anodised aluminium with a gold tint",
    lightBehaviour: "bright warm gold highlights; mid-range warm amber; shadows retain warm golden undertone",
  },
  فضي:   {
    english: "Brushed Silver",
    ral: "custom",
    note: "brushed aluminium silver — directional brush texture, cool metallic",
    lightBehaviour: "bright cool silver highlights perpendicular to brush direction; grey tones at other angles",
  },
  أزرق:  {
    english: "Deep Navy Blue",
    ral: "RAL 5011",
    note: "deep dark navy blue — almost black-blue; rich dark tone — NEVER sky blue, NEVER medium blue",
    lightBehaviour: "very dark base; subtle blue-tinted highlights only at direct specular angle; deep shadow areas",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Window / glass specification
// ─────────────────────────────────────────────────────────────────────────────

function getWindowSpec(doorKey: string, windowStyle: string): string {
  if (doorKey === "panorama") {
    return (
      "⚠ MANDATORY FULL GLASS — every section of this door is ENTIRELY glass from rail to rail. " +
      "The glass panels must reflect the actual sky colour, cloud patterns, and surrounding " +
      "environment visible in Image 1. The reflection should be like a real mirror-glass facade. " +
      "Faint interior depth is visible through the glass (dark interior, possibly a car silhouette)."
    );
  }
  if (doorKey === "roll" || doorKey === "sliding") {
    return "⚠ SOLID ONLY — zero glass windows, zero cutouts, entirely solid metal surface across every slat/panel.";
  }
  const map: Record<string, string> = {
    "مسطر": (
      "ONE ROW OF HORIZONTAL WINDOWS in the top panel only. Windows: 4–5 individual panes, " +
      "each ~80 mm tall × 350–400 mm wide, evenly spaced with 50 mm solid steel dividers between them. " +
      "Windows are flush-mounted tempered glass with an aluminium sub-frame. " +
      "Every panel BELOW the top panel is 100% solid steel — ZERO glass, ZERO cutouts. " +
      "The glass panes reflect the sky and driveway at the angle matching the photo."
    ),
    "زجاج بانوراما": (
      "LARGE GLASS PANELS in the top TWO panels — each top panel is ~70% glass with aluminium dividers " +
      "creating 3–4 equal window sections per panel. Bottom panel(s) remain 100% solid steel. " +
      "Glass reflects the actual sky and surroundings visible in Image 1."
    ),
    "صلب بدون نوافذ": (
      "⚠ COMPLETELY SOLID — every single panel surface is 100% solid steel with ZERO glass, " +
      "ZERO windows, ZERO cutouts, ZERO transparency anywhere on the entire door face."
    ),
  };
  return map[windowStyle] ?? "solid steel panels — no glass windows";
}

// ─────────────────────────────────────────────────────────────────────────────
// Opening-region description — pixel-precise
// ─────────────────────────────────────────────────────────────────────────────

function regionDescription(
  box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined
): string {
  if (!box) {
    return (
      "TARGET REGION — The garage opening is the main rectangular cavity in the facade. " +
      "It is typically centred or slightly off-centre and fills the lower portion of the building face. " +
      "Edit ONLY the pixels inside the garage opening. Preserve every pixel outside it exactly as in Image 1."
    );
  }
  const x1 = Math.round(box.xPct * 100);
  const y1 = Math.round(box.yPct * 100);
  const x2 = Math.round((box.xPct + box.wPct) * 100);
  const y2 = Math.round((box.yPct + box.hPct) * 100);
  return (
    `TARGET REGION — Garage opening coordinates (as % of full image width/height, measured by computer vision):\n` +
    `  Left edge:   ${x1}% from image left\n` +
    `  Right edge:  ${x2}% from image left\n` +
    `  Top edge:    ${y1}% from image top\n` +
    `  Bottom edge: ${y2}% from image top\n\n` +
    `⚠ CRITICAL: Edit ONLY the pixels inside this exact rectangle. ` +
    `Every pixel outside this rectangle must be a perfect copy of Image 1 — ` +
    `no colour shift, no blur, no brightness change, no added shadows.`
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PROMPT A — Composite-guided (two images): PRIMARY strategy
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
  const col     = COLOR_SPEC[color]   ?? { english: color, ral: "", note: color, lightBehaviour: "" };
  const winSpec = getWindowSpec(doorKey, windowStyle);
  const region  = regionDescription(box);

  return `You are a senior photo compositing artist at a luxury architectural visualization studio.
Your task: produce a SINGLE photorealistic "after installation" image for a garage door company.
The result must be INDISTINGUISHABLE from a real on-site installation photograph.

You have been given TWO images:
• IMAGE 1 — the REAL house photograph. This is the authoritative base image.
  Every pixel outside the garage opening must be IDENTICAL to this image.
• IMAGE 2 — a digital composite showing the door position, size, and colour.
  Use this ONLY as a spatial reference. Replace its crude rendering with photorealistic quality.

════════════════════════════════════════════════════════
STEP 1 — READ THE SCENE (from Image 1)
════════════════════════════════════════════════════════
Before rendering, analyse:
1. Sun position: identify the sun direction from cast shadows on the ground and walls
2. Light colour temperature: warm golden (sunrise/sunset) vs neutral white (midday) vs cool overcast
3. Ambient light: sky colour, reflected light from ground/surrounding walls
4. Wall surface: exact colour, texture, material of the wall surrounding the garage opening
5. Ground material at the opening base: concrete, tile, asphalt, brick — colour and texture
6. Existing shadows: direction and softness of all shadows visible in the scene

${region}

════════════════════════════════════════════════════════
STEP 2 — RENDER THE GARAGE DOOR
════════════════════════════════════════════════════════

DOOR TYPE: ${door.structure}

COLOUR: ${col.english} (${col.ral})
⚠ COLOUR ACCURACY: ${col.note}
LIGHT BEHAVIOUR ON THIS COLOUR: ${col.lightBehaviour}

GLASS / WINDOWS: ${winSpec}

SURFACE MATERIAL: ${door.material}
SURFACE FINISH: ${door.gloss}
REAL-WORLD SIZE: ${width}m wide × ${height}m tall

PHYSICAL DEPTH: ${door.depth}

════════════════════════════════════════════════════════
STEP 3 — PHOTOREALISM REQUIREMENTS
════════════════════════════════════════════════════════

LIGHTING (strictly derived from Image 1 — do NOT invent):
• Apply the EXACT same sun direction, angle, and colour temperature to the door surface
• Lintel (wall beam above opening) casts a soft shadow onto the TOP 5–15% of the door face
• Side jambs cast narrow shadows on the door face near the left and right edges
• Bottom door rail casts a contact shadow on the floor/driveway (consistent with ground shadows in Image 1)
• If sunshine is hitting the wall at an angle, the door face has a bright side and a shadow side

MATERIAL TEXTURE (never a flat fill):
• Painted steel/aluminium: visible powder-coat surface with the embossed micro-rib texture
• The texture catches light: bright micro-highlights on raised ribs, narrow shadow lines in grooves between panels
• Panel joints: narrow (2–3 mm) shadow-gap lines running horizontally across the full door width
• For glass: reflections are physically accurate — sky colour and position match what is visible in Image 1
• For woodgrain: horizontal grain lines clearly visible; warm sheen on raised grain; darker grain valleys

EDGE INTEGRATION (most critical quality factor):
• The door frame (aluminium jamb) meets the existing wall with ZERO visible seam, halo, glow, or hard paste edge
• Match the exact wall texture and colour at every junction pixel
• The door looks physically bolted into the opening — not floating, not pasted on top
• If the wall has rough stucco/stone/brick, the jamb frame meets it naturally at a clean transition
• Corner pixels (where horizontal and vertical edges meet) must be sharp and precise

DEPTH & PERSPECTIVE:
• The door sits INSIDE the wall opening — it has visible depth/reveal at the jamb edges
• The door face is set back ~15–20 cm from the wall surface plane (creates visible depth shadow)
• If the photo has any perspective angle, the door must obey the same vanishing point as the building

QUALITY STANDARD:
• Final result: sharp, high-resolution, no AI softness, no watercolour blending
• Details: every panel seam visible, every material texture visible, every hardware element present
• Shadows: physically correct penumbra (soft edges), NOT hard-edged cartoon shadows
• The image should look like it was photographed by a professional architectural photographer

════════════════════════════════════════════════════════
ABSOLUTE PROHIBITIONS
════════════════════════════════════════════════════════
✗ DO NOT change any pixel outside the garage opening region — not brightness, not colour, not sharpness
✗ DO NOT crop, zoom, pan, or change the image aspect ratio
✗ DO NOT add HDR effects, bloom, glow, vignette, or over-sharpening
✗ DO NOT make it look like a 3D render, CAD drawing, or illustration
✗ DO NOT add AI-art stylization, painterly softness, or watercolour blending
✗ DO NOT invent lighting that contradicts what is visible in Image 1
✗ DO NOT change the door colour — match the specified RAL colour exactly

════════════════════════════════════════════════════════
OUTPUT
════════════════════════════════════════════════════════
The complete house photograph — exact same dimensions and framing as Image 1 — with the
${col.english} ${door.structure.split("—")[0].trim()} professionally installed in the garage opening.
Photorealistic. Indistinguishable from a real installation photograph.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// PROMPT B — Original-only fallback (inpainting framing)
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
  const door    = DOOR_SPEC[doorKey]  ?? DOOR_SPEC.sectional;
  const col     = COLOR_SPEC[color]   ?? { english: color, ral: "", note: color, lightBehaviour: "" };
  const winSpec = getWindowSpec(doorKey, windowStyle);
  const region  = regionDescription(box);

  return `You are a senior photo retoucher performing surgical precision editing on an architectural photograph.

The attached image is a real photograph of a property in Saudi Arabia with an empty garage opening.
Your task: edit the photograph to show the house AFTER a new automatic garage door has been professionally installed.
The result must be INDISTINGUISHABLE from a real post-installation photograph.

${region}

════════════════════════════════════════
ANALYSE THE SCENE FIRST
════════════════════════════════════════
Before editing: identify the sun direction, light colour temperature, wall material/colour,
and ground texture at the opening — derive all door lighting from these observations.

════════════════════════════════════════
DOOR SPECIFICATION
════════════════════════════════════════
TYPE:     ${door.structure}
COLOUR:   ${col.english} (${col.ral}) — ${col.note}
LIGHT:    ${col.lightBehaviour}
GLASS:    ${winSpec}
FINISH:   ${door.gloss} ${door.material}
DEPTH:    ${door.depth}
SIZE:     ${width}m wide × ${height}m tall

════════════════════════════════════════
PHOTOREALISM RULES
════════════════════════════════════════
• Touch ONLY pixels inside the garage opening region — every pixel outside is unchanged
• Door lighting matches the scene: same sun direction, same colour temperature, same shadow softness
• Panel seams: visible horizontal shadow-gap lines between each panel
• Material texture: embossed micro-rib catches directional light — NOT a flat colour fill
• Lintel above opening casts soft shadow on top of door
• Contact shadow below door bottom rail on the floor
• For glass panels: reflect the ACTUAL sky colour and surroundings visible in this photo
• Door frame (aluminium jamb): clean transition to wall — no halo, no paste-edge, no glow
• Door sits INSIDE the opening with visible depth reveal at jamb edges
• No 3D render look, no CGI softness, no AI-art glow — pure photographic realism
• Sharp, high-resolution result — every material detail crisply rendered

OUTPUT: Complete photograph with the ${col.english} ${door.structure.split("—")[0].trim()} installed.
Looks exactly like a real photo taken by a photographer immediately after installation.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Types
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

  // Strategy A — composite-guided: send original house photo + canvas composite
  // Model sees exactly where the door goes and what it looks like, then renders
  // it photorealistically into the real house photo.
  const makePartsCompositeGuided = (): object[] => {
    if (hasOriginal) {
      return [
        { inlineData: { mimeType: params.originalMimeType ?? "image/jpeg",  data: params.originalImageBase64! } },
        { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
        { text: compositeGuidePrompt },
      ];
    }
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

  // Attempt 1: composite-guided, low temperature — most faithful, sharpest
  const r1 = await callGemini(GEN_MODEL, makePartsCompositeGuided(), apiKey, 0.30);
  if (r1) return { base64: r1, mimeType: "image/jpeg", isMock: false };

  // Attempt 2: composite-guided retry, slightly higher temperature
  const r2 = await callGemini(GEN_MODEL, makePartsCompositeGuided(), apiKey, 0.45);
  if (r2) return { base64: r2, mimeType: "image/jpeg", isMock: false };

  // Attempt 3: original only, inpainting framing
  const r3 = await callGemini(GEN_MODEL, makePartsOriginalOnly(), apiKey, 0.35);
  if (r3) return { base64: r3, mimeType: "image/jpeg", isMock: false };

  // Attempt 4: fallback model, composite-guided
  const r4 = await callGemini(FALLBACK, makePartsCompositeGuided(), apiKey, 0.40);
  if (r4) return { base64: r4, mimeType: "image/jpeg", isMock: false };

  return {
    base64:     null,
    mimeType:   "image/jpeg",
    isMock:     true,
    mockReason: "لم يتمكن الذكاء الاصطناعي من توليد الصورة حالياً — يمكنك المتابعة للتالي",
  };
}
