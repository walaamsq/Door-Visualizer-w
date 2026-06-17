export interface VisualizationParams {
  propertyBase64:    string;
  propertyMimeType?: string;
  compositeBase64?:  string;
  compositeMimeType?: string;
  doorKey:           string;
  doorType:          string;
  color:             string;
  windowStyle:       string;
  width:             number;
  height:            number;
}

export interface VisualizationResult {
  base64:       string | null;
  mimeType:     string;
  isMock:       boolean;
  mockReason?:  string;
}

// Route through the API server to avoid CORS and keep key server-side
const API_BASE =
  typeof window !== "undefined"
    ? window.location.origin
    : "http://localhost:80";

export async function generateDoorVisualization(
  params: VisualizationParams
): Promise<VisualizationResult> {
  try {
    const res = await fetch(`${API_BASE}/api/visualize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        propertyBase64:    params.propertyBase64,
        propertyMimeType:  params.propertyMimeType ?? "image/jpeg",
        compositeBase64:   params.compositeBase64,
        compositeMimeType: params.compositeMimeType ?? "image/jpeg",
        doorKey:           params.doorKey,
        doorType:          params.doorType,
        color:             params.color,
        windowStyle:       params.windowStyle,
        width:             params.width,
        height:            params.height,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({})) as { error?: string };
      return {
        base64:     null,
        mimeType:   "image/png",
        isMock:     true,
        mockReason: err?.error ?? `خطأ في السيرفر (${res.status})`,
      };
    }

    const data = await res.json() as VisualizationResult;
    return data;
  } catch {
    return {
      base64:     null,
      mimeType:   "image/png",
      isMock:     true,
      mockReason: "تعذّر الاتصال بالسيرفر",
    };
  }
}
