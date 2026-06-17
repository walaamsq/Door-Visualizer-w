const BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

function getApiKey(): string {
  const key = process.env.EXPO_PUBLIC_GEMINI_API_KEY;
  if (!key) {
    throw new Error("مفتاح Gemini API غير مضبوط. يرجى إضافة EXPO_PUBLIC_GEMINI_API_KEY.");
  }
  return key;
}

export interface AnalysisResult {
  width: number;
  height: number;
  openingType: string;
  confidence: number;
}

export async function analyzePropertyImage(base64: string): Promise<AnalysisResult> {
  const key = getApiKey();

  const body = {
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: base64,
            },
          },
          {
            text: `أنت خبير معماري متخصص. حلل هذه الصورة وحدد موقع الفتحة الرئيسية (كراج أو بوابة أو مدخل باب).
قدّر العرض والارتفاع التقريبي للفتحة بالأمتار.
أجب حصراً بـ JSON صالح بهذا التنسيق بدون أي نص إضافي أو backticks:
{"width": 3.0, "height": 2.5, "openingType": "باب كراج", "confidence": 0.85}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 256,
    },
  };

  const response = await fetch(
    `${BASE_URL}/models/gemini-2.5-flash:generateContent?key=${key}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`فشل التحليل: ${err}`);
  }

  const data = await response.json();
  const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    return { width: 3.0, height: 2.5, openingType: "باب كراج", confidence: 0.7 };
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      width: Number(parsed.width) || 3.0,
      height: Number(parsed.height) || 2.5,
      openingType: parsed.openingType || "باب كراج",
      confidence: Number(parsed.confidence) || 0.8,
    };
  } catch {
    return { width: 3.0, height: 2.5, openingType: "باب كراج", confidence: 0.7 };
  }
}

export interface VisualizationParams {
  propertyBase64: string;
  doorType: string;
  color: string;
  windowStyle: string;
  width: number;
  height: number;
}

export async function generateDoorVisualization(
  params: VisualizationParams
): Promise<string> {
  const key = getApiKey();

  const prompt = `أنت خبير تصور معماري. يجب أن تُنشئ صورة احترافية واقعية.

المهمة: استبدل فتحة الباب أو الكراج في هذه الصورة بـ "${params.doorType}" باللون "${params.color}" مع نمط نافذة "${params.windowStyle}".

المواصفات:
- العرض: ${params.width} متر
- الارتفاع: ${params.height} متر
- النوع: ${params.doorType}
- اللون: ${params.color}
- النمط: ${params.windowStyle}

المتطلبات:
1. احتفظ بجميع أجزاء العقار والمحيط كما هي تماماً
2. ضع الباب في مكان الفتحة الأصلية فقط
3. اجعل الإضاءة والظلال والمنظور متناسقاً مع الصورة الأصلية
4. النتيجة يجب أن تبدو واقعية احترافية وكأن الباب مركب فعلياً`;

  const body = {
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: "image/jpeg",
              data: params.propertyBase64,
            },
          },
          { text: prompt },
        ],
      },
    ],
    generationConfig: {
      responseModalities: ["IMAGE"],
      temperature: 1.0,
    },
  };

  const response = await fetch(
    `${BASE_URL}/models/gemini-2.0-flash-preview-image-generation:generateContent?key=${key}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`فشل توليد الصورة: ${errText}`);
  }

  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  const imagePart = parts.find(
    (p: { inlineData?: { data?: string; mimeType?: string }; text?: string }) =>
      p.inlineData?.data
  );

  if (!imagePart?.inlineData?.data) {
    throw new Error("لم يتمكن Gemini من توليد صورة للباب المحدد.");
  }

  return imagePart.inlineData.data;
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
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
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
    return {
      text: `نوصي بـ ${params.doorType} لملاءمته الكاملة لأبعاد الفتحة وجودته العالية.`,
      score: 91,
    };
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]);
    return {
      text: parsed.recommendation || "",
      score: Number(parsed.score) || 92,
    };
  } catch {
    return {
      text: `نوصي بـ ${params.doorType} لملاءمته الكاملة لأبعاد الفتحة.`,
      score: 90,
    };
  }
}
