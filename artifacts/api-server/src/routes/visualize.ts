import { Router } from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";

const router = Router();

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

const ASSETS_DIR = path.resolve(__dirname, "../../mobile/assets/images");

const DOOR_IMAGE_MAP: Record<string, string> = {
  sectional: "sectional_door.png",
  panorama:  "panorama_door.png",
  roll:      "hero_door.png",
  sliding:   "hero_door.png",
};

const DOOR_LABELS: Record<string, string> = {
  sectional: "sectional garage door (horizontal panels that fold upward on overhead tracks)",
  panorama:  "panoramic sectional garage door (full-width aluminum-framed glass sections)",
  roll:      "roll-up garage door (steel or aluminum slats that coil upward)",
  sliding:   "sliding gate (two vertical panels that slide horizontally on a rail)",
};

const COLOR_LABELS: Record<string, string> = {
  أبيض: "pure white",
  بيج:  "warm beige/sand",
  رمادي:"medium grey",
  أسود: "matte black",
  خشبي: "natural wood-grain brown",
  ذهبي: "metallic gold/champagne",
  فضي:  "brushed silver/aluminium",
  أزرق: "dark navy blue",
};

function readDoorImageBase64(doorKey: string): { data: string; mimeType: string } | null {
  const filename = DOOR_IMAGE_MAP[doorKey];
  if (!filename) return null;
  const filePath = path.join(ASSETS_DIR, filename);
  try {
    const buf = fs.readFileSync(filePath);
    return { data: buf.toString("base64"), mimeType: "image/png" };
  } catch {
    return null;
  }
}

function buildPrompt(opts: {
  doorKey:      string;
  doorType:     string;
  color:        string;
  windowStyle?: string;
  width?:       number;
  height?:      number;
  hasComposite: boolean;
  hasDoorRef:   boolean;
}): string {
  const { doorKey, doorType, color, windowStyle, width, height, hasComposite, hasDoorRef } = opts;

  const doorLabel = DOOR_LABELS[doorKey] ?? doorType;
  const colorLabel = COLOR_LABELS[color] ?? color;

  if (hasComposite) {
    // Primary strategy: composite already has the door placed — enhance realism
    return `You are a world-class architectural visualization AI specializing in photorealistic image enhancement.

You have been given ${hasDoorRef ? "THREE" : "TWO"} images:
  IMAGE 1 — The original house photo (no new door yet).
  IMAGE 2 — A composite preview with the new garage door already placed in the opening.
${hasDoorRef ? "  IMAGE 3 — The catalog reference photo of the exact garage door model." : ""}

YOUR TASK: Produce a single final image that looks like a real photograph of the house AFTER the new garage door has been physically installed.

DOOR SPECIFICATIONS (must be preserved exactly):
  • Type: ${doorLabel}
  • Color: ${colorLabel}
${windowStyle && !["بدون نوافذ","solid"].includes(windowStyle) ? `  • Window style: ${windowStyle}` : "  • No windows (solid panel)"}
${width  ? `  • Width: ~${width}m` : ""}
${height ? `  • Height: ~${height}m` : ""}

STEP 1 — DOOR IDENTITY (non-negotiable):
  - The garage door in your output MUST be a ${doorLabel}.
  - The color MUST be ${colorLabel}.
  - Do NOT substitute a different door style, brand, or design.
  - Use IMAGE 2 as your guide for the door's exact position, size, and boundary in the frame.
${hasDoorRef ? "  - Cross-reference IMAGE 3 for the door's panel design, texture, and structural details." : ""}

STEP 2 — PHOTOREALISM ENHANCEMENT:
  - The door surface must have realistic material properties: metallic sheen for steel/aluminium, wood texture for timber finishes.
  - Match the scene's light direction exactly. If sunlight comes from the left, the left face of the door panels is brighter; the right side is in slight shadow.
  - Add subtle specular highlights along panel ridges and frame edges consistent with the light source.
  - Apply ambient occlusion darkening at the top edge (where door meets the header), at the side jambs, and inside panel seams.
  - Cast a soft contact shadow at the bottom of the door onto the driveway/floor.
  - If the door has a metallic or semi-gloss finish, add faint sky/environment reflections on the door surface.
  - Match the noise/grain level of the surrounding photo at the door boundary for seamless integration.
  - The door should look like it has real depth, weight, and material — not a flat overlay or digital sticker.

STEP 3 — EDGE INTEGRATION:
  - Blend the door edges naturally into the existing door frame in the house photo — no hard cut lines, no white borders, no composite seam.
  - The existing door frame/trim visible around the opening must remain intact.
  - Maintain perspective: if the house is viewed at a slight angle, door panels must recede with matching foreshortening.

STEP 4 — PRESERVE EVERYTHING ELSE (critical):
  - Every pixel OUTSIDE the garage door opening must remain 100% identical to IMAGE 1.
  - Walls, facade, roof, windows, driveway, landscaping, sky, cars — completely untouched.
  - Do NOT alter brightness, contrast, saturation, or colors anywhere outside the door area.
  - Do NOT generate a new background or add/remove any elements.

OUTPUT: Return the complete house photo (same dimensions, same framing as IMAGE 1) with only the garage door area replaced, making it indistinguishable from a real installation photograph taken by a professional camera.`;
  }

  // Fallback strategy (no composite): direct inpainting from house photo
  return `You are a professional architectural photo-retouching AI specializing in photorealistic garage door visualization.

TASK: Replace the existing garage door (or empty opening) in the house photo with a new door, rendered photorealistically.
${hasDoorRef ? "The second image is the catalog reference for the exact door model — match its panel design, structure, and texture precisely." : ""}

TARGET DOOR SPECIFICATIONS:
  • Type: ${doorLabel}
  • Color: ${colorLabel}
${windowStyle && !["بدون نوافذ","solid"].includes(windowStyle) ? `  • Window style: ${windowStyle}` : "  • No windows (solid panel)"}
${width  ? `  • Width: ~${width}m` : ""}
${height ? `  • Height: ~${height}m` : ""}

DOOR IDENTITY RULES (non-negotiable):
  - The output door MUST be a ${doorLabel}. Do NOT use any other door style.
  - The color MUST be ${colorLabel}. Do NOT use grey, beige, or white as a default.
  - Apply the exact panel count, spacing, and design that matches the door type.

STEP 1 — SCENE ANALYSIS:
  - Locate the exact garage door opening and its corner coordinates.
  - Determine vanishing points and perspective lines of the house facade.
  - Analyze the primary light source direction, intensity, and color temperature.

STEP 2 — DOOR PLACEMENT:
  - Fill the garage opening precisely with the ${doorLabel} in ${colorLabel} color.
  - The door must follow the perspective geometry exactly — match foreshortening and vanishing lines.
  - No gaps, overlaps, or misalignment between door and existing frame.

STEP 3 — LIGHTING & MATERIAL REALISM:
  - Apply scene-accurate lighting: same direction, intensity, and color temperature.
  - Specular highlights on panel ridges consistent with light source.
  - Ambient occlusion at header, side jambs, and panel seams.
  - Contact shadow at door base onto driveway.
  - If metallic finish: faint sky/environment reflections on door surface.

STEP 4 — SEAMLESS EDGE INTEGRATION:
  - Blend door edges into the existing frame with no hard lines or composite seam.
  - Match surrounding photo sharpness and grain at boundaries.

STEP 5 — PRESERVATION (critical):
  - Every pixel outside the garage opening: 100% unchanged.
  - Walls, roof, windows, driveway, sky, landscaping — completely untouched.

OUTPUT: The full house photo with only the garage door area replaced. Must be photorealistic and indistinguishable from a real installation photograph.`;
}

router.post("/visualize", async (req: Request, res: Response) => {
  const apiKey = process.env["EXPO_PUBLIC_GEMINI_API_KEY"];
  if (!apiKey) {
    res.status(500).json({ error: "مفتاح Gemini API غير مضبوط على السيرفر" });
    return;
  }

  const {
    propertyBase64,
    propertyMimeType,
    compositeBase64,
    compositeMimeType,
    doorKey,
    doorType,
    color,
    windowStyle,
    width,
    height,
  } = req.body as {
    propertyBase64?:   string;
    propertyMimeType?: string;
    compositeBase64?:  string;
    compositeMimeType?: string;
    doorKey?:          string;
    doorType?:         string;
    color?:            string;
    windowStyle?:      string;
    width?:            number;
    height?:           number;
  };

  if (!doorType || !color) {
    res.status(400).json({ error: "بيانات ناقصة: doorType و color مطلوبان" });
    return;
  }
  if (!propertyBase64 && !compositeBase64) {
    res.status(400).json({ error: "صورة العقار أو الصورة المركّبة مطلوبة" });
    return;
  }

  const hasComposite = !!(compositeBase64 && compositeBase64.length > 500);
  const doorRefImage = doorKey ? readDoorImageBase64(doorKey) : null;

  const prompt = buildPrompt({
    doorKey:      doorKey ?? "sectional",
    doorType,
    color,
    windowStyle,
    width,
    height,
    hasComposite,
    hasDoorRef:   !!doorRefImage,
  });

  // Build parts:
  // If composite available: [original_house, composite, (door_ref?), prompt]
  // If no composite:        [house_photo, (door_ref?), prompt]
  const parts: object[] = [];

  if (hasComposite) {
    // Image 1: original house
    if (propertyBase64) {
      parts.push({ inlineData: { mimeType: propertyMimeType ?? "image/jpeg", data: propertyBase64 } });
    }
    // Image 2: composite with door already placed
    parts.push({ inlineData: { mimeType: compositeMimeType ?? "image/jpeg", data: compositeBase64! } });
  } else {
    // Fallback: just the house photo
    parts.push({ inlineData: { mimeType: propertyMimeType ?? "image/jpeg", data: propertyBase64! } });
  }

  // Door reference image (always include when available)
  if (doorRefImage) {
    parts.push({ inlineData: { mimeType: doorRefImage.mimeType, data: doorRefImage.data } });
  }

  parts.push({ text: prompt });

  req.log.info(
    { doorKey, doorType, color, hasComposite, hasDoorRef: !!doorRefImage },
    "Starting visualization"
  );

  // ── Attempt 1: Gemini 2.0 Flash Preview Image Generation ──────────────────
  try {
    const r = await fetch(
      `${GEMINI_BASE}/models/gemini-2.0-flash-preview-image-generation:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
      const imgPart = (data?.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data);
      if (imgPart?.inlineData?.data) {
        req.log.info("gemini-2.0-flash-preview-image-generation succeeded");
        res.json({
          base64: imgPart.inlineData.data,
          mimeType: imgPart.inlineData.mimeType ?? "image/jpeg",
          isMock: false,
        });
        return;
      }
      req.log.warn({ data: JSON.stringify(data).slice(0, 400) }, "Gemini 2.0 flash: no image part");
    } else {
      const errText = await r.text().catch(() => "unknown");
      req.log.warn({ status: r.status, errText: errText.slice(0, 400) }, "Gemini 2.0 flash failed");
    }
  } catch (err) {
    req.log.warn({ err }, "Gemini 2.0 flash error");
  }

  // ── Attempt 2: Gemini 2.5 Flash ──────────────────────────────────────────
  try {
    const r = await fetch(
      `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseModalities: ["IMAGE", "TEXT"], temperature: 0.85 },
        }),
      }
    );

    if (r.ok) {
      const data = (await r.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
        }>;
      };
      const imgPart = (data?.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data);
      if (imgPart?.inlineData?.data) {
        req.log.info("gemini-2.5-flash succeeded");
        res.json({
          base64: imgPart.inlineData.data,
          mimeType: imgPart.inlineData.mimeType ?? "image/jpeg",
          isMock: false,
        });
        return;
      }
      req.log.warn({ data: JSON.stringify(data).slice(0, 400) }, "Gemini 2.5 flash: no image part");
    } else {
      const errText = await r.text().catch(() => "unknown");
      req.log.warn({ status: r.status, errText: errText.slice(0, 400) }, "Gemini 2.5 flash failed");
    }
  } catch (err) {
    req.log.warn({ err }, "Gemini 2.5 flash error");
  }

  // ── All attempts failed ──
  res.json({ base64: null, isMock: true, mockReason: "توليد الصورة غير متاح حالياً" });
});

export default router;
