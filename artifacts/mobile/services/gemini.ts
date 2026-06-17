const BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string {
  const key = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  if (!key) throw new Error("مفتاح Gemini API غير مضبوط. يرجى إضافة EXPO_PUBLIC_GEMINI_API_KEY.");
  return key;
}

export interface OpeningBox {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

export interface AnalysisResult {
  width: number;
  height: number;
  openingType: string;
  confidence: number;
  box: OpeningBox | null;
}

export async function analyzePropertyImage(base64: string): Promise<AnalysisResult> {
  const key = getApiKey();

  const body = {
    contents: [
      {
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: base64 } },
          {
            text: `أنت خبير معماري متخصص. حلل هذه الصورة وحدد الفتحة الرئيسية (كراج أو بوابة).

قدّر:
1. العرض والارتفاع الفعلي بالأمتار.
2. موقع الفتحة داخل الصورة كنسب مئوية (من 0.0 إلى 1.0).

xPct = المسافة من الحافة اليسرى للصورة إلى بداية الفتحة (كنسبة من عرض الصورة)
yPct = المسافة من أعلى الصورة إلى أعلى الفتحة (كنسبة من ارتفاع الصورة)
wPct = عرض الفتحة (كنسبة من عرض الصورة)
hPct = ارتفاع الفتحة (كنسبة من ارتفاع الصورة)

أجب حصراً بـ JSON صالح بهذا التنسيق بدون أي نص إضافي أو backticks:
{"width":3.0,"height":2.5,"openingType":"باب كراج","confidence":0.85,"xPct":0.15,"yPct":0.25,"wPct":0.60,"hPct":0.48}`,
          },
        ],
      },
    ],
    generationConfig: { temperature: 0.1, maxOutputTokens: 300 },
  };

  const response = await fetch(
    `${BASE_URL}/models/gemini-2.5-flash:generateContent?key=${key}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
  );

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`فشل التحليل: ${err}`);
  }

  const data = await response.json();
  const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const jsonMatch = text.match(/\{[\s\S]*\}/);

  if (!jsonMatch) {
    return { width: 3.0, height: 2.5, openingType: "باب كراج", confidence: 0.7, box: null };
  }

  try {
    const p = JSON.parse(jsonMatch[0]);
    const hasBox =
      typeof p.xPct === "number" && typeof p.yPct === "number" &&
      typeof p.wPct === "number" && typeof p.hPct === "number";
    return {
      width: Number(p.width) || 3.0,
      height: Number(p.height) || 2.5,
      openingType: p.openingType || "باب كراج",
      confidence: Number(p.confidence) || 0.8,
      box: hasBox
        ? { xPct: p.xPct, yPct: p.yPct, wPct: p.wPct, hPct: p.hPct }
        : null,
    };
  } catch {
    return { width: 3.0, height: 2.5, openingType: "باب كراج", confidence: 0.7, box: null };
  }
}

export interface RecommendationResult {
  text: string;
  score: number;
}

export async function getAIRecommendation(params: {
  width: number;
  height: number;
  doorType: string;
  color: string;
  motorType: string;
}): Promise<RecommendationResult> {
  const key = getApiKey();

  const prompt = `أنت مستشار متخصص في مصنع البراك للأبواب الأوتوماتيكية في المملكة العربية السعودية.

بناءً على المعطيات التالية:
- نوع الباب المختار: ${params.doorType}
- أبعاد الفتحة: عرض ${params.width}م × ارتفاع ${params.height}م
- اللون: ${params.color}
- نوع المحرك: ${params.motorType}

قدم توصية احترافية موجزة باللغة العربية (3-4 جمل) لماذا هذا الاختيار مناسب، مع ذكر مزاياه.
ثم حدد درجة التوافق كنسبة مئوية من 85 إلى 98.

أجب حصراً بـ JSON صالح بهذا التنسيق:
{"recommendation": "النص العربي هنا", "score": 94}`;

  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.7, maxOutputTokens: 512 },
  };

  const response = await fetch(
    `${BASE_URL}/models/gemini-2.5-flash:generateContent?key=${key}`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
  );

  if (!response.ok) {
    return {
      text: `نوصي بـ ${params.doorType} لملاءمته الكاملة لأبعاد الفتحة وجودته العالية التي تضمن المتانة والأداء الاستثنائي في ظروف المناخ السعودي.`,
      score: 92,
    };
  }

  const data = await response.json();
  const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  const jsonMatch = text.match(/\{[\s\S]*\}/);

  if (!jsonMatch) {
    return { text: `نوصي بـ ${params.doorType} لملاءمته الكاملة لأبعاد الفتحة وجودته العالية.`, score: 91 };
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return { text: parsed.recommendation || "", score: Number(parsed.score) || 92 };
  } catch {
    return { text: `نوصي بـ ${params.doorType} لملاءمته الكاملة لأبعاد الفتحة.`, score: 90 };
  }
}
