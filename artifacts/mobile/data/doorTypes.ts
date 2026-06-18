import type { PriceBreakdown } from "@/context/AppContext";

export interface DoorType {
  key: string;
  nameAr: string;
  descAr: string;
  features: string[];
  basePrice: number;
  imagePath: any;
}

export const DOOR_TYPES: DoorType[] = [
  {
    key: "sectional",
    nameAr: "باب مقطعي أوتوماتيكي",
    descAr: "باب أمريكي رشائح معزول حرارياً، ثقيل الوزن، يتحمل الأحوال الجوية",
    features: ["عزل حراري عالي", "متعدد الأشكال", "يتحمل الأحوال الجوية", "سعر مناسب للجودة"],
    basePrice: 6500,
    imagePath: require("../assets/images/sectional_door.png"),
  },
  {
    key: "panorama",
    nameAr: "باب رشائح بانوراما",
    descAr: "ألومنيوم وزجاج، مظهر فاخر ومميز، متعدد ألوان الزجاج",
    features: ["زجاج بانوراما فاخر", "ألومنيوم عالي الجودة", "ألوان زجاج متعددة", "إضاءة طبيعية"],
    basePrice: 8500,
    imagePath: require("../assets/images/panorama_door.png"),
  },
  {
    key: "roll",
    nameAr: "باب رول أوتوماتيكي",
    descAr: "خفيف الوزن، سهل الاستخدام، يعمل يدوياً وأوتوماتيكياً",
    features: ["خفيف الوزن", "سعر اقتصادي", "يدوي وأوتوماتيكي", "متعدد الألوان"],
    basePrice: 3500,
    imagePath: require("../assets/images/hero_door.png"),
  },
  {
    key: "sliding",
    nameAr: "بوابة سحابة أوتوماتيكية",
    descAr: "للفلل والمحلات، قوية ومتينة، تتحمل الظروف البيئية للشرق الأوسط",
    features: ["قوة ومتانة عالية", "مقاومة الرياح", "سهولة التشغيل", "أقفال خاصة للأمان"],
    basePrice: 7000,
    imagePath: require("../assets/images/hero_door.png"),
  },
];

export function getDoorByKey(key: string): DoorType | undefined {
  return DOOR_TYPES.find((d) => d.key === key);
}

export const COLORS = [
  { nameAr: "أبيض",  hex: "#F5F5F0", extraPrice: 0 },
  { nameAr: "أسود",  hex: "#1B1B1B", extraPrice: 500 },
  { nameAr: "رمادي", hex: "#808080", extraPrice: 300 },
  { nameAr: "بيج",   hex: "#D8C3A5", extraPrice: 0 },
  { nameAr: "خشبي",  hex: "#8B5E3C", extraPrice: 800 },
];

export const WINDOW_STYLES = [
  { nameAr: "مسطر",           key: "flat",     extraPrice: 500  },
  { nameAr: "زجاج بانوراما", key: "panorama", extraPrice: 2000 },
  { nameAr: "صلب بدون نوافذ", key: "solid",    extraPrice: 0    },
];

export const MOTOR_TYPES = [
  { nameAr: "محرك قياسي", key: "standard", extraPrice: 2500, descAr: "موثوق وسهل الصيانة" },
  { nameAr: "محرك ذكي",   key: "smart",    extraPrice: 4000, descAr: "تحكم عبر الهاتف وتقنية IoT" },
];

export const FRAME_PRICE       = 600;
export const INSTALLATION_PRICE = 1200;

export function calculatePrice(params: {
  doorKey:     string;
  width:       number;
  height:      number;
  colorName:   string;
  motorKey:    string;
  windowStyle: string;
}): PriceBreakdown {
  const door = getDoorByKey(params.doorKey);
  if (!door) {
    return { doorPrice: 0, motorPrice: 0, customizationPrice: 0, windowPrice: 0, framePrice: 0, installationPrice: 0, total: 0 };
  }

  const baseArea      = 3 * 2.5;
  const actualArea    = params.width * params.height;
  const dimFactor     = Math.max(1, actualArea / baseArea);
  const doorPrice     = Math.round(door.basePrice * dimFactor);

  const motor         = MOTOR_TYPES.find((m) => m.key === params.motorKey);
  const motorPrice    = motor ? motor.extraPrice : 2500;

  const colorObj           = COLORS.find((c) => c.nameAr === params.colorName);
  const customizationPrice = colorObj ? colorObj.extraPrice : 0;

  const windowObj   = WINDOW_STYLES.find((w) => w.nameAr === params.windowStyle);
  const windowPrice = windowObj ? windowObj.extraPrice : 0;

  const framePrice        = FRAME_PRICE;
  const installationPrice = INSTALLATION_PRICE;

  const total = doorPrice + motorPrice + customizationPrice + windowPrice + framePrice + installationPrice;

  return { doorPrice, motorPrice, customizationPrice, windowPrice, framePrice, installationPrice, total };
}
