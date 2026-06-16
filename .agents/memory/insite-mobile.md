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

## Gemini API Calls
- **Analysis**: `gemini-2.5-flash` vision — pass base64 image, get JSON `{width, height, openingType, confidence}`
- **Visualization**: `gemini-2.0-flash-exp` with `responseModalities: ["IMAGE"]` — image editing/generation
- **Recommendation**: `gemini-2.5-flash` text — returns JSON `{recommendation, score}`
- Base64 for images comes directly from `expo-image-picker` with `base64: true` option (no expo-file-system needed)

## Brand Colors (Albarak)
- Primary/Copper: `#A67C52`
- Background: `#F8F7F4`
- Dark: `#1B1B1B`
- Accent/Cream: `#D8C3A5`

## RTL
Per-component RTL only: `textAlign: 'right'`, `writingDirection: 'rtl'`, `flexDirection: 'row-reverse'`. No system-level forceRTL (causes Expo Go restart issues).

## Key Files
- `context/AppContext.tsx` — all wizard state
- `services/gemini.ts` — all Gemini REST calls
- `data/doorTypes.ts` — door types, colors, motors, pricing logic (`calculatePrice`)
- `constants/colors.ts` — Albarak brand colors (light theme only)

**Why:** RTL per-component avoids I18nManager restart requirement; fetch-based Gemini avoids RN compatibility issues with the SDK.
