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

  const { doorType, color, windowStyle, width, height } = req.body as {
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

  const prompt =
    `Photorealistic architectural exterior photo of a modern Saudi Arabian ` +
    `residential property with a newly installed ${doorType} automatic garage door. ` +
    `The door is ${color} colored with ${windowStyle ?? "standard"} window panels. ` +
    `Door dimensions approximately ${width ?? 3}m wide by ${height ?? 2.5}m tall. ` +
    `Professional real-estate photography, natural daylight, high detail, luxury finish.`;

  // Try Imagen 3.0
  try {
    const imgRes = await fetch(
      `${GEMINI_BASE}/models/imagen-3.0-generate-002:predict?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: 1 },
        }),
      }
    );

    if (imgRes.ok) {
      const data = await imgRes.json() as {
        predictions?: Array<{ bytesBase64Encoded?: string; mimeType?: string }>;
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

  // Fallback — try gemini-2.5-flash with image modality
  try {
    const genRes = await fetch(
      `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ["IMAGE", "TEXT"],
            temperature: 1,
          },
        }),
      }
    );

    if (genRes.ok) {
      const data = await genRes.json() as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }> };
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
    }
  } catch (err) {
    req.log.warn({ err }, "Gemini flash image fallback error");
  }

  // All attempts failed — tell client to use mock
  res.json({ base64: null, isMock: true, mockReason: "توليد الصورة غير متاح حالياً" });
});

export default router;
