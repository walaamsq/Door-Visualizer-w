---
name: InSite Mobile App — Albarak Automatic Doors
description: Architecture decisions and sharp edges for the InSite Expo app at artifacts/mobile
---

# InSite Mobile App

## Stack
- Expo Router (Stack, not Tabs) — all wizard screens live in `app/(tabs)/` but `_layout.tsx` is a plain Stack with no tab bar
- No backend/Firebase — React context only (AppContext, in-memory)
- Gemini API via direct REST fetch (not @google/generative-ai package); key = `EXPO_PUBLIC_GEMINI_API_KEY`

## Navigation (wizard flow)
`/` → `/upload` → `/analysis` → `/door-selection` → `/customization` → `/visualization` → `/recommendation` → `/pricing` → `/quote`

All screens inside `app/(tabs)/`, routed via Stack layout.

## CRITICAL — Visualization screen blank-white bug
**Rule:** Phase in visualization.tsx MUST always initialize to "compose", never "preview".
**Why:** When phase starts as "preview" but `fadeAnim` (new Animated.Value(0)) hasn't been animated, all preview content has opacity=0 → blank white screen. This happens every time the user navigates back from visualization and pushes a new instance, because `generatedImageBase64` is still in context from the prior session.
**How to apply:** Always initialize phase as "compose". Show old `generatedImageBase64` as a "previous preview reference" card at the bottom of compose phase so the user can see it without a blank screen.

## Visualization — Canvas Compositor
- `components/GarageCompositor.tsx` — the main on-device compositor:
  - Renders house photo + door overlay (React Native Views + LinearGradient) at the Gemini-detected bounding box
  - User can drag the box to reposition, drag 4 corner handles to resize
  - Captures with `react-native-view-shot@4.0.3` (Expo SDK ~54 compatible version)
  - On web: `captureRef` returns a `data:` URI → strips prefix for base64
  - On native: `captureRef` returns `file://` URI → reads with `expo-file-system@~19.0.23`
- GarageCompositor must be lazy-mounted (React.lazy + React.Suspense + 60ms setTimeout gate) — its Animated values, gesture responders, and canvas ops crash if mounted synchronously on initial paint (Expo web)

## Gemini API Calls
- **Analysis**: `gemini-2.5-flash` vision — full `AnalysisResult`: `{garageDetected, width, height, openingType, houseStyle, facadeColor, recommendedDoorKey, arabicExplanation, confidence, box:{xPct,yPct,wPct,hPct}|null}`
- **Image generation**: `gemini-2.0-flash-preview-image-generation` (primary) → `gemini-2.5-flash` (fallback). Client-side only in imageGenerationService.ts.
- **Never use the API server for image generation** — server cannot read `EXPO_PUBLIC_` env vars at runtime
- `recommendedDoorKey` must be one of: `sectional | panorama | roll | sliding`

## AI image generation strategy — INPAINTING, not generation
**Rule:** Send ONLY the original house photo to Gemini. Do NOT send the GarageCompositor composite overlay.
**Why:** Sending the composite (colored overlay box) makes Gemini think it's working with a render/mockup, causing synthetic-looking output. The original real photo + precise bounding box coordinates + inpainting prompt framing produces photorealistic results where the door looks genuinely installed.
**Prompt framing:** "SURGICAL PHOTO EDITING — NOT image generation. Edit ONLY the garage opening pixel region. Touch NOTHING outside it. Result must be indistinguishable from a real photo taken after installation."
**Temperature cascade:** 0.4 (original-only) → 0.7 (original-only) → 0.6 (both images) → 0.5 (fallback model)
**Models:** gemini-2.0-flash-preview-image-generation (primary ×3 attempts) → gemini-2.5-flash (fallback)
**Per-door window handling:** panorama = always full glass; roll/sliding = always solid; sectional = use windowStyle param
**compositeBase64 is kept in VisualizationParams interface** for backward compat but not sent as primary image — only used as 3rd-attempt fallback reference

## Computer Vision — IS implemented
`analyzePropertyImage()` in `services/gemini.ts` sends the house photo to Gemini Vision and returns:
- `openingBox` {xPct, yPct, wPct, hPct} — bounding box of garage opening
- `width`, `height` — estimated physical dimensions in meters
- `recommendedDoorKey`, `houseStyle`, `facadeColor`, `confidence`
The box is saved via `setOpeningBox()` and used in GarageCompositor (`initialBox`) and imageGenerationService.ts (precise placement prompt).

## Pricing formula (all 6 components)
`doorPrice + colorPrice + windowPrice + motorPrice + framePrice(600) + installationPrice(1200) = total`
`calculatePrice()` in `doorTypes.ts` accepts `windowStyle` param. Window prices: "مسطر"=500, "زجاج بانوراما"=2000, "صلب بدون نوافذ"=0.
`AppContext.PriceBreakdown` includes: `doorPrice, motorPrice, customizationPrice, windowPrice, framePrice, installationPrice, total`.
`doorTypes.ts` imports `PriceBreakdown` type from `@/context/AppContext` — no circular dependency.

## Context state (AppContext)
- `dimensions: DimAnalysis|null` — `{width, height, openingType}` from analysis
- `openingBox: OpeningBox|null` — `{xPct,yPct,wPct,hPct}` (fractions 0..1) from Gemini, used as `initialBox` in GarageCompositor
- `analysisDetails: AnalysisDetails|null`
- `generatedImageBase64` — the captured composite/AI result; persists across navigation; displayed as "previous preview" reference in compose phase
- `clearGeneratedImage()` — available for explicitly clearing the generated image when needed

## Brand Colors (Albarak)
- Primary/Copper: `#A67C52`
- Background: `#F8F7F4`
- Dark: `#1B1B1B`
- Accent/Cream: `#D8C3A5`

## RTL
Per-component RTL only: `textAlign: 'right'`, `writingDirection: 'rtl'`, `flexDirection: 'row-reverse'`. No system-level forceRTL (causes Expo Go restart issues).

## Key Files
- `context/AppContext.tsx` — all wizard state including PriceBreakdown type
- `services/gemini.ts` — all Gemini REST calls (analysis + recommendation)
- `services/imageGenerationService.ts` — AI image generation (client-side, dual-model)
- `components/GarageCompositor.tsx` — canvas compositor (door overlay + drag-adjust + capture)
- `data/doorTypes.ts` — door types, colors, motors, window styles, pricing logic
- `constants/colors.ts` — Albarak brand colors (light theme only)

**Why:** RTL per-component avoids I18nManager restart requirement; fetch-based Gemini avoids RN compatibility issues with the SDK; canvas-based compositor avoids all server-side image generation API dependencies.
