---
name: InSite Mobile App — Albarak Automatic Doors
description: Architecture decisions and sharp edges for the InSite Expo app at artifacts/mobile
---

# InSite Mobile App

## Stack
- Expo Router (Stack, not Tabs) — all wizard screens live in `app/(tabs)/` but `_layout.tsx` is a plain Stack with no tab bar
- No backend/Firebase — AsyncStorage only (local persistence)
- Gemini API via direct REST fetch (not @google/generative-ai package); key = `EXPO_PUBLIC_GEMINI_API_KEY`

## Navigation (wizard flow)
`/` → `/upload` → `/analysis` → `/door-selection` → `/customization` → `/visualization` → `/recommendation` → `/pricing` → `/quote`

All screens inside `app/(tabs)/`, routed via Stack layout.

## Visualization — Canvas Compositor (NO OpenAI, NO server image generation)
- `components/GarageCompositor.tsx` — the main on-device compositor:
  - Renders house photo + door overlay (React Native Views + LinearGradient) at the Gemini-detected bounding box
  - User can drag the box to reposition, drag 4 corner handles to resize
  - Captures with `react-native-view-shot@4.0.3` (Expo SDK ~54 compatible version)
  - On web: `captureRef` returns a `data:` URI → strips prefix for base64
  - On native: `captureRef` returns `file://` URI → reads with `expo-file-system@~19.0.23`
- `PremiumCard` style prop changed to `StyleProp<ViewStyle>` (accepts arrays)

## Gemini API Calls
- **Analysis**: `gemini-2.5-flash` vision — full `AnalysisResult`: `{garageDetected, width, height, openingType, houseStyle, facadeColor, recommendedDoorKey, arabicExplanation, confidence, box:{xPct,yPct,wPct,hPct}|null}`
- **Recommendation**: `gemini-2.5-flash` text — returns JSON `{recommendation, score}`
- Key from `EXPO_PUBLIC_GEMINI_API_KEY` (works because Expo bundles it at build time)
- **Never use the API server for image generation** — server cannot read `EXPO_PUBLIC_` env vars at runtime
- `recommendedDoorKey` must be one of: `sectional | panorama | roll | sliding` — prompt explicitly enforces this

## Context state (AppContext)
- `dimensions: DimAnalysis|null` — `{width, height, openingType}` from analysis
- `openingBox: OpeningBox|null` — `{xPct,yPct,wPct,hPct}` (fractions 0..1) from Gemini, used as `initialBox` in GarageCompositor
- `analysisDetails: AnalysisDetails|null` — `{houseStyle, facadeColor, arabicExplanation, aiRecommendedDoor, confidence, garageDetected}`
- `generatedImageBase64` — the captured composite; drives the BeforeAfterSlider in visualization.tsx

## Analysis Screen design
- Shows house photo with "تم اكتشاف الكراج" badge (green/red depending on `garageDetected`)
- AI tag + confidence percentage badge
- Dark card with big dimension numbers (العرض / الارتفاع / نوع الفتحة) + inline "تعديل الأبعاد يدوياً" button
- House style + facade color info row
- Arabic AI explanation card
- Recommended door card with features
- "اعتماد والمتابعة" → saves all to context → navigates to door-selection
- No modal for initial results (inline display); modal only for manual dimension editing

## Door-selection Screen
- Reads `analysisDetails.aiRecommendedDoor` from context → shows copper badge "موصى به بالذكاء الاصطناعي"
- Auto-pre-selects the AI recommended door if no manual selection exists
- Heading changed to "الأبواب المناسبة لمقاس كراجك" (per spec)

## Key Arabic labels (per spec)
- Visualization compositor button: "توليد المعاينة"
- Visualization preview subtitle: "المعاينة المولّدة"

## Brand Colors (Albarak)
- Primary/Copper: `#A67C52`
- Background: `#F8F7F4`
- Dark: `#1B1B1B`
- Accent/Cream: `#D8C3A5`

## RTL
Per-component RTL only: `textAlign: 'right'`, `writingDirection: 'rtl'`, `flexDirection: 'row-reverse'`. No system-level forceRTL (causes Expo Go restart issues).

## Key Files
- `context/AppContext.tsx` — all wizard state (including openingBox)
- `services/gemini.ts` — all Gemini REST calls
- `components/GarageCompositor.tsx` — canvas compositor (door overlay + drag-adjust + capture)
- `components/DoorVisualizer.tsx` — old fixed-position door renderer (still used on analysis preview)
- `data/doorTypes.ts` — door types, colors, motors, pricing logic (`calculatePrice`)
- `constants/colors.ts` — Albarak brand colors (light theme only)

**Why:** RTL per-component avoids I18nManager restart requirement; fetch-based Gemini avoids RN compatibility issues with the SDK; canvas-based compositor avoids all server-side image generation API dependencies.
