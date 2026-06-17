import { Router } from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";

const router = Router();

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

const ASSETS_DIR = path.resolve(
  __dirname,
  "../../mobile/assets/images"
);

const DOOR_IMAGE_MAP: Record<string, string> = {
  sectional: "sectional_door.png",
  panorama: "panorama_door.png",
  roll: "hero_door.png",
  sliding: "hero_door.png",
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

router.post("/visualize", async (req: Request, res: Response) => {
  const apiKey = process.env["EXPO_PUBLIC_GEMINI_API_KEY"];
  if (!apiKey) {
    res.status(500).json({ error: "مفتاح Gemini API غير مضبوط على السيرفر" });
    return;
  }

  const { propertyBase64, propertyMimeType, doorKey, doorType, color, windowStyle, width, height } =
    req.body as {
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

  // Build the inpainting prompt
  const editPrompt = doorRefImage
    ? `You are performing a photorealistic garage door replacement on the first image (the customer's actual house photo).
The second image is the reference for the exact garage door design to install.

Task: Replace ONLY the existing garage door area in the first image with the door design shown in the second reference image.
Door color: ${color}.
${windowStyle ? `Window style: ${windowStyle}.` : ""}
${width ? `Door width: approximately ${width}m.` : ""}
${height ? `Door height: approximately ${height}m.` : ""}

Rules:
- Keep the entire house facade, walls, roof, driveway, landscaping, sky, and surroundings EXACTLY as they are.
- Keep the original lighting, shadows, color temperature, and camera perspective unchanged.
- The replacement door must fit perfectly inside the existing garage opening with correct perspective and foreshortening.
- Match the lighting and shadow direction of the original photo on the new door surface.
- Apply the specified ${color} color to the door while keeping the panel design and structure from the reference image.
- The result must look like a real photograph taken after professional installation — not a render, composite, or catalog image.
- Do NOT generate a new house or background.
- Do NOT add floating images or overlays.
- Output only the edited house photo.`
    : `Using this house photo as the base image, replace ONLY the existing garage door area with a photorealistic ${doorType} garage door.
Door color: ${color}.
${windowStyle ? `Window style: ${windowStyle}.` : ""}
${width ? `Door width: approximately ${width}m.` : ""}
${height ? `Door height: approximately ${height}m.` : ""}

Rules:
- Keep the entire house facade, walls, roof, driveway, landscaping, sky, and surroundings EXACTLY as they are.
- Keep the original lighting, shadows, color temperature, and camera perspective unchanged.
- The replacement door must fit perfectly inside the existing garage opening with correct perspective.
- Match the lighting and shadow direction of the original photo on the new door surface.
- The result must look like a real photograph taken after professional installation.
- Do NOT generate a new house. Do NOT change the background. Output only the edited house photo.`;

  const parts: object[] = [
    { inlineData: { mimeType: imageMimeType, data: propertyBase64 } },
  ];
  if (doorRefImage) {
    parts.push({ inlineData: { mimeType: doorRefImage.mimeType, data: doorRefImage.data } });
  }
  parts.push({ text: editPrompt });

  // ── Attempt 1: Gemini 2.0 Flash image generation (image-in → image-out editing) ──
  try {
    const editRes = await fetch(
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

    if (editRes.ok) {
      const data = (await editRes.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
        }>;
      };
      const imgPart = (data?.candidates?.[0]?.content?.parts ?? []).find(
        (p) => p.inlineData?.data
      );
      if (imgPart?.inlineData?.data) {
        req.log.info("Gemini 2.0 Flash image editing succeeded");
        res.json({
          base64: imgPart.inlineData.data,
          mimeType: imgPart.inlineData.mimeType ?? "image/jpeg",
          isMock: false,
        });
        return;
      }
    } else {
      const errText = await editRes.text().catch(() => "unknown");
      req.log.warn({ status: editRes.status, errText }, "Gemini 2.0 Flash image editing failed");
    }
  } catch (err) {
    req.log.warn({ err }, "Gemini 2.0 Flash image editing error");
  }

  // ── Attempt 2: Gemini 2.5 Flash with image input ──
  try {
    const genRes = await fetch(
      `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: { responseModalities: ["IMAGE", "TEXT"], temperature: 1 },
        }),
      }
    );

    if (genRes.ok) {
      const data = (await genRes.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
        }>;
      };
      const imgPart = (data?.candidates?.[0]?.content?.parts ?? []).find(
        (p) => p.inlineData?.data
      );
      if (imgPart?.inlineData?.data) {
        req.log.info("Gemini 2.5 Flash image edit succeeded");
        res.json({
          base64: imgPart.inlineData.data,
          mimeType: imgPart.inlineData.mimeType ?? "image/jpeg",
          isMock: false,
        });
        return;
      }
    } else {
      const errText = await genRes.text().catch(() => "unknown");
      req.log.warn({ status: genRes.status, errText }, "Gemini 2.5 Flash image edit failed");
    }
  } catch (err) {
    req.log.warn({ err }, "Gemini 2.5 Flash image edit error");
  }

  // All AI attempts failed — tell client to use on-device mock
  res.json({ base64: null, isMock: true, mockReason: "توليد الصورة غير متاح حالياً" });
});

export default router;
