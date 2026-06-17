import { Router } from "express";
import type { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const router = Router();

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

// Resolve assets path that works both for TS source and built CJS/ESM bundle
function getAssetsDir(): string {
  try {
    // ESM: __filename not available, use import.meta indirectly via try/catch
    const u = (typeof __filename !== "undefined") ? __filename : fileURLToPath(import.meta.url);
    // Built output is in dist/, assets are in ../../mobile/assets/images relative to this file's dir
    return path.resolve(path.dirname(u), "../../mobile/assets/images");
  } catch {
    // Last resort: resolve from cwd
    return path.resolve(process.cwd(), "artifacts/mobile/assets/images");
  }
}

const DOOR_IMAGE_MAP: Record<string, string> = {
  sectional: "sectional_door.png",
  panorama:  "panorama_door.png",
  roll:      "hero_door.png",
  sliding:   "hero_door.png",
};

// Human-readable English descriptions for each door type (for the AI prompt)
const DOOR_LABELS: Record<string, string> = {
  sectional: "sectional overhead garage door with 4 horizontal steel panels that fold upward on ceiling tracks",
  panorama:  "panoramic full-glass sectional garage door with 3 aluminum-framed glass sections",
  roll:      "roll-up garage door made of horizontal aluminum or steel slats that coil up into a drum",
  sliding:   "sliding gate made of two vertical panels that slide horizontally on a floor rail",
};

const COLOR_LABELS: Record<string, string> = {
  أبيض:  "pure white (RAL 9016)",
  بيج:   "warm sandy beige (RAL 1001)",
  رمادي: "medium grey (RAL 7040)",
  أسود:  "matte/satin black (RAL 9005)",
  خشبي:  "natural wood-grain brown (woodgrain vinyl)",
  ذهبي:  "metallic champagne / gold (RAL 1036)",
  فضي:   "brushed silver / anodized aluminium",
  أزرق:  "dark navy blue (RAL 5011)",
};

function readDoorImageBase64(doorKey: string): { data: string; mimeType: string } | null {
  try {
    const filename = DOOR_IMAGE_MAP[doorKey];
    if (!filename) return null;
    const assetsDir = getAssetsDir();
    const filePath  = path.join(assetsDir, filename);
    const buf       = fs.readFileSync(filePath);
    return { data: buf.toString("base64"), mimeType: "image/png" };
  } catch {
    return null;
  }
}

function buildPrompt(opts: {
  doorKey:      string;
  color:        string;
  windowStyle?: string;
  width?:       number;
  height?:      number;
  hasDoorRef:   boolean;
}): string {
  const { doorKey, color, windowStyle, width, height, hasDoorRef } = opts;

  const doorLabel  = DOOR_LABELS[doorKey]  ?? `${doorKey} garage door`;
  const colorLabel = COLOR_LABELS[color]   ?? color;
  const noWindows  = ["صلب بدون نوافذ","بدون نوافذ","solid"].includes(windowStyle ?? "");
  const winLine    = noWindows
    ? "  • No windows — completely solid panel surface"
    : `  • Window style: ${windowStyle}`;

  return `You are a world-class architectural visualization AI. Your task is to make the garage door in the provided composite image look like a real, physically installed door — photorealistic and indistinguishable from an actual photograph.

---
WHAT YOU HAVE BEEN GIVEN:
  • IMAGE 1 — A composite photo: the customer's house with a new garage door already placed in the correct opening.
${hasDoorRef ? "  • IMAGE 2 — The product catalog reference photo showing the exact door model." : ""}

THE DOOR IN IMAGE 1 IS CORRECT — DO NOT CHANGE ITS TYPE, DESIGN, OR POSITION.
---

EXACT DOOR SPECIFICATIONS (already placed in Image 1 — match these precisely):
  • Type:   ${doorLabel}
  • Color:  ${colorLabel}
${winLine}
${width  ? `  • Width:  ~${width}m` : ""}
${height ? `  • Height: ~${height}m` : ""}

---
YOUR ONLY JOB — PHOTOREALISM ENHANCEMENT (do not alter structure):

STEP 1 — MATERIAL & SURFACE:
  - The door surface must look like real ${colorLabel} ${doorKey === "panorama" || doorKey === "sliding" ? "glass and aluminium" : "painted steel / powder-coated metal"}.
  - Apply realistic surface texture: micro-grain, slight sheen, and panel ridges with real depth.
  - Do NOT use flat cartoon shading. The door must look like it was photographed, not rendered.

STEP 2 — LIGHTING (match the scene exactly):
  - Identify the primary light source in the house photo (sun direction, intensity, color temperature).
  - Apply scene-accurate lighting to the door: bright face, transitional mid-tones, shadows on recessed edges.
  - Add specular highlights along panel ridges, frame edges, and handle hardware — consistent with the identified light direction.
  - In warm golden-hour light: door appears warmer/amber. In overcast light: door appears cooler/neutral.

STEP 3 — AMBIENT OCCLUSION & SHADOWS:
  - Dark shadow at the top edge where door meets the header (lintel shadow).
  - Subtle ambient occlusion darkening at left and right jambs where door meets wall.
  - Contact shadow cast from the door base onto the driveway/ground — soft and realistic.
  - Inter-panel groove shadows for sectional/roll-up types (darker line between each panel/slat).

STEP 4 — REFLECTIONS & ENVIRONMENT (if applicable):
  - For glossy or metallic finishes: add faint reflection of the sky and surroundings on the door surface.
  - For glass panels (panorama): add sky and driveway reflection on glass, partially transparent interior.
  - Reflections must match the actual sky/environment visible in the photo.

STEP 5 — EDGE BLENDING:
  - The door boundary must blend naturally into the existing door frame — no hard cut line, no white halo.
  - Match the sharpness, noise, and grain of the surrounding photo at the door edges.
  - The existing trim/frame of the door opening must remain visible and intact.

STEP 6 — PRESERVE EVERYTHING ELSE (CRITICAL):
  - Every pixel OUTSIDE the garage door area must remain 100% identical to Image 1.
  - Walls, facade, roof, windows, driveway, landscaping, sky, vehicles — ALL completely untouched.
  - Do NOT brighten, recolor, sharpen, or otherwise alter the rest of the house photo.
  - Do NOT add any elements (trees, plants, cars) that were not already in Image 1.

---
WHAT NOT TO DO:
  ✗ Do NOT replace the door with a different type, brand, or style
  ✗ Do NOT change the door's color or finish
  ✗ Do NOT move or resize the door
  ✗ Do NOT add a new house background or regenerate the scene
  ✗ Do NOT use flat/cartoon-style shading
  ✗ Do NOT make the door look like a 3D render or illustration

OUTPUT: Return the complete house photo (same framing, same dimensions) with only the garage door area enhanced for photorealism. The result must look like a real photograph taken after the door was physically installed by a professional contractor.`;
}

router.post("/visualize", async (req: Request, res: Response) => {
  // Wrap everything so no unhandled exception can crash the route
  try {
    const apiKey = process.env["EXPO_PUBLIC_GEMINI_API_KEY"];
    if (!apiKey) {
      res.status(503).json({
        error:    "مفتاح Gemini API غير مضبوط",
        isMock:   true,
        base64:   null,
        mockReason: "الذكاء الاصطناعي غير متوفر حالياً — يرجى إضافة EXPO_PUBLIC_GEMINI_API_KEY",
      });
      return;
    }

    const {
      compositeBase64,
      compositeMimeType,
      doorKey,
      color,
      windowStyle,
      width,
      height,
    } = req.body as {
      propertyBase64?:    string;
      propertyMimeType?:  string;
      compositeBase64?:   string;
      compositeMimeType?: string;
      doorKey?:           string;
      doorType?:          string;
      color?:             string;
      windowStyle?:       string;
      width?:             number;
      height?:            number;
    };

    if (!color) {
      res.status(400).json({ error: "color مطلوب", isMock: true, base64: null });
      return;
    }

    const mainImage = compositeBase64;
    if (!mainImage || mainImage.length < 100) {
      res.status(400).json({ error: "الصورة المركّبة مطلوبة", isMock: true, base64: null });
      return;
    }

    const effectiveDoorKey = doorKey ?? "sectional";
    const doorRefImage     = readDoorImageBase64(effectiveDoorKey);

    const prompt = buildPrompt({
      doorKey:    effectiveDoorKey,
      color:      color ?? "أبيض",
      windowStyle,
      width,
      height,
      hasDoorRef: !!doorRefImage,
    });

    // Build parts:
    //   Image 1: composite (house + door already placed) — main editing target
    //   Image 2: door catalog reference (if available)
    //   Text:    enhancement prompt
    const parts: object[] = [
      { inlineData: { mimeType: compositeMimeType ?? "image/jpeg", data: mainImage } },
    ];
    if (doorRefImage) {
      parts.push({ inlineData: { mimeType: doorRefImage.mimeType, data: doorRefImage.data } });
    }
    parts.push({ text: prompt });

    req.log.info(
      { doorKey: effectiveDoorKey, color, hasDoorRef: !!doorRefImage, compositeLen: mainImage.length },
      "Starting visualization"
    );

    // ── Attempt 1: Gemini 2.0 Flash Preview Image Generation ────────────────
    try {
      const r = await fetch(
        `${GEMINI_BASE}/models/gemini-2.0-flash-preview-image-generation:generateContent?key=${apiKey}`,
        {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({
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
            base64:   imgPart.inlineData.data,
            mimeType: imgPart.inlineData.mimeType ?? "image/jpeg",
            isMock:   false,
          });
          return;
        }
        req.log.warn({ resp: JSON.stringify(data).slice(0, 300) }, "Gemini 2.0 flash: no image part");
      } else {
        const errText = await r.text().catch(() => "?");
        req.log.warn({ status: r.status, errText: errText.slice(0, 300) }, "Gemini 2.0 flash HTTP error");
      }
    } catch (err) {
      req.log.warn({ err }, "Gemini 2.0 flash threw");
    }

    // ── Attempt 2: Gemini 2.5 Flash ─────────────────────────────────────────
    try {
      const r = await fetch(
        `${GEMINI_BASE}/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseModalities: ["IMAGE", "TEXT"], temperature: 0.8 },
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
            base64:   imgPart.inlineData.data,
            mimeType: imgPart.inlineData.mimeType ?? "image/jpeg",
            isMock:   false,
          });
          return;
        }
        req.log.warn({ resp: JSON.stringify(data).slice(0, 300) }, "Gemini 2.5 flash: no image part");
      } else {
        const errText = await r.text().catch(() => "?");
        req.log.warn({ status: r.status, errText: errText.slice(0, 300) }, "Gemini 2.5 flash HTTP error");
      }
    } catch (err) {
      req.log.warn({ err }, "Gemini 2.5 flash threw");
    }

    // ── All attempts failed — return composite as fallback ───────────────────
    req.log.warn("All Gemini attempts failed, returning isMock");
    res.json({ base64: null, isMock: true, mockReason: "توليد الصورة غير متاح حالياً" });

  } catch (topErr) {
    // Catch any unexpected exception so we never return an empty 500
    req.log.error({ err: topErr }, "Unexpected error in /visualize");
    res.status(200).json({ base64: null, isMock: true, mockReason: "خطأ غير متوقع في السيرفر" });
  }
});

export default router;
