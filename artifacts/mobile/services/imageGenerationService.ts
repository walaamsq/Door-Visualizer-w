const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string {
  const key = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  if (!key) throw new Error("مفتاح Gemini API غير مضبوط.");
  return key;
}

export interface VisualizationParams {
  propertyBase64: string;
  doorType: string;
  color: string;
  windowStyle: string;
  width: number;
  height: number;
}

export interface VisualizationResult {
  base64: string | null;
  mimeType: string;
  isMock: boolean;
  mockReason?: string;
}

export async function generateDoorVisualization(
  params: VisualizationParams
): Promise<VisualizationResult> {
  const key = getApiKey();
  const prompt = buildPrompt(params);

  try {
    const response = await fetch(
      `${GEMINI_BASE}/models/imagen-3.0-generate-002:predict?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instances: [{ prompt }],
          parameters: { sampleCount: 1 },
        }),
      }
    );

    if (response.ok) {
      const data = await response.json();
      const b64: string | undefined =
        data?.predictions?.[0]?.bytesBase64Encoded;
      if (b64) {
        return { base64: b64, mimeType: "image/png", isMock: false };
      }
    }

    const errText = await response.text().catch(() => "");
    return {
      base64: null,
      mimeType: "image/png",
      isMock: true,
      mockReason: `توليد الصورة غير متاح حالياً (${response.status})`,
    };
  } catch {
    return {
      base64: null,
      mimeType: "image/png",
      isMock: true,
      mockReason: "تعذّر الاتصال بخدمة توليد الصور",
    };
  }
}

function buildPrompt(params: VisualizationParams): string {
  return (
    `Photorealistic architectural exterior photo of a modern Saudi Arabian ` +
    `residential property with a newly installed ${params.doorType} automatic ` +
    `garage door. The door is ${params.color} colored with ${params.windowStyle} ` +
    `window panels. Door dimensions approximately ${params.width} meters wide by ` +
    `${params.height} meters tall. Professional real-estate photography, natural ` +
    `daylight, high detail, luxury finish.`
  );
}
