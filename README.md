<div dir="rtl">

# InSite — أبواب البراك الأوتوماتيكية

**شاهد بابك قبل أن تشتريه.**

منصة ذكاء اصطناعي متكاملة تُمكّن العملاء من تصور أبواب الكراج على منازلهم الحقيقية بدقة احترافية — قبل اتخاذ قرار الشراء.

---

</div>

<div dir="ltr">

# InSite — Albarak Automatic Doors

**See your door before you buy it.**

An AI-powered mobile platform that lets customers visualize garage doors on their real homes with photorealistic accuracy — before making a purchase decision.

</div>

---

<div align="center">

![InSite Banner](./artifacts/mobile/assets/images/hero_door.png)

[![Expo](https://img.shields.io/badge/Expo-54-black?logo=expo)](https://expo.dev)
[![React Native](https://img.shields.io/badge/React_Native-0.76-61DAFB?logo=react)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript)](https://www.typescriptlang.org)
[![Gemini AI](https://img.shields.io/badge/Gemini_AI-2.5_Flash-4285F4?logo=google)](https://ai.google.dev)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs)](https://nodejs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Drizzle_ORM-336791?logo=postgresql)](https://www.postgresql.org)

</div>

---

## 🌐 Arabic / العربية

<details open>
<summary><strong>اقرأ بالعربية</strong></summary>

<div dir="rtl">

### المشكلة

يواجه عملاء مصانع الأبواب الأوتوماتيكية قرارًا صعبًا: شراء باب كراج بآلاف الريالات دون القدرة على رؤية كيف سيبدو على منزلهم فعليًا. نتيجة ذلك:

- قرارات شراء مبنية على الخمن
- معدلات مرتفعة للتغيير والإرجاع
- ثقة منخفضة تُبطئ قرار الشراء
- صعوبة في تقديم عروض أسعار دقيقة دون قياسات ميدانية

### الحل

**InSite** هي منصة موبايل ذكية تجمع بين **رؤية الحاسوب** و**توليد الصور بالذكاء الاصطناعي** لتقديم تجربة بصرية فائقة الواقعية:

1. يلتقط العميل صورة لواجهة منزله
2. يحلل الذكاء الاصطناعي الصورة ويكتشف فتحة الكراج ويُقدّر الأبعاد
3. يختار العميل نوع الباب واللون والتشطيب
4. يولّد الذكاء الاصطناعي صورة واقعية تُظهر الباب مُركّبًا فعليًا
5. يُصدر التطبيق عرض سعر فوريًا دقيقًا

### المميزات الرئيسية

| الميزة | الوصف |
|---|---|
| 🔍 **تحليل ذكي للصورة** | Gemini Vision يكتشف فتحة الكراج، يُقدّر الأبعاد، ويحلل طراز المنزل |
| 🎨 **تصور واقعي** | توليد صورة فوتوغرافية واقعية بعد التركيب — لا مؤثرات، لا رسوم CGI |
| 📐 **دقة القياس** | كشف الحواف بتصحيح المنظور، مقارنة بعناصر مرجعية (أبواب، سيارات، نوافذ) |
| 💰 **عرض سعر فوري** | حساب تلقائي للسعر بناءً على الأبعاد الحقيقية والمواصفات المختارة |
| 🚪 **4 أنواع أبواب** | مقطعي — بانوراما — رول — سحابة |
| 🎨 **8 ألوان + 3 تشطيبات** | أبيض — أسود — رمادي — بيج — خشبي — ذهبي — فضي — أزرق |
| ⚙️ **نوعا محرك** | قياسي ومحرك ذكي IoT |
| 🌙 **وضع مظلم** | دعم كامل للوضع الفاتح والداكن |
| 🇸🇦 **واجهة عربية RTL** | مبنية للسوق السعودي بالكامل |

### مسار المستخدم (9 خطوات)

```
① رفع الصورة  →  ② التحليل بالذكاء الاصطناعي  →  ③ اختيار الباب
→  ④ تخصيص اللون والتشطيب  →  ⑤ التصور الواقعي
→  ⑥ توصية الذكاء الاصطناعي  →  ⑦ عرض السعر  →  ⑧ تقديم الطلب
```

### تقنية الذكاء الاصطناعي ورؤية الحاسوب

#### مرحلة التحليل — `Gemini 2.5 Flash`
- **كشف الفتحة**: يحدد حواف فتحة الكراج بدقة عالية (يسار، يمين، أعلى، أسفل) كنسبة من أبعاد الصورة
- **تحليل الطراز المعماري**: يُعرّف طراز المنزل (عصري، كلاسيكي، فلا) ولون الواجهة
- **تصحيح المنظور**: يُعدّل الأبعاد بناءً على زاوية التصوير
- **العناصر المرجعية**: يستخدم أبواب الدخول (0.9م)، النوافذ (1.2م)، السيارات (1.8م) لمعايرة الأبعاد الحقيقية
- **درجة الثقة**: يُصدر تقريرًا بدرجة دقة القياس وسبب التقييم

#### مرحلة التوليد — `Gemini 2.0 Flash Preview Image Generation`
- **استراتيجية inpainting**: يُرسَل صورة المنزل الأصلية فقط، ويُطلب من الذكاء الاصطناعي "ملء الفراغ" بباب حقيقي
- **قفل اللون**: يُكرّر اللون المحدد 4 مرات في البرومبت مع قيم RAL وHex لمنع تجاوز الذكاء الاصطناعي للاختيار
- **مطابقة الإضاءة**: يقرأ اتجاه الشمس ودرجة حرارة اللون من الصورة الأصلية
- **دمج الحواف**: يُدمج إطار الباب مع جدار المبنى بدون حواف ظاهرة أو تأثيرات اللصق

</div>

</details>

---

## 🌐 English

<details open>
<summary><strong>Read in English</strong></summary>

### The Problem

Customers at automatic door factories face a difficult decision: spending thousands of SAR on a garage door without being able to see how it will look on their actual home. This results in:

- Purchase decisions made on guesswork
- High rates of order changes and returns
- Low customer confidence that slows conversion
- Difficulty providing accurate quotes without on-site measurements

### The Solution

**InSite** is an intelligent mobile platform combining **computer vision** and **AI image generation** to deliver a photorealistic visualization experience:

1. Customer photographs their home's facade
2. AI analyzes the image, detects the garage opening, and estimates dimensions
3. Customer selects door type, color, finish, and motor
4. AI generates a photorealistic image showing the door as if already installed
5. App produces an instant, accurate quote

### Key Features

| Feature | Description |
|---|---|
| 🔍 **AI Scene Analysis** | Gemini Vision detects the garage opening, estimates dimensions, and analyzes architectural style |
| 🎨 **Photorealistic Visualization** | Generates a photographic-quality "after installation" image — no CGI, no compositing overlay |
| 📐 **Measurement Accuracy** | Edge detection with perspective correction and real-world reference objects (doors, cars, windows) |
| 💰 **Instant Quote** | Automatic price calculation from real dimensions and selected specifications |
| 🚪 **4 Door Types** | Sectional · Panoramic Glass · Roll-Up · Sliding Gate |
| 🎨 **8 Colors + 3 Finishes** | White · Black · Grey · Beige · Woodgrain · Gold · Silver · Navy |
| ⚙️ **2 Motor Options** | Standard and Smart IoT motor |
| 🌙 **Light & Dark Mode** | Full system appearance support |
| 🇸🇦 **Arabic RTL UI** | Built entirely for the Saudi Arabian market |

### User Flow (9 Steps)

```
① Upload photo  →  ② AI analysis  →  ③ Select door type
→  ④ Customize color & finish  →  ⑤ AI photorealistic preview
→  ⑥ AI recommendation  →  ⑦ Price quote  →  ⑧ Submit request
```

### AI & Computer Vision Explanation

#### Analysis Phase — `Gemini 2.5 Flash`

The analysis model performs a multi-step reasoning pipeline:

1. **Opening Detection**: Identifies the exact pixel boundaries of the garage opening (left, right, top, bottom edges) as a percentage of image dimensions
2. **Perspective Correction**: Adjusts dimension estimates based on camera angle (straight-on vs. angled)
3. **Reference Object Calibration**: Uses standard doors (~0.9m), windows (~1.2m), parked cars (~1.8m), and brick courses (~3.0m floor height) to calibrate real-world scale
4. **Architectural Analysis**: Identifies house style and facade colour for door recommendation
5. **Confidence Scoring**: Returns a confidence percentage and explanation of what helped or hindered the measurement

The model uses `thinkingBudget: 8000` tokens — it reasons deeply before answering, prioritizing accuracy over speed.

#### Visualization Phase — `Gemini 2.0 Flash Preview Image Generation`

The image generation uses a true **inpainting** approach:

- **Single-image inpainting** (primary): Only the original house photo is sent. The model is instructed to *fill the void* — the empty garage opening — with a real door. This prevents the "pasted-on" overlay artifact.
- **Color locking**: The user's selected color is stated 4× in the prompt with RAL code and hex value, explicitly prohibiting the AI from overriding it based on scene lighting.
- **Scene-derived lighting**: The model reads sun direction, light colour temperature, and wall texture from the photograph before rendering, then applies matching shadows and highlights to the door surface.
- **Depth integration**: The door is rendered 15–20 cm inside the wall opening, with a visible depth reveal at the jamb edges — not placed on the surface.
- **5-attempt cascade**: Multiple attempts with varying temperature ensure a result is produced even if early attempts fail.

</details>

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Mobile App** | React Native + Expo 54 + Expo Router |
| **Language** | TypeScript 5.9 |
| **API Server** | Node.js 24 + Express 5 |
| **Database** | PostgreSQL + Drizzle ORM |
| **Validation** | Zod v4 + drizzle-zod |
| **AI — Analysis** | Google Gemini 2.5 Flash |
| **AI — Image Generation** | Google Gemini 2.0 Flash Preview Image Generation |
| **Local State** | AsyncStorage |
| **Device APIs** | expo-image-picker · expo-file-system · expo-haptics |
| **Monorepo** | pnpm workspaces |
| **API Codegen** | Orval (OpenAPI → React Query hooks + Zod) |
| **Logging** | Pino + pino-http |

### Repository Structure

```
insite/
├── artifacts/
│   ├── mobile/              # React Native + Expo app
│   │   ├── app/(tabs)/      # 9-screen wizard (Expo Router)
│   │   ├── components/      # GarageCompositor, BeforeAfterSlider, …
│   │   ├── services/        # gemini.ts · imageGenerationService.ts
│   │   ├── data/            # doorTypes.ts — catalog + pricing
│   │   └── context/         # AppContext — global wizard state
│   └── api-server/          # Express 5 API
│       └── src/routes/      # /api/visualize · /api/healthz
├── lib/
│   ├── db/                  # Drizzle schema + migrations
│   ├── api-spec/            # OpenAPI YAML → source of truth
│   ├── api-zod/             # Generated Zod schemas
│   └── api-client-react/    # Generated React Query hooks
└── scripts/                 # Shared utility scripts
```

---

## 🚀 Installation & Setup

### Prerequisites

- Node.js 24+
- pnpm 9+
- Expo Go app (iOS / Android) — for mobile testing
- PostgreSQL database
- Google Gemini API key

### 1. Clone the repository

```bash
git clone https://github.com/your-org/insite-albarak.git
cd insite-albarak
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Set environment variables

Create a `.env` file in the root (see `.env.example`):

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/insite

# Gemini AI (required for analysis and visualization)
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_api_key_here
```

> **Get a Gemini API key**: [Google AI Studio](https://aistudio.google.com/app/apikey)

### 4. Push database schema

```bash
pnpm --filter @workspace/db run push
```

### 5. (Optional) Regenerate API client

If you modify the OpenAPI spec:

```bash
pnpm --filter @workspace/api-spec run codegen
```

---

## ▶️ Running the App

### Start the API server

```bash
pnpm --filter @workspace/api-server run dev
```

API runs on **port 5000** → accessible at `http://localhost:5000/api`

### Start the mobile app

```bash
pnpm --filter @workspace/mobile run start
```

Then:
- Scan the QR code with **Expo Go** on your phone
- Press `i` for iOS simulator / `a` for Android emulator
- Press `w` for web preview

### Full typecheck

```bash
pnpm run typecheck
```

---

## 📱 Usage Steps

| Step | Screen | Description |
|---|---|---|
| 1 | **Home** | Welcome screen with brand introduction |
| 2 | **Upload** | Take a photo or pick from gallery |
| 3 | **Analysis** | AI detects the opening, estimates dimensions with confidence score |
| 4 | **Door Selection** | Choose from 4 door types with pricing |
| 5 | **Customization** | Select color, window style, and motor type |
| 6 | **Visualization** | AI generates photorealistic preview — drag to adjust, capture result |
| 7 | **Recommendation** | AI explains why the chosen configuration suits the home |
| 8 | **Quote** | Detailed price breakdown with SAR pricing |
| 9 | **Request** | Submit inquiry to Albarak sales team |

---

## 📸 Screenshots

Screenshots will be added in the production release.

---

## 🏗️ Architecture Diagram

```
┌─────────────────────────────────────────────────────────┐
│                 Customer's Phone                        │
│            React Native + Expo (iOS/Android)            │
│                                                         │
│  📷 Photo  →  AI Analysis  →  Door Selector  →  Preview │
│                    │                              │      │
└────────────────────┼──────────────────────────────┼─────┘
                     │                              │
                     ▼                              ▼
          ┌─────────────────┐            ┌──────────────────┐
          │  Gemini 2.5     │            │  Gemini 2.0      │
          │  Flash          │            │  Flash Preview   │
          │                 │            │  Image Gen       │
          │  • Detect gap   │            │                  │
          │  • Measure dims │            │  • Inpainting    │
          │  • Style + color│            │  • Color-locked  │
          │  • Confidence % │            │  • Photorealistic│
          └────────┬────────┘            └──────────────────┘
                   │
                   ▼
          ┌─────────────────┐
          │  API Server     │
          │  Express 5      │
          │  Node.js 24     │
          ├─────────────────┤
          │  PostgreSQL     │
          │  Drizzle ORM    │
          └─────────────────┘
```

---

## 👥 Team — فريق العمل

| الاسم / Name | الدور / Role |
|---|---|
| مريم الناجم | مطور تطبيقات الويب |
| ولاء الصقر | مطور تطبيقات الويب |
| مريم الرشيدي | بحث وتطوير الفكرة |
| وجود الحامد | بحث وتطوير الفكرة |

> Built for **Albarak Automatic Doors** — Kingdom of Saudi Arabia 🇸🇦

---

## 📋 Door Catalog

| Door Type | Base Price (SAR) | Best For |
|---|---|---|
| Sectional Overhead | 6,500 | Residential homes — modern and classic |
| Panoramic Glass | 8,500 | Premium villas — luxury facades |
| Roll-Up | 3,500 | Commercial — economical choice |
| Sliding Gate | 7,000 | Large villas — wide driveways |

*Prices adjust automatically based on the actual opening dimensions detected by AI.*

---

## 📄 License

MIT License © 2026 Albarak Automatic Doors — Kingdom of Saudi Arabia.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.

---

<div align="center">

**Developed by Team Logix 🚀**

</div>

---

<div align="center">

**InSite** · أبواب البراك الأوتوماتيكية · المملكة العربية السعودية

*Powered by Google Gemini AI*

</div>
