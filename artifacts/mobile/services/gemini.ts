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
  confidenceReason: string;
  box: OpeningBox | null;
  edgesPct: { left: number; right: number; top: number; bottom: number } | null;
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
  confidenceReason: "قيم افتراضية — لم يتم إجراء تحليل فعلي",
  box: null,
  edgesPct: null,
};

export async function analyzePropertyImage(base64: string): Promise<AnalysisResult> {
  const key = getApiKey();

  const body = {
    contents: [
      {
        parts: [
          { inlineData: { mimeType: "image/jpeg", data: base64 } },
          {
            text: `أنت خبير معماري ومتخصص في قياسات الفتحات الإنشائية لمصنع البراك للأبواب الأوتوماتيكية في المملكة العربية السعودية.

مهمتك: تحليل دقيق للصورة لاكتشاف فتحة الكراج وتقدير أبعادها الحقيقية.

═══════════════════════════════════════
الخطوة 1 — تحليل الصورة
═══════════════════════════════════════
- حدد جميع الفتحات في الواجهة (كراج، بوابة، مدخل)
- اكتشف حواف الفتحة الرئيسية: اليسرى، اليمنى، العلوية، السفلية
- ابحث عن عناصر مرجعية للقياس:
  * أبواب دخول قياسية (عرض ~0.9م، ارتفاع ~2.1م)
  * نوافذ قياسية (عرض ~1.2م، ارتفاع ~1.0م)
  * سيارات مركونة (عرض ~1.8م، ارتفاع ~1.5م)
  * طوب بناء (ارتفاع الطابق ~3.0م)
  * إطارات جدران وأعمدة

═══════════════════════════════════════
الخطوة 2 — تصحيح المنظور
═══════════════════════════════════════
- قيّم زاوية التصوير (أمامية مباشرة / زاوية جانبية / مائلة)
- إذا كانت الصورة مائلة، صحح أبعاد الفتحة بناءً على المنظور
- قارن نسب الفتحة بالعناصر المرجعية المكتشفة

═══════════════════════════════════════
الخطوة 3 — حساب الأبعاد
═══════════════════════════════════════
- قدّر عرض الفتحة وارتفاعها بالمتر بأعلى دقة ممكنة
- الأبعاد النموذجية للكراجات السعودية:
  * أحادي: عرض 2.5–3.2م، ارتفاع 2.0–2.4م
  * مزدوج: عرض 4.5–6.0م، ارتفاع 2.1–2.5م
  * بوابة فيلا: عرض 4.0–7.0م، ارتفاع 1.8–2.2م

═══════════════════════════════════════
الخطوة 4 — رسم حدود الفتحة
═══════════════════════════════════════
حدد الحواف الأربعة بدقة كنسبة مئوية من أبعاد الصورة:
- leftPct: الحافة اليسرى للفتحة من يسار الصورة
- rightPct: الحافة اليمنى للفتحة من يسار الصورة
- topPct: الحافة العلوية من أعلى الصورة
- bottomPct: الحافة السفلية من أعلى الصورة

ثم احسب:
- xPct = leftPct
- yPct = topPct
- wPct = rightPct − leftPct
- hPct = bottomPct − topPct

═══════════════════════════════════════
أجب حصراً بـ JSON صالح بدون أي نص إضافي أو backticks:
═══════════════════════════════════════
{
  "garageDetected": true,
  "width": 3.5,
  "height": 2.2,
  "openingType": "باب كراج مقطعي",
  "houseStyle": "عصري",
  "facadeColor": "بيج فاتح",
  "recommendedDoorKey": "sectional",
  "arabicExplanation": "تم اكتشاف فتحة كراج منفردة بعرض تقديري 3.5 متر وارتفاع 2.2 متر. الطراز العصري للمنزل يناسب الباب المقطعي ذو اللون البيج الذي يتناسق مع الواجهة.",
  "confidence": 0.88,
  "confidenceReason": "زاوية تصوير أمامية مستقيمة مع وجود باب دخول مرجعي للمقارنة — دقة عالية",
  "referenceObjects": ["باب دخول قياسي على اليمين", "نافذة على اليسار"],
  "perspectiveCorrected": true,
  "leftPct": 0.15,
  "rightPct": 0.78,
  "topPct": 0.28,
  "bottomPct": 0.72,
  "xPct": 0.15,
  "yPct": 0.28,
  "wPct": 0.63,
  "hPct": 0.44
}

قواعد صارمة:
- recommendedDoorKey: اختر فقط من: "sectional" أو "panorama" أو "roll" أو "sliding"
- confidence: من 0.0 إلى 1.0 — كن صادقاً؛ إذا كانت الصورة مائلة أو بعيدة أو غير واضحة، اخفض الثقة
- confidenceReason: اشرح سبب مستوى الثقة وما ساعدك في القياس أو ما صعّبه
- leftPct/rightPct/topPct/bottomPct و xPct/yPct/wPct/hPct: كلها من 0.0 إلى 1.0
- إذا لم تجد كراجاً واضحاً، اضبط garageDetected على false
- الدقة أهم من السرعة — خذ وقتك في التحليل`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.05,
      maxOutputTokens: 1024,
    },
    thinkingConfig: {
      thinkingBudget: 8000,
    },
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
  const text: string = data?.candidates?.[0]?.content?.parts?.find(
    (p: { text?: string }) => p.text
  )?.text ?? "";
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) return FALLBACK_RESULT;

  try {
    const p = JSON.parse(jsonMatch[0]);
    const validKeys = ["sectional", "panorama", "roll", "sliding"];

    const leftPct   = typeof p.leftPct   === "number" ? p.leftPct   : null;
    const rightPct  = typeof p.rightPct  === "number" ? p.rightPct  : null;
    const topPct    = typeof p.topPct    === "number" ? p.topPct    : null;
    const bottomPct = typeof p.bottomPct === "number" ? p.bottomPct : null;

    const hasEdges = leftPct !== null && rightPct !== null && topPct !== null && bottomPct !== null;

    const xPct = typeof p.xPct === "number" ? p.xPct : (leftPct ?? null);
    const yPct = typeof p.yPct === "number" ? p.yPct : (topPct ?? null);
    const wPct = typeof p.wPct === "number" ? p.wPct : (hasEdges ? rightPct! - leftPct! : null);
    const hPct = typeof p.hPct === "number" ? p.hPct : (hasEdges ? bottomPct! - topPct! : null);

    const hasBox = xPct !== null && yPct !== null && wPct !== null && hPct !== null;

    return {
      garageDetected: p.garageDetected !== false,
      width:  Math.round((Number(p.width)  || 3.0) * 10) / 10,
      height: Math.round((Number(p.height) || 2.5) * 10) / 10,
      openingType:       p.openingType    || "باب كراج",
      houseStyle:        p.houseStyle     || "عصري",
      facadeColor:       p.facadeColor    || "بيج",
      recommendedDoorKey: validKeys.includes(p.recommendedDoorKey) ? p.recommendedDoorKey : "sectional",
      arabicExplanation: p.arabicExplanation || FALLBACK_RESULT.arabicExplanation,
      confidence:        Math.min(1, Math.max(0, Number(p.confidence) || 0.8)),
      confidenceReason:  p.confidenceReason || "",
      box: hasBox
        ? {
            xPct: Math.max(0, Math.min(0.9, Number(xPct))),
            yPct: Math.max(0, Math.min(0.9, Number(yPct))),
            wPct: Math.max(0.05, Math.min(0.95, Number(wPct))),
            hPct: Math.max(0.05, Math.min(0.95, Number(hPct))),
          }
        : null,
      edgesPct: hasEdges
        ? {
            left:   Math.max(0, Math.min(1, leftPct!)),
            right:  Math.max(0, Math.min(1, rightPct!)),
            top:    Math.max(0, Math.min(1, topPct!)),
            bottom: Math.max(0, Math.min(1, bottomPct!)),
          }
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
