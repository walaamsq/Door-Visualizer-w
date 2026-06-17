import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";
import { ProgressHeader } from "@/components/ProgressHeader";
import GarageCompositor, { type Box } from "@/components/GarageCompositor";
import { getDoorByKey } from "@/data/doorTypes";
import { generateDoorVisualization } from "@/services/imageGenerationService";


const { width: SCREEN_WIDTH } = Dimensions.get("window");

const COLOR_HEX: Record<string, string> = {
  أبيض: "#F5F5F5", بيج: "#D8C3A5", رمادي: "#9E9E9E",
  أسود: "#212121", خشبي: "#8B5E3C", ذهبي: "#FFC107",
  فضي: "#CFD8DC", أزرق: "#1565C0",
};

type Phase = "compose" | "enhancing" | "preview";

export default function VisualizationScreen() {
  const colors  = useColors();
  const router  = useRouter();
  const {
    originalImageUri,
    originalImageBase64,
    openingBox,
    dimensions,
    selectedDoor,
    selectedColor,
    selectedWindowStyle,
    generatedImageBase64,
    setGeneratedImage,
  } = useApp();

  // ── Phase state ────────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<Phase>(() =>
    generatedImageBase64 ? "preview" : "compose"
  );

  // compositeB64: local render from GarageCompositor (instant, shown immediately)
  const compositeRef   = useRef<string | null>(null);
  const [compositeB64, setCompositeB64] = useState<string | null>(null);

  // aiB64: AI-enhanced result (replaces composite when ready; null = use composite)
  const [aiB64,    setAiB64]    = useState<string | null>(null);
  const [aiError,  setAiError]  = useState<string | null>(null);
  const [aiDone,   setAiDone]   = useState<boolean>(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;

  const compositorWidth = SCREEN_WIDTH - 24;
  const door     = selectedDoor ? getDoorByKey(selectedDoor) : null;
  const colorHex = COLOR_HEX[selectedColor] ?? colors.copper;

  // On mount: if a generated image already exists in context, restore preview state
  useEffect(() => {
    if (generatedImageBase64 && phase === "compose") {
      setAiB64(generatedImageBase64);
      setAiDone(true);
      setPhase("preview");
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const defaultBox: Box = { xPct: 0.18, yPct: 0.32, wPct: 0.62, hPct: 0.48 };
  const initialBox: Box = openingBox
    ? {
        xPct: Math.max(0, Math.min(0.85, openingBox.xPct)),
        yPct: Math.max(0, Math.min(0.85, openingBox.yPct)),
        wPct: Math.max(0.15, Math.min(0.90, openingBox.wPct)),
        hPct: Math.max(0.15, Math.min(0.90, openingBox.hPct)),
      }
    : defaultBox;

  // ── Called by GarageCompositor once the local composite is ready ───────────
  const handleCapture = useCallback(
    async (compositeBase64: string) => {
      // 1. Immediately store composite and show enhancing UI — no blank screen
      compositeRef.current = compositeBase64;
      setCompositeB64(compositeBase64);
      setAiB64(null);
      setAiError(null);
      setAiDone(false);
      setPhase("enhancing");
      fadeAnim.setValue(0);
      Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }).start();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      if (!selectedDoor || !selectedColor) {
        // No door selected — just show composite
        setGeneratedImage(compositeBase64);
        setAiDone(true);
        setPhase("preview");
        return;
      }

      try {
        const result = await generateDoorVisualization({
          // Original house photo as scene base — gives AI full lighting/environment context
          originalImageBase64: originalImageBase64 ?? undefined,
          originalMimeType:    "image/jpeg",
          // Composite for exact door placement reference
          compositeBase64,
          compositeMimeType:   "image/jpeg",
          // Selection
          doorKey:     selectedDoor,
          color:       selectedColor,
          windowStyle: selectedWindowStyle ?? "",
          width:       dimensions?.width  ?? 3.0,
          height:      dimensions?.height ?? 2.1,
          // Bounding box so AI knows exact door region as percentages
          openingBox:  openingBox ?? undefined,
        });

        if (result.base64 && !result.isMock) {
          setAiB64(result.base64);
          setGeneratedImage(result.base64);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else {
          // AI unavailable — save composite as the result
          setAiB64(null);
          setGeneratedImage(compositeBase64);
          setAiError(result.mockReason ?? null);
        }
      } catch {
        // Network / unexpected error — fall back to composite silently
        setAiB64(null);
        setGeneratedImage(compositeBase64);
        setAiError("تعذّر الاتصال بالذكاء الاصطناعي");
      } finally {
        setAiDone(true);
        setPhase("preview");
        fadeAnim.setValue(0);
        Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
      }
    },
    [
      selectedDoor, selectedColor, selectedWindowStyle, dimensions,
      originalImageBase64, openingBox,
      setGeneratedImage, fadeAnim,
    ]
  );

  const handleRedo = useCallback(() => {
    setCompositeB64(null);
    compositeRef.current = null;
    setAiB64(null);
    setAiError(null);
    setAiDone(false);
    setPhase("compose");
    fadeAnim.setValue(0);
  }, [fadeAnim]);

  if (!originalImageUri || !selectedDoor) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <ProgressHeader step={5} title="التصور المرئي" />
        <View style={styles.empty}>
          <Ionicons name="alert-circle-outline" size={48} color={colors.mutedForeground} />
          <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
            لا توجد بيانات كافية. يرجى العودة وإعادة المحاولة.
          </Text>
        </View>
      </View>
    );
  }

  // The image to display: prefer AI result → composite → cached context value
  const displayB64  = aiB64 ?? compositeB64 ?? generatedImageBase64;
  const isAiResult  = !!aiB64 && aiDone;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={5} title="التصور المرئي" />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >

        {/* ── COMPOSE phase ── */}
        {phase === "compose" && (
          <>
            <View style={styles.instructionRow}>
              <View style={[styles.badge, { backgroundColor: `${colors.copper}18`, borderColor: `${colors.copper}40` }]}>
                <Ionicons name="move" size={13} color={colors.copper} />
                <Text style={[styles.badgeText, { color: colors.copper }]}>
                  {openingBox ? "تم اكتشاف الفتحة تلقائياً" : "اضبط موضع الباب"}
                </Text>
              </View>
            </View>

            <GarageCompositor
              propertyUri={originalImageUri}
              doorKey={selectedDoor}
              color={selectedColor}
              windowStyle={selectedWindowStyle}
              initialBox={initialBox}
              containerWidth={compositorWidth}
              realWidthM={dimensions?.width}
              realHeightM={dimensions?.height}
              onCapture={handleCapture}
            />
          </>
        )}

        {/* ── ENHANCING phase: always show composite + progress bar (no white screen) ── */}
        {phase === "enhancing" && (
          <Animated.View style={[styles.gap16, { opacity: fadeAnim }]}>

            {/* Header */}
            <View style={[styles.enhancingCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <ActivityIndicator color={colors.copper} size="small" />
              <View style={styles.enhancingTextCol}>
                <Text style={[styles.enhancingTitle, { color: colors.foreground }]}>
                  الذكاء الاصطناعي يحسّن الصورة
                </Text>
                <Text style={[styles.enhancingSubtitle, { color: colors.mutedForeground }]}>
                  يتم مطابقة الإضاءة والظلال والمواد بالصورة الأصلية…
                </Text>
              </View>
            </View>

            {/* Always show the composite — never blank */}
            {(compositeB64 ?? generatedImageBase64) ? (
              <View style={[styles.previewCard, { borderColor: colors.border }]}>
                <View style={[styles.processingOverlay, { borderColor: colors.border }]}>
                  <Text style={[styles.processingBadge, { color: colors.copper, backgroundColor: `${colors.copper}18` }]}>
                    جارٍ المعالجة…
                  </Text>
                </View>
                <Image
                  source={{ uri: `data:image/jpeg;base64,${compositeB64 ?? generatedImageBase64}` }}
                  style={[styles.previewImg, { width: compositorWidth, opacity: 0.65 }]}
                  contentFit="cover"
                />
              </View>
            ) : null}

            <Text style={[styles.enhancingNote, { color: colors.mutedForeground }]}>
              قد تستغرق العملية 15–30 ثانية. يمكنك الانتظار أو العودة لاحقاً.
            </Text>
          </Animated.View>
        )}

        {/* ── PREVIEW phase ── */}
        {phase === "preview" && displayB64 && (
          <Animated.View style={[styles.gap16, { opacity: fadeAnim }]}>

            {/* Quality badge */}
            {isAiResult ? (
              <View style={[styles.qualityBadge, { backgroundColor: `${colors.copper}18`, borderColor: `${colors.copper}40` }]}>
                <Ionicons name="sparkles" size={13} color={colors.copper} />
                <Text style={[styles.qualityText, { color: colors.copper }]}>
                  صورة واقعية بالذكاء الاصطناعي
                </Text>
              </View>
            ) : aiError ? (
              <View style={[styles.qualityBadge, { backgroundColor: "#FF6B3318", borderColor: "#FF6B3340" }]}>
                <Ionicons name="warning-outline" size={13} color="#FF6B33" />
                <Text style={[styles.qualityText, { color: "#FF6B33" }]}>
                  معاينة محلية — تحقق من مفتاح Gemini API
                </Text>
              </View>
            ) : (
              <View style={[styles.qualityBadge, { backgroundColor: `${colors.mutedForeground}14`, borderColor: `${colors.mutedForeground}30` }]}>
                <Ionicons name="image-outline" size={13} color={colors.mutedForeground} />
                <Text style={[styles.qualityText, { color: colors.mutedForeground }]}>
                  معاينة محلية
                </Text>
              </View>
            )}

            {/* Main image */}
            <View style={[styles.previewCard, { borderColor: colors.border }]}>
              <Image
                source={{ uri: `data:image/jpeg;base64,${displayB64}` }}
                style={[styles.previewImg, { width: compositorWidth }]}
                contentFit="cover"
              />

              {/* Before / After comparison */}
              <View style={styles.compareRow}>
                <View style={styles.thumbWrapper}>
                  <Image
                    source={{ uri: originalImageUri }}
                    style={styles.thumb}
                    contentFit="cover"
                  />
                  <Text style={[styles.thumbLabel, { color: colors.mutedForeground }]}>قبل</Text>
                </View>

                <View style={[styles.compareArrow, { backgroundColor: `${colors.copper}18` }]}>
                  <Ionicons name="arrow-back" size={16} color={colors.copper} />
                </View>

                <View style={styles.thumbWrapper}>
                  <Image
                    source={{ uri: `data:image/jpeg;base64,${displayB64}` }}
                    style={[styles.thumb, styles.thumbAfter]}
                    contentFit="cover"
                  />
                  <Text style={[styles.thumbLabel, { color: colors.copper, fontWeight: "700" }]}>بعد</Text>
                </View>
              </View>
            </View>

            {/* Specs strip */}
            <View style={[styles.specsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.specItem}>
                <View style={[styles.colorDot, { backgroundColor: colorHex, borderColor: colors.border }]} />
                <Text style={[styles.specVal, { color: colors.copper }]}>{selectedColor}</Text>
                <Text style={[styles.specLabel, { color: colors.mutedForeground }]}>اللون</Text>
              </View>
              <View style={[styles.specDivider, { backgroundColor: colors.border }]} />
              <View style={styles.specItem}>
                <Text style={[styles.specVal, { color: colors.copper }]}>{door?.nameAr}</Text>
                <Text style={[styles.specLabel, { color: colors.mutedForeground }]}>النوع</Text>
              </View>
              <View style={[styles.specDivider, { backgroundColor: colors.border }]} />
              <View style={styles.specItem}>
                <Text style={[styles.specVal, { color: colors.copper }]}>
                  {dimensions?.width ?? "—"}م × {dimensions?.height ?? "—"}م
                </Text>
                <Text style={[styles.specLabel, { color: colors.mutedForeground }]}>الأبعاد</Text>
              </View>
            </View>

            {/* CTA */}
            <TouchableOpacity
              style={[styles.nextBtn, { backgroundColor: colors.copper }]}
              onPress={() => router.push("/(tabs)/recommendation")}
              activeOpacity={0.85}
            >
              <Ionicons name="arrow-back" size={22} color="#fff" style={{ marginLeft: 8 }} />
              <Text style={styles.nextBtnText}>التالي — التوصية</Text>
            </TouchableOpacity>

            {/* Redo */}
            <TouchableOpacity
              style={[styles.regenBtn, { borderColor: colors.border }]}
              onPress={handleRedo}
              activeOpacity={0.8}
            >
              <Ionicons name="create-outline" size={16} color={colors.mutedForeground} />
              <Text style={[styles.regenText, { color: colors.mutedForeground }]}>إعادة ضبط موضع الباب</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Safety net: if somehow phase=preview but no image (shouldn't happen) */}
        {phase === "preview" && !displayB64 && (
          <View style={styles.empty}>
            <Ionicons name="alert-circle-outline" size={40} color={colors.mutedForeground} />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              لم يتم توليد أي صورة. يرجى المحاولة مرة أخرى.
            </Text>
            <TouchableOpacity
              style={[styles.regenBtn, { borderColor: colors.border, marginTop: 8 }]}
              onPress={handleRedo}
            >
              <Ionicons name="refresh" size={16} color={colors.copper} />
              <Text style={[styles.regenText, { color: colors.copper }]}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        )}

        {Platform.OS === "web" && <View style={{ height: 40 }} />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 32, gap: 14 },
  gap16: { gap: 16 },

  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 40 },
  emptyText: { textAlign: "center", writingDirection: "rtl", fontSize: 15 },

  instructionRow: { alignItems: "flex-end" },
  badge: {
    flexDirection: "row-reverse", alignItems: "center", gap: 6,
    borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
  },
  badgeText: { fontSize: 12, fontWeight: "600" },

  // Quality badge
  qualityBadge: {
    flexDirection: "row-reverse", alignItems: "center", gap: 6,
    alignSelf: "flex-end",
    borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
  },
  qualityText: { fontSize: 12, fontWeight: "600", writingDirection: "rtl" },

  // Enhancing card
  enhancingCard: {
    flexDirection: "row-reverse", alignItems: "flex-start", gap: 12,
    borderRadius: 14, borderWidth: 1, padding: 16,
  },
  enhancingTextCol: { flex: 1, gap: 4 },
  enhancingTitle: { fontSize: 14, fontWeight: "700", writingDirection: "rtl" },
  enhancingSubtitle: { fontSize: 12, writingDirection: "rtl", lineHeight: 18 },
  enhancingNote: { textAlign: "center", writingDirection: "rtl", fontSize: 11 },

  // Preview card
  previewCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  previewImg: { height: undefined, aspectRatio: 1 / 0.72, borderRadius: 14 },

  // Processing overlay on composite
  processingOverlay: {
    position: "absolute", top: 10, right: 10, zIndex: 10,
  },
  processingBadge: {
    fontSize: 11, fontWeight: "700", paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 10, overflow: "hidden", writingDirection: "rtl",
  },

  // Comparison
  compareRow: {
    flexDirection: "row-reverse", alignItems: "center",
    gap: 8, padding: 12,
  },
  thumbWrapper: { alignItems: "center", gap: 4 },
  thumb: { width: 80, height: 54, borderRadius: 8 },
  thumbAfter: { width: 120 },
  thumbLabel: { fontSize: 10, writingDirection: "rtl" },
  compareArrow: {
    width: 30, height: 30, borderRadius: 15,
    alignItems: "center", justifyContent: "center",
  },

  // Specs
  specsCard: {
    borderRadius: 14, padding: 14, borderWidth: 1,
    flexDirection: "row-reverse", alignItems: "center",
  },
  specItem: { flex: 1, alignItems: "center", gap: 4 },
  specLabel: { fontSize: 10, writingDirection: "rtl" },
  specVal: { fontSize: 13, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  specDivider: { width: 1, height: 32, marginHorizontal: 6 },
  colorDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },

  // Buttons
  nextBtn: {
    flexDirection: "row-reverse", alignItems: "center", justifyContent: "center",
    gap: 10, paddingVertical: 20, borderRadius: 16,
    shadowColor: "#A67C52", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35, shadowRadius: 10, elevation: 8,
  },
  nextBtnText: { color: "#fff", fontSize: 18, fontWeight: "700", writingDirection: "rtl" },

  regenBtn: {
    flexDirection: "row-reverse", alignItems: "center", justifyContent: "center",
    gap: 8, paddingVertical: 12, borderRadius: 12, borderWidth: 1,
  },
  regenText: { fontSize: 13, writingDirection: "rtl" },
});
