import { Router } from "express";
import type { Request, Response } from "express";

const router = Router();

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

router.post("/visualize", async (req: Request, res: Response) => {
  const apiKey = process.env["EXPO_PUBLIC_GEMINI_API_KEY"];
  if (!apiKey) {
    res.status(500).json({ error: "مفتاح Gemini API غير مضبوط على السيرفر" });
    return;
  }

  const { propertyBase64, propertyMimeType, doorType, color, windowStyle, width, height } =
    req.body as {
      propertyBase64?: string;
      propertyMimeType?: string;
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

  const editPrompt =
    `Replace only the garage door opening in this house photo with a ${doorType} ` +
    `garage door in ${color} color${windowStyle ? ` with ${windowStyle} window panels` : ""}. ` +
    `Door dimensions approximately ${width ?? 3}m wide by ${height ?? 2.5}m tall. ` +
    `Keep the original house facade, driveway, walls, roof, sky, lighting, shadows, ` +
    `camera angle, and perspective completely unchanged. ` +
    `The new door must fit perfectly inside the existing garage opening, ` +
    `match the perspective and lighting of the photo, and look photorealistic ` +
    `as if it was actually installed — not a render, drawing, or catalog image. ` +
    `Do not generate a new house. Do not change the background. ` +
    `Do not replace the entire image. Only replace the garage door area.`;

  const imageMimeType = propertyMimeType ?? "image/jpeg";

  // ── Attempt 1: Gemini 2.0 Flash image generation (supports image-in → image-out editing) ──
  if (propertyBase64) {
    try {
      const editRes = await fetch(
        `${GEMINI_BASE}/models/gemini-2.0-flash-preview-image-generation:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    inlineData: {
                      mimeType: imageMimeType,
                      data: propertyBase64,
                    },
                  },
                  { text: editPrompt },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ["IMAGE", "TEXT"],
            },
          }),
        }
      );

      if (editRes.ok) {
        const data = (await editRes.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                inlineData?: { data?: string; mimeType?: string };
              }>;
            };
          }>;
        };
        const parts = data?.candidates?.[0]?.content?.parts ?? [];
        const imgPart = parts.find((p) => p.inlineData?.data);
        if (imgPart?.inlineData?.data) {
          res.json({
            base64: imgPart.inlineData.data,
            mimeType: imgPart.inlineData.mimeType ?? "image/jpeg",
            isMock: false,
          });
          return;
        }
      } else {
        const errText = await editRes.text().catch(() => "unknown");
        req.log.warn(
          { status: editRes.status, errText },
          "Gemini 2.0 Flash image editing failed"
        );
      }
    } catch (err) {
      req.log.warn({ err }, "Gemini 2.0 Flash image editing error");
    }
  }

  // ── Attempt 2: Gemini 2.5 Flash with image input (fallback editing) ──
  if (propertyBase64) {
    try {
      const genRes = await fetch(
        `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    inlineData: {
                      mimeType: imageMimeType,
                      data: propertyBase64,
                    },
                  },
                  { text: editPrompt },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ["IMAGE", "TEXT"],
              temperature: 1,
            },
          }),
        }
      );

      if (genRes.ok) {
        const data = (await genRes.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                inlineData?: { data?: string; mimeType?: string };
              }>;
            };
          }>;
        };
        const parts = data?.candidates?.[0]?.content?.parts ?? [];
        const imgPart = parts.find((p) => p.inlineData?.data);
        if (imgPart?.inlineData?.data) {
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
  }

  // ── Attempt 3: Imagen 3 text-to-image (last resort, no user photo) ──
  const fallbackPrompt =
    `Photorealistic architectural exterior photo of a modern Saudi Arabian ` +
    `residential property with a newly installed ${doorType} automatic garage door. ` +
    `The door is ${color} colored${windowStyle ? ` with ${windowStyle} window panels` : ""}. ` +
    `Door dimensions approximately ${width ?? 3}m wide by ${height ?? 2.5}m tall. ` +
    `Professional real-estate photography, natural daylight, high detail, luxury finish.`;

  try {
    const imgRes = await fetch(
      `${GEMINI_BASE}/models/imagen-3.0-generate-002:predict?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt: fallbackPrompt }],
          parameters: { sampleCount: 1 },
        }),
      }
    );

    if (imgRes.ok) {
      const data = (await imgRes.json()) as {
        predictions?: Array<{
          bytesBase64Encoded?: string;
          mimeType?: string;
        }>;
      };
      const b64 = data?.predictions?.[0]?.bytesBase64Encoded;
      const mime = data?.predictions?.[0]?.mimeType ?? "image/png";
      if (b64) {
        res.json({ base64: b64, mimeType: mime, isMock: false });
        return;
      }
    }

    const errText = await imgRes.text().catch(() => "unknown");
    req.log.warn({ status: imgRes.status, errText }, "Imagen 3 failed");
  } catch (err) {
    req.log.warn({ err }, "Imagen 3 fetch error");
  }

  // All attempts failed — tell client to use mock
  res.json({ base64: null, isMock: true, mockReason: "توليد الصورة غير متاح حالياً" });
});

export default router;
