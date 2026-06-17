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
  garageDetected: boolean;
  width: number;
  height: number;
  openingType: string;
  houseStyle: string;
  facadeColor: string;
  recommendedDoorKey: string;
  arabicExplanation: string;
  confidence: number;
  box: OpeningBox | null;
}

const FALLBACK_RESULT: AnalysisResult = {
  garageDetected: true,
  width: 3.0,
  height: 2.5,
  openingType: "باب كراج",
  houseStyle: "عصري",
  facadeColor: "بيج",
  recommendedDoorKey: "sectional",
  arabicExplanation: "تم استخدام القيم الافتراضية. يمكنك تعديل الأبعاد يدوياً للحصول على سعر دقيق.",
  confidence: 0.65,
  box: null,
};

export async function analyzePropertyImage(base64: string): Promise<AnalysisResult> {
  const key = getApiKey();

  const body = {
    contents: [
      {
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: base64 } },
          {
            text: `أنت خبير معماري ومستشار متخصص لمصنع البراك للأبواب الأوتوماتيكية في المملكة العربية السعودية.

حلل هذه الصورة بدقة واكتشف الفتحة الرئيسية (كراج أو بوابة أو مدخل).

أجب حصراً بـ JSON صالح بدون أي نص إضافي أو backticks:
{
  "garageDetected": true,
  "width": 3.5,
  "height": 2.5,
  "openingType": "باب كراج مقطعي",
  "houseStyle": "عصري",
  "facadeColor": "بيج فاتح",
  "recommendedDoorKey": "sectional",
  "arabicExplanation": "تم اكتشاف فتحة كراج بعرض تقديري 3.5 متر. طراز المنزل العصري يناسب الباب المقطعي ذو اللون البيج الذي يتناسق مع واجهة المبنى ويوفر عزلاً حرارياً ممتازاً في المناخ السعودي.",
  "confidence": 0.88,
  "xPct": 0.15,
  "yPct": 0.25,
  "wPct": 0.60,
  "hPct": 0.48
}

قواعد:
- recommendedDoorKey: اختر فقط من هذه القيم: "sectional" أو "panorama" أو "roll" أو "sliding"
  - sectional = باب مقطعي أمريكي (للمنازل العصرية والكلاسيكية)
  - panorama = باب زجاجي بانوراما (للواجهات الفاخرة)
  - roll = باب رول (للمداخل الاقتصادية والمحلات)
  - sliding = بوابة سحابة (للفلل والمدارج الواسعة)
- arabicExplanation: وصف موجز 2-3 جمل يشرح ما اكتشفته وسبب التوصية
- xPct, yPct, wPct, hPct: موضع الفتحة كنسبة من 0.0 إلى 1.0 من أبعاد الصورة
- إذا لم تكتشف كراجاً، اضبط garageDetected على false وأعطِ قيماً تقديرية معقولة`,
          },
        ],
      },
    ],
    generationConfig: { temperature: 0.1, maxOutputTokens: 512 },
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
  if (!jsonMatch) return FALLBACK_RESULT;

  try {
    const p = JSON.parse(jsonMatch[0]);
    const validKeys = ["sectional", "panorama", "roll", "sliding"];
    const hasBox =
      typeof p.xPct === "number" && typeof p.yPct === "number" &&
      typeof p.wPct === "number" && typeof p.hPct === "number";
    return {
      garageDetected: p.garageDetected !== false,
      width: Number(p.width) || 3.0,
      height: Number(p.height) || 2.5,
      openingType: p.openingType || "باب كراج",
      houseStyle: p.houseStyle || "عصري",
      facadeColor: p.facadeColor || "بيج",
      recommendedDoorKey: validKeys.includes(p.recommendedDoorKey) ? p.recommendedDoorKey : "sectional",
      arabicExplanation: p.arabicExplanation || FALLBACK_RESULT.arabicExplanation,
      confidence: Math.min(1, Math.max(0, Number(p.confidence) || 0.8)),
      box: hasBox
        ? { xPct: Number(p.xPct), yPct: Number(p.yPct), wPct: Number(p.wPct), hPct: Number(p.hPct) }
        : null,
    };
  } catch {
    return FALLBACK_RESULT;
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

قدم توصية احترافية موجزة باللغة العربية (3-4 جمل) لماذا هذا الاختيار مناسب، مع ذكر مزاياه في البيئة السعودية.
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
