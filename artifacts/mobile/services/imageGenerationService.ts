/**
 * Photorealistic garage door installation preview — Albarak Doors
 *
 * v4 — Color fidelity + true inpainting
 *
 * Root fixes:
 *   1. COLOR OVERRIDE BUG: Color is now stated 4× in the prompt and
 *      placed at the very top as the first hard constraint. Gemini
 *      was "interpreting" scene lighting and changing the door color.
 *
 *   2. OVERLAY BUG: Single-image inpainting is still primary.
 *      Composite-guided is fallback only, with explicit prohibition
 *      against blending/overlaying the second image.
 *
 * Cascade:
 *   1. Original house photo only  @ 0.15 — color-locked inpainting
 *   2. Original house photo only  @ 0.25 — slight variation
 *   3. Original + composite       @ 0.25 — composite as position ref
 *   4. Original + composite       @ 0.40 — wider variation
 *   5. Fallback model, original   @ 0.30 — last resort
 */

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string | null {
  return process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Door structural descriptions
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
      "4–5 horizontal steel panels stacked vertically (each panel ~45–55 cm tall). " +
      "Visible horizontal seam lines between panels with 2–3 mm shadow grooves. " +
      "Door travels upward on vertical side-wall tracks then folds along ceiling tracks. " +
      "The door occupies the opening's interior depth — it sits INSIDE the wall opening, not on its face. " +
      "Four-sided aluminium jamb frame (60–80 mm wide) borders the opening at the wall face.",
    material:
      "hot-dip galvanised steel with powder-coat. " +
      "Subtle embossed horizontal micro-rib texture (1–2 mm relief) across each panel's full width.",
    finish: "satin powder-coat (10–20% gloss) — NOT flat matte, NOT glossy mirror",
    depth: "Panel face recessed 15–20 cm inside the wall opening — visible depth reveal at all 4 jamb edges",
    hardware:
      "torsion spring bar above topmost panel; vertical guide tracks on each side wall; " +
      "small lift handle at centre-bottom of lowest panel; black EPDM rubber weatherseal at floor",
  },
  panorama: {
    oneLiner: "panoramic aluminium and full-glass sectional door",
    structure:
      "3–4 horizontal sections, each framed by anodised aluminium rails (≤40 mm wide). " +
      "Each section filled ENTIRELY with tempered glass from rail to rail — " +
      "glass area ≥85% of total door face. " +
      "Door opens overhead on ceiling-mounted tracks.",
    material: "6063-T5 anodised aluminium rails with 10 mm structural tempered clear glass. Glass edges sealed with black structural silicone.",
    finish:
      "Rails: semi-gloss anodised metal (30–40% reflectance). " +
      "Glass panes: act as mirrors — reflect the actual sky colour, driveway, and surrounding walls from the photograph. NOT a generic blue gradient.",
    depth: "Slim frame near the wall face. Interior garage faintly visible through the glass.",
    hardware: "ceiling tracks with roller carriages; bottom rail rubber seal; concealed motorised operator",
  },
  roll: {
    oneLiner: "roll-up door",
    structure:
      "22–28 narrow horizontal interlocking aluminium slats (65–80 mm tall each). " +
      "Slats coil into a cylindrical drum housing box (~200–250 mm tall) directly above the opening. " +
      "NO side tracks — only two slim U-profile channel guides at each side of the opening. " +
      "All slats SOLID — no glass. Bottom slat has black rubber floor seal.",
    material: "roll-formed galvanised steel or extruded aluminium slats with factory powder-coat. Slight rounded convex profile per slat.",
    finish: "satin to low-gloss (10–25%). Narrow shadow lines at interlocking joints.",
    depth: "Slats flush with or slightly inside opening. Drum housing box protrudes 50–80 mm above the opening.",
    hardware: "drum housing box; side channel guides; rubber bottom seal bar",
  },
  sliding: {
    oneLiner: "sliding gate",
    structure:
      "Two solid rectangular gate panels sliding horizontally from centre outward. " +
      "Each panel covers half the opening width, sliding on a galvanised floor rail and overhead guide track. " +
      "Panels meet flush at centre when closed. Welded square-section steel tubing framework (50×50 mm) with 1.5–2 mm steel sheet infill.",
    material: "welded steel tubing with steel sheet infill, factory powder-coat.",
    finish: "satin (15–25% gloss)",
    depth: "Gate panels ~60–80 mm thick. Floor rail +30 mm at ground level. Gate stands proud of opening threshold ~80–100 mm.",
    hardware: "galvanised floor rail; overhead guide channel; motorised sliding operator on one side",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Colour — hex + RAL + explicit override instructions
// ─────────────────────────────────────────────────────────────────────────────

const COLOR_SPEC: Record<string, {
  english: string; arabicName: string; ral: string; hex: string;
  mandatory: string; lightBehaviour: string;
}> = {
  أبيض: {
    english: "Pure White", arabicName: "أبيض", ral: "RAL 9016", hex: "#F4F4F4",
    mandatory:
      "THE DOOR MUST BE WHITE — Pure White (RAL 9016, hex #F4F4F4). " +
      "This is a bright, clean, unmistakably WHITE door. " +
      "NOT grey, NOT cream, NOT off-white, NOT beige. WHITE. " +
      "Even in shadow areas the door must look white, not dark. " +
      "Shadows on white appear as light grey, never dark grey or black.",
    lightBehaviour:
      "Lit face: bright white. Shadowed areas: light grey (never dark). " +
      "Panel groove lines: very light grey shadow lines on white background.",
  },
  بيج: {
    english: "Sandy Beige", arabicName: "بيج", ral: "RAL 1001", hex: "#C7A882",
    mandatory:
      "THE DOOR MUST BE BEIGE — Sandy Beige (RAL 1001, hex #C7A882). " +
      "Warm sandy desert beige, like warm dune sand. " +
      "NOT white, NOT cream, NOT yellow, NOT brown. BEIGE.",
    lightBehaviour: "Lit face: warm sandy beige. Shadows: darker warm tan-brown. Highlights: slightly lighter warm sand.",
  },
  رمادي: {
    english: "Window Grey", arabicName: "رمادي", ral: "RAL 7040", hex: "#9DA3A8",
    mandatory:
      "THE DOOR MUST BE GREY — Window Grey (RAL 7040, hex #9DA3A8). " +
      "Medium cool grey. NOT dark grey, NOT charcoal, NOT silver, NOT white. " +
      "Clearly and unmistakably a medium grey door.",
    lightBehaviour: "Lit face: cool medium grey. Shadows: darker cool grey. Highlights: slightly lighter blue-grey.",
  },
  أسود: {
    english: "Jet Black", arabicName: "أسود", ral: "RAL 9005", hex: "#0D0D0D",
    mandatory:
      "THE DOOR MUST BE BLACK — Jet Black (RAL 9005, hex #0D0D0D). " +
      "A deep, unmistakably black door. " +
      "Even the lit face should appear very dark, near-black. " +
      "Only the sharpest specular highlights on the panel rib edges show any lightness. " +
      "NOT dark grey, NOT charcoal, NOT navy. BLACK.",
    lightBehaviour:
      "Lit face: very dark, near-black — only tiny specular highlights on rib edges. " +
      "Shadow areas: essentially pure black with zero detail.",
  },
  خشبي: {
    english: "Natural Woodgrain", arabicName: "خشبي", ral: "woodgrain foil wrap", hex: "#8C6030",
    mandatory:
      "THE DOOR MUST HAVE A WOODGRAIN FINISH — Natural oak or walnut woodgrain foil wrap (hex ~#8C6030). " +
      "Clearly visible horizontal grain lines across each panel. Warm brown base colour. " +
      "NOT painted steel, NOT solid brown. Realistic woodgrain texture.",
    lightBehaviour:
      "Warm brown base with visible horizontal grain lines. Slight sheen on raised grain ridges. Darker grain valleys.",
  },
  ذهبي: {
    english: "Champagne Gold", arabicName: "ذهبي", ral: "RAL 1036", hex: "#C4A030",
    mandatory:
      "THE DOOR MUST BE CHAMPAGNE GOLD — (RAL 1036, hex #C4A030). " +
      "Warm metallic champagne gold, like brushed anodised aluminium with a gold tint. " +
      "NOT yellow, NOT orange, NOT bright gold. Champagne gold — warm and slightly metallic.",
    lightBehaviour: "Warm gold highlights in direct light. Mid-range warm amber in shade. Gold undertone even in shadow.",
  },
  فضي: {
    english: "Brushed Silver", arabicName: "فضي", ral: "brushed aluminium", hex: "#B0BEC5",
    mandatory:
      "THE DOOR MUST BE SILVER — Brushed Silver (hex #B0BEC5). " +
      "Cool metallic brushed aluminium appearance. Directional brush texture visible. " +
      "NOT chrome, NOT mirror-bright, NOT white, NOT grey-painted. Brushed silver metallic.",
    lightBehaviour: "Bright cool silver highlights perpendicular to brush direction. Mid-grey at other angles.",
  },
  أزرق: {
    english: "Deep Navy Blue", arabicName: "أزرق", ral: "RAL 5011", hex: "#142A4F",
    mandatory:
      "THE DOOR MUST BE NAVY BLUE — Deep Navy Blue (RAL 5011, hex #142A4F). " +
      "Very dark, rich, deep navy blue — almost black-blue. " +
      "NOT sky blue, NOT medium blue, NOT bright blue, NOT black. DARK NAVY BLUE.",
    lightBehaviour: "Very dark blue-black base. Subtle blue specular highlight at direct reflection angle only. Near-black shadow areas.",
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Glass / window spec
// ─────────────────────────────────────────────────────────────────────────────

function getWindowSpec(doorKey: string, windowStyle: string): string {
  if (doorKey === "panorama") {
    return (
      "FULL GLASS (mandatory — defining feature of panorama): every section is entirely glass, reflecting " +
      "the actual sky colour, driveway surface, and surrounding walls from the photograph."
    );
  }
  if (doorKey === "roll" || doorKey === "sliding") {
    return "SOLID ONLY — absolutely no glass, no cutouts, no windows anywhere on the door.";
  }
  const map: Record<string, string> = {
    "مسطر":
      "ONE ROW of narrow windows in the TOP PANEL ONLY — 4 horizontal panes (~80 mm tall × 350 mm wide each). " +
      "All other panels below are 100% solid (no glass at all).",
    "زجاج بانوراما":
      "LARGE GLASS in top 2 panels — each ~70% glass with aluminium dividers. Bottom panels solid steel.",
    "صلب بدون نوافذ":
      "COMPLETELY SOLID — every panel is 100% solid steel. Zero glass, zero windows, zero cutouts.",
  };
  return map[windowStyle] ?? "solid steel panels — no glass";
}

// ─────────────────────────────────────────────────────────────────────────────
// Opening location description
// ─────────────────────────────────────────────────────────────────────────────

function openingDescription(
  box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined
): string {
  if (!box) {
    return (
      "OPENING LOCATION: the rectangular garage void/cavity in the building facade. " +
      "Typically centred or slightly off-centre, in the lower portion of the building front."
    );
  }
  const x1 = Math.round(box.xPct * 100);
  const y1 = Math.round(box.yPct * 100);
  const x2 = Math.round((box.xPct + box.wPct) * 100);
  const y2 = Math.round((box.yPct + box.hPct) * 100);
  return (
    `OPENING LOCATION (computer-vision measured):\n` +
    `  Horizontal: from ${x1}% to ${x2}% across the image\n` +
    `  Vertical:   from ${y1}% to ${y2}% down the image\n` +
    `  This is the dark rectangular void/cavity in the wall — the empty garage opening.\n` +
    `  ⚠ Edit ONLY pixels inside this region. Every pixel outside is preserved exactly.`
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// INPAINTING PROMPT — Primary strategy (single image)
//
// Color is stated 4 times and is the FIRST constraint.
// The model is framed as a pixel editor, not an image compositor.
// ─────────────────────────────────────────────────────────────────────────────

function buildInpaintingPrompt(opts: {
  doorKey: string; color: string; windowStyle: string;
  width: number; height: number;
  box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined;
}): string {
  const { doorKey, color, windowStyle, width, height, box } = opts;
  const door = DOOR_SPEC[doorKey] ?? DOOR_SPEC.sectional;
  const col  = COLOR_SPEC[color] ?? {
    english: color, arabicName: color, ral: "", hex: "#888",
    mandatory: `THE DOOR MUST BE ${color.toUpperCase()} coloured.`,
    lightBehaviour: "",
  };
  const win     = getWindowSpec(doorKey, windowStyle);
  const opening = openingDescription(box);

  return `You are performing SURGICAL PIXEL EDITING on a real architectural photograph.
You are a master photo retoucher — NOT an image compositor. You do NOT blend images. You EDIT pixels directly.

The photograph shows a building in Saudi Arabia with an empty garage opening.
Your task: edit this photograph so it shows the building after a new garage door has been professionally installed.
The result must be indistinguishable from a real on-site photo taken after installation.

╔═════════════════════════════════════════════════════════╗
║  ⚠  MANDATORY COLOUR — READ THIS FIRST                 ║
╠═════════════════════════════════════════════════════════╣
║  ${col.mandatory.padEnd(55)}  ║
╚═════════════════════════════════════════════════════════╝

THE DOOR COLOUR IS: ${col.english.toUpperCase()} (${col.ral}) — ${col.hex}
This colour CANNOT be changed by lighting, scene adaptation, or any other factor.
The dominant colour of every panel on this door must be ${col.english.toUpperCase()}.
Shadows on this door make it slightly darker ${col.english}. They do NOT change its colour to something else.

${opening}

════════════════════════════════════════
DOOR SPECIFICATION — RENDER EXACTLY AS WRITTEN
════════════════════════════════════════

TYPE: ${door.oneLiner}
STRUCTURE: ${door.structure}
MATERIAL: ${door.material}
FINISH: ${door.finish}
DEPTH IN WALL: ${door.depth}
HARDWARE: ${door.hardware}
REAL SIZE: ${width} m wide × ${height} m tall

COLOUR (repeated for emphasis): ${col.english} — ${col.hex}
${col.mandatory}

GLASS / WINDOWS: ${win}

════════════════════════════════════════
SCENE ANALYSIS (read BEFORE editing)
════════════════════════════════════════
Study the photograph:
• Identify sun direction from shadow angles on the ground and walls
• Identify light colour temperature (warm / neutral / cool)
• Read the wall colour and texture at the opening edges
• Read the ground surface at the opening base
• Note camera angle (straight-on or slightly angled)

════════════════════════════════════════
PHOTOREALISM RULES
════════════════════════════════════════

LIGHTING (derived from scene — does NOT change the door colour):
• Apply the same sun direction to the door surface — creating lit face and shadow face
• Wall lintel (header above opening) casts a soft shadow on the TOP 8–15% of the door face
• Side jamb reveals cast narrow shadows on left and right edges of the door face
• Contact shadow on the floor below the bottom seal — consistent with existing ground shadows
• Lit areas show the door colour slightly brighter; shadow areas show it slightly darker
• The door colour ${col.english} must be clearly identifiable in both lit AND shadow regions

MATERIAL TEXTURE:
• Horizontal panel seam lines (2–3 mm shadow grooves) clearly visible across the full width
• Embossed micro-rib surface texture on each panel — micro-highlights and shadow lines
• For glass panels: reflect the ACTUAL sky colour and surroundings from this photograph
• NEVER render any panel as a flat solid fill — texture must be visible

DEPTH AND PERSPECTIVE:
• Door sits 15–20 cm INSIDE the wall opening — visible depth reveal at jamb edges
• Door face obeys the same perspective/vanishing point as the building
• The door is INSIDE the opening — NOT floating on the wall surface

EDGE INTEGRATION:
• Aluminium jamb frame meets wall with zero seam, halo, or paste edge
• Frame-to-wall junction matches the exact wall colour and texture
• Door looks physically bolted into the building structure

PHOTOGRAPHY MATCH:
• Match the photo's grain, sharpness, and depth of field characteristics
• No added HDR, bloom, glow, vignette, or AI-art softening
• Same lens characteristics as the original photo

════════════════════════════════════════
ABSOLUTE PROHIBITIONS
════════════════════════════════════════
✗ Do NOT change the door colour — it must be ${col.english} (${col.hex})
✗ Do NOT change any pixel outside the garage opening
✗ Do NOT render the door as a CGI image, 3D render, or illustration
✗ Do NOT make the door appear pasted on the wall surface — it must be inside the opening
✗ Do NOT add lighting effects that change the apparent door colour to something else
✗ Do NOT add HDR, bloom, glow, vignette, or AI-art stylization
✗ Do NOT change the crop, framing, or white balance of the photograph

════════════════════════════════════════
FINAL VERIFICATION BEFORE OUTPUTTING
════════════════════════════════════════
Before producing the output, verify:
✓ Is the door colour ${col.english} (${col.hex})? The dominant door surface must be ${col.english}.
✓ Is it a ${door.oneLiner}? Structure and hardware match specification.
✓ Are panel seam lines and surface texture visible?
✓ Does the door sit INSIDE the opening with visible depth at the jamb edges?
✓ Is every pixel outside the opening unchanged?

OUTPUT: The photograph with the ${col.english} ${door.oneLiner} installed — photorealistic, indistinguishable from a real installation photo.`;
}

// ─────────────────────────────────────────────────────────────────────────────
// COMPOSITE-GUIDED PROMPT — Fallback only
// ─────────────────────────────────────────────────────────────────────────────

function buildCompositeGuidedPrompt(opts: {
  doorKey: string; color: string; windowStyle: string;
  width: number; height: number;
  box: { xPct: number; yPct: number; wPct: number; hPct: number } | null | undefined;
}): string {
  const { doorKey, color, windowStyle, width, height, box } = opts;
  const door = DOOR_SPEC[doorKey] ?? DOOR_SPEC.sectional;
  const col  = COLOR_SPEC[color] ?? {
    english: color, arabicName: color, ral: "", hex: "#888",
    mandatory: `THE DOOR MUST BE ${color.toUpperCase()} coloured.`,
    lightBehaviour: "",
  };
  const win     = getWindowSpec(doorKey, windowStyle);
  const opening = openingDescription(box);

  return `You are performing SURGICAL PIXEL EDITING on a real architectural photograph.

You have been given TWO images:
• IMAGE 1 — the REAL house photograph. This is the base — every pixel outside the garage opening must be preserved exactly.
• IMAGE 2 — a position/colour reference composite. Use it ONLY to understand WHERE the door should be placed and WHAT TYPE it is. Do NOT copy pixels from IMAGE 2. Do NOT blend IMAGE 2 onto IMAGE 1. Render the door photorealistically from scratch using IMAGE 1 as the lighting reference.

╔═════════════════════════════════════════════════════════╗
║  ⚠  MANDATORY COLOUR — READ THIS FIRST                 ║
╠═════════════════════════════════════════════════════════╣
║  ${col.mandatory.padEnd(55)}  ║
╚═════════════════════════════════════════════════════════╝

THE DOOR COLOUR IS: ${col.english.toUpperCase()} (${col.ral}) — ${col.hex}
This colour is MANDATORY. The lighting of the scene does NOT override it.
Every panel on this door must be ${col.english.toUpperCase()} — shadows make it slightly darker ${col.english}, not a different colour.

${opening}

DOOR SPECIFICATION:
Type: ${door.oneLiner}
Structure: ${door.structure}
Material: ${door.material}
Finish: ${door.finish}
Depth: ${door.depth}
Colour: ${col.english} (${col.ral} — ${col.hex}) — MANDATORY, cannot be overridden
Windows: ${win}
Size: ${width}m × ${height}m

PHOTOREALISM RULES:
• Door sits INSIDE the wall opening (15–20 cm deep reveal at jamb edges), not on the surface
• Lighting derived from IMAGE 1 (sun direction, colour temperature) — applied to the ${col.english} surface
• Panel seam grooves and micro-rib texture clearly visible on the ${col.english} surface
• For glass: reflects actual sky/surroundings from IMAGE 1
• Jamb frame meets wall with zero seam or halo
• No CGI look, no 3D render, no illustration — photographic realism only

PROHIBITIONS:
✗ Do NOT change the door colour from ${col.english} (${col.hex})
✗ Do NOT blend, fade, or composite IMAGE 2 onto IMAGE 1
✗ Do NOT change any pixel outside the garage opening
✗ Do NOT produce CGI, rendered, or illustration-style output

FINAL CHECK: The door dominant colour must be ${col.english} (${col.hex}). If it is not, the output is WRONG.

OUTPUT: IMAGE 1 with the ${col.english} ${door.oneLiner} installed — photorealistic.`;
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

  // Strategy A: single image inpainting — no overlay artifact, color-locked
  const partsOriginalOnly = (): object[] => {
    const img = hasOriginal
      ? { mimeType: params.originalMimeType ?? "image/jpeg", data: params.originalImageBase64! }
      : { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 };
    return [{ inlineData: img }, { text: inpaintPrompt }];
  };

  // Strategy B: composite-guided fallback — position reference only, color-locked
  const partsCompositeGuided = (): object[] => {
    if (hasOriginal) {
      return [
        { inlineData: { mimeType: params.originalMimeType ?? "image/jpeg",  data: params.originalImageBase64! } },
        { inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } },
        { text: compositePrompt },
      ];
    }
    return [{ inlineData: { mimeType: params.compositeMimeType ?? "image/jpeg", data: params.compositeBase64 } }, { text: inpaintPrompt }];
  };

  // Attempt 1: inpainting @ 0.15 — lowest temperature = most faithful to color spec
  const r1 = await callGemini(GEN_MODEL, partsOriginalOnly(), apiKey, 0.15);
  if (r1) return { base64: r1, mimeType: "image/jpeg", isMock: false };

  // Attempt 2: inpainting @ 0.25 — slight variation
  const r2 = await callGemini(GEN_MODEL, partsOriginalOnly(), apiKey, 0.25);
  if (r2) return { base64: r2, mimeType: "image/jpeg", isMock: false };

  // Attempt 3: composite-guided @ 0.25 — gives positional reference
  const r3 = await callGemini(GEN_MODEL, partsCompositeGuided(), apiKey, 0.25);
  if (r3) return { base64: r3, mimeType: "image/jpeg", isMock: false };

  // Attempt 4: composite-guided @ 0.40 — wider variation
  const r4 = await callGemini(GEN_MODEL, partsCompositeGuided(), apiKey, 0.40);
  if (r4) return { base64: r4, mimeType: "image/jpeg", isMock: false };

  // Attempt 5: fallback model
  const r5 = await callGemini(FALLBACK, partsOriginalOnly(), apiKey, 0.30);
  if (r5) return { base64: r5, mimeType: "image/jpeg", isMock: false };

  return {
    base64:     null,
    mimeType:   "image/jpeg",
    isMock:     true,
    mockReason: "لم يتمكن الذكاء الاصطناعي من توليد الصورة حالياً — يمكنك المتابعة للتالي",
  };
}
