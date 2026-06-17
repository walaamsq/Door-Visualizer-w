import { Router } from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";

const router = Router();

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

const ASSETS_DIR = path.resolve(__dirname, "../../mobile/assets/images");

const DOOR_IMAGE_MAP: Record<string, string> = {
  sectional: "sectional_door.png",
  panorama: "panorama_door.png",
  roll:     "hero_door.png",
  sliding:  "hero_door.png",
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
  hasDoorRef: boolean;
  doorType: string;
  color: string;
  windowStyle?: string;
  width?: number;
  height?: number;
}): string {
  const { hasDoorRef, doorType, color, windowStyle, width, height } = opts;

  const doorDesc = hasDoorRef
    ? `the exact garage door model shown in the second reference image (a ${doorType})`
    : `a ${doorType} garage door`;

  return `You are a professional architectural photo-retouching AI specializing in photorealistic garage door visualization.

TASK: Perform a seamless photorealistic inpainting operation on the first image (customer's house photo).
${hasDoorRef ? "The second image is the reference door model — use its exact panel design, texture, and structure." : ""}

TARGET DOOR SPECIFICATIONS:
- Type: ${doorType}
- Color: ${color} (apply this exact color to ${doorDesc})
${windowStyle ? `- Window style: ${windowStyle}` : ""}
${width ? `- Width: ~${width}m` : ""}
${height ? `- Height: ~${height}m` : ""}

STEP 1 — SCENE ANALYSIS (do this mentally before editing):
- Identify the exact garage door opening: its corners, width, height, and shape.
- Determine the vanishing points and perspective lines of the house facade.
- Analyze the primary light source direction, intensity, and color temperature in the photo.
- Note any ambient occlusion at walls/corners, shadows on the driveway, sky reflections.

STEP 2 — DOOR PLACEMENT (photorealistic compositing):
- Fill the identified garage opening with ${doorDesc} in ${color} color.
- The door must precisely follow the perspective geometry of the opening — match the exact foreshortening, angle, and vanishing lines visible in the photo. If the house is viewed at a slight angle, the door panels must recede accordingly.
- The door must fit exactly to the edges of the existing frame with no gaps, overlaps, or misalignment.

STEP 3 — LIGHTING & MATERIAL REALISM:
- Apply the same light direction, intensity, and color temperature from the scene to the door surface.
- Add specular highlights on the door panels consistent with the light source position (metallic sheen for aluminum/steel).
- Apply ambient occlusion darkening at the top edge where door meets header, at side jambs, and at panel seams.
- Cast a subtle contact shadow at the door base onto the driveway/floor.
- If the door has a glossy or metallic finish, add faint reflections of the sky and surroundings on the door surface.
- The door color must react to the scene lighting — in warm golden-hour light it should appear warm, in cool overcast light it should appear cooler.

STEP 4 — SEAMLESS EDGE INTEGRATION:
- Blend the door edges naturally into the existing door frame — no hard cut lines, no visible composite boundary.
- The door frame/trim visible in the original photo should remain intact around the new door.
- Match the sharpness and grain/noise level of the surrounding photo at the door boundary.

STEP 5 — PRESERVATION (critical):
- Every single pixel OUTSIDE the garage door opening must remain 100% unchanged.
- House walls, facade texture, roof, windows, driveway, landscaping, sky, parked cars — all untouched.
- Do NOT alter colors, brightness, contrast, or saturation anywhere outside the door.
- Do NOT generate a new house or background. Do NOT add or remove any elements.

OUTPUT: Return the complete, full-resolution house photo with only the garage door area replaced. The result must be photorealistic and completely indistinguishable from a real photograph taken by a camera after the door was physically installed.`;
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
    doorKey,
    doorType,
    color,
    windowStyle,
    width,
    height,
  } = req.body as {
    propertyBase64?: string;
    propertyMimeType?: string;
    doorKey?: string;
    doorType?: string;
    color?: string;
    windowStyle?: string;
    width?: number;
    height?: number;
  };

  if (!doorType || !color) {
    res.status(400).json({ error: "بيانات ناقصة: doorType و color مطلوبان" });
    return;
  }
  if (!propertyBase64) {
    res.status(400).json({ error: "صورة العقار مطلوبة" });
    return;
  }

  const imageMimeType = propertyMimeType ?? "image/jpeg";
  const doorRefImage = doorKey ? readDoorImageBase64(doorKey) : null;

  const prompt = buildPrompt({
    hasDoorRef: !!doorRefImage,
    doorType,
    color,
    windowStyle,
    width,
    height,
  });

  const parts: object[] = [
    { inlineData: { mimeType: imageMimeType, data: propertyBase64 } },
  ];
  if (doorRefImage) {
    parts.push({ inlineData: { mimeType: doorRefImage.mimeType, data: doorRefImage.data } });
  }
  parts.push({ text: prompt });

  req.log.info({ doorKey, doorType, color, hasDoorRef: !!doorRefImage }, "Starting visualization");

  // ── Attempt 1: Gemini 2.0 Flash Preview Image Generation (native image editing) ──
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
        res.json({ base64: imgPart.inlineData.data, mimeType: imgPart.inlineData.mimeType ?? "image/jpeg", isMock: false });
        return;
      }
      req.log.warn({ data: JSON.stringify(data).slice(0, 300) }, "Gemini 2.0 flash: no image part in response");
    } else {
      const errText = await r.text().catch(() => "unknown");
      req.log.warn({ status: r.status, errText: errText.slice(0, 400) }, "Gemini 2.0 flash failed");
    }
  } catch (err) {
    req.log.warn({ err }, "Gemini 2.0 flash error");
  }

  // ── Attempt 2: Gemini 2.5 Flash with image modality ──
  try {
    const r = await fetch(
      `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseModalities: ["IMAGE", "TEXT"], temperature: 0.9 },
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
        res.json({ base64: imgPart.inlineData.data, mimeType: imgPart.inlineData.mimeType ?? "image/jpeg", isMock: false });
        return;
      }
      req.log.warn({ data: JSON.stringify(data).slice(0, 300) }, "Gemini 2.5 flash: no image part in response");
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
