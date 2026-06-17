/**
 * Local recommendation engine — no API key or external service required.
 * Generates contextually accurate Arabic recommendations for البراك garage doors.
 */

export interface RecommendationInput {
  width: number;       // meters
  height: number;      // meters
  doorType: string;    // Arabic name
  doorKey: string;     // sectional | panorama | roll | sliding
  color: string;       // Arabic color name
  motorType: string;   // Arabic motor name
}

export interface LocalRecommendationResult {
  text: string;
  score: number;
  priceMin: number;    // SAR
  priceMax: number;    // SAR
  recommendedColor: string;
  recommendedMotor: string;
  reasons: string[];
}

// ── Scoring rules ─────────────────────────────────────────────────────────────

const DOOR_SCORES: Record<string, number> = {
  sectional: 95,
  panorama:  91,
  roll:      87,
  sliding:   89,
};

const COLOR_BONUS: Record<string, number> = {
  أبيض: 3, بيج: 2, رمادي: 1, فضي: 2, أزرق: -1, أسود: 0, خشبي: 1, ذهبي: 0,
};

const MOTOR_BONUS: Record<string, number> = {
  "سيلفر": 2, "قياسي": 0, "بريميوم": 3, "ذكي": 4,
};

// ── Reasons per door type ─────────────────────────────────────────────────────

const DOOR_REASONS: Record<string, string[]> = {
  sectional: [
    "✅ عزل حراري ممتاز يُقلل استهلاك التكييف في المناخ السعودي",
    "✅ أكثر الأبواب مبيعاً في المملكة للمنازل السكنية",
    "✅ آلية مقطعية أفقية تُوفر مساحة السقف كاملاً",
    "✅ صيانة بسيطة وقطع غيار متوفرة على الدوام",
  ],
  panorama: [
    "✅ تصميم زجاجي راقٍ يرفع من قيمة الواجهة",
    "✅ إضاءة طبيعية تُضيء داخل الكراج بدون كهرباء",
    "✅ مثالي للفلل والمجمعات الفاخرة",
    "✅ إطار ألمنيوم مقاوم للصدأ والأملاح",
  ],
  roll: [
    "✅ يوفر أقصى استخدام لمساحة السقف",
    "✅ مناسب للمداخل ذات الارتفاع المحدود",
    "✅ أطول عمر افتراضي مع أدنى صيانة",
    "✅ سرعة فتح وإغلاق عالية للاستخدام المتكرر",
  ],
  sliding: [
    "✅ مثالي للمداخل الواسعة والفلل الكبيرة",
    "✅ حركة سلسة على بكرات معدنية مقاومة للتآكل",
    "✅ تصميم أنيق يناسب الواجهات العصرية",
    "✅ لا يتأثر بعطل الكهرباء — يمكن فتحه يدوياً",
  ],
};

const COLOR_NOTES: Record<string, string> = {
  أبيض:  "اللون الأبيض يعكس أشعة الشمس ويُقلل تسخين الكراج.",
  بيج:   "اللون البيج يتناسق مع معظم واجهات البيوت السعودية الكلاسيكية.",
  رمادي: "الرمادي خيار عصري محايد يتناغم مع أي واجهة.",
  أسود:  "الأسود يمنح الواجهة طابعاً فاخراً وجريئاً.",
  خشبي:  "التشطيب الخشبي يُضفي دفئاً وأصالة على الواجهة.",
  ذهبي:  "الذهبي خيار فاخر مميز يبرز جمال الواجهة.",
  فضي:   "الفضي يبدو حديثاً ومتطوراً مع أي تصميم معماري.",
  أزرق:  "الأزرق يُضيف لمسة مميزة وحيوية للواجهة.",
};

const MOTOR_NOTES: Record<string, string> = {
  "سيلفر":   "محرك سيلفر يوفر أداءً موثوقاً لعدد فتحات يومي معتدل.",
  "قياسي":   "المحرك القياسي مثالي للاستخدام اليومي العادي.",
  "بريميوم": "المحرك البريميوم أكثر هدوءاً وأطول عمراً مع ضمان ممتد.",
  "ذكي":     "المحرك الذكي يدعم التحكم عبر الهاتف وخاصية الإغلاق التلقائي.",
};

const PRICE_RANGES: Record<string, [number, number]> = {
  sectional: [3200, 6500],
  panorama:  [5500, 12000],
  roll:      [2500, 4800],
  sliding:   [4000, 9000],
};

const MOTOR_PRICE_ADD: Record<string, number> = {
  "سيلفر": 800, "قياسي": 600, "بريميوم": 1400, "ذكي": 2200,
};

// ── Main function ─────────────────────────────────────────────────────────────

export function getLocalRecommendation(input: RecommendationInput): LocalRecommendationResult {
  const doorKey = input.doorKey || "sectional";
  const area    = input.width * input.height;

  // Base score
  let score = DOOR_SCORES[doorKey] ?? 90;
  score += COLOR_BONUS[input.color] ?? 0;
  score += MOTOR_BONUS[input.motorType] ?? 0;

  // Size bonus: if area matches door type well
  if (doorKey === "sectional" && area >= 6 && area <= 16) score += 2;
  if (doorKey === "panorama"  && area >= 8)                score += 2;
  if (doorKey === "roll"      && input.height < 2.8)       score += 1;
  if (doorKey === "sliding"   && input.width > 4)          score += 2;

  score = Math.min(98, Math.max(80, score));

  // Recommendation text (3-4 sentences)
  const dimStr = `${input.width}م × ${input.height}م`;
  const sizeFit =
    area < 6  ? "الأبعاد الصغيرة تناسب هذا النوع بشكل ممتاز"
  : area < 12 ? "الأبعاد المثالية تجعل هذا النوع الخيار الأنسب"
  :             "للمساحة الواسعة هذا النوع يوفر أفضل أداء";

  const motorNote = MOTOR_NOTES[input.motorType] ?? "";
  const colorNote = COLOR_NOTES[input.color] ?? "";

  const text =
    `نُوصي بـ ${input.doorType} للفتحة ذات الأبعاد ${dimStr}. ` +
    `${sizeFit} مع تشطيب ${input.color} يُضفي جمالاً استثنائياً على الواجهة. ` +
    `${colorNote} ` +
    `${motorNote} ` +
    `تأتي هذه المنظومة مع ضمان البراك الشامل وخدمة ما بعد البيع في جميع مناطق المملكة.`;

  // Price
  const [baseMin, baseMax] = PRICE_RANGES[doorKey] ?? [3000, 6000];
  const motorAdd           = MOTOR_PRICE_ADD[input.motorType] ?? 600;
  const sizeMultiplier     = Math.max(1, area / 7.5);
  const priceMin = Math.round((baseMin + motorAdd) * sizeMultiplier / 100) * 100;
  const priceMax = Math.round((baseMax + motorAdd) * sizeMultiplier / 100) * 100;

  // Recommended alternatives
  const colorOptions: Record<string, string> = {
    sectional: "أبيض", panorama: "فضي", roll: "رمادي", sliding: "بيج",
  };
  const motorOptions: Record<string, string> = {
    sectional: "بريميوم", panorama: "ذكي", roll: "قياسي", sliding: "بريميوم",
  };

  return {
    text:             text.trim(),
    score,
    priceMin,
    priceMax,
    recommendedColor: colorOptions[doorKey] ?? "أبيض",
    recommendedMotor: motorOptions[doorKey] ?? "بريميوم",
    reasons:          DOOR_REASONS[doorKey] ?? [],
  };
}
