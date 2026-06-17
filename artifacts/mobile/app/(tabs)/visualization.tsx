import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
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
    openingBox,
    dimensions,
    selectedDoor,
    selectedColor,
    selectedWindowStyle,
    generatedImageBase64,
    setGeneratedImage,
  } = useApp();

  const [phase, setPhase] = useState<Phase>(
    generatedImageBase64 ? "preview" : "compose"
  );

  // compositeB64: the local render from GarageCompositor (shown immediately)
  const [compositeB64,  setCompositeB64]  = useState<string | null>(null);
  // aiB64: the AI-enhanced result (replaces composite when ready)
  const [aiB64,         setAiB64]         = useState<string | null>(generatedImageBase64);
  const [aiError,       setAiError]       = useState<string | null>(null);

  const fadeAnim = useRef(new Animated.Value(generatedImageBase64 ? 1 : 0)).current;

  const compositorWidth = SCREEN_WIDTH - 24;
  const door     = selectedDoor ? getDoorByKey(selectedDoor) : null;
  const colorHex = COLOR_HEX[selectedColor] ?? colors.copper;

  const defaultBox: Box = { xPct: 0.18, yPct: 0.32, wPct: 0.62, hPct: 0.48 };
  const initialBox: Box = openingBox
    ? {
        xPct: Math.max(0, Math.min(0.85, openingBox.xPct)),
        yPct: Math.max(0, Math.min(0.85, openingBox.yPct)),
        wPct: Math.max(0.15, Math.min(0.90, openingBox.wPct)),
        hPct: Math.max(0.15, Math.min(0.90, openingBox.hPct)),
      }
    : defaultBox;

  // ── Called by GarageCompositor with the local composite image ─────────────
  const handleCapture = useCallback(
    async (compositeBase64: string) => {
      setCompositeB64(compositeBase64);
      setAiB64(null);
      setAiError(null);
      setPhase("enhancing");
      fadeAnim.setValue(0);
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, useNativeDriver: true }).start();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      if (!selectedDoor || !selectedColor) return;

      // Read the original house image as base64 for the API
      let propertyBase64 = "";
      try {
        if (Platform.OS !== "web" && originalImageUri) {
          propertyBase64 = await FileSystem.readAsStringAsync(originalImageUri, {
            encoding: "base64" as never,
          });
        } else if (originalImageUri?.startsWith("data:")) {
          propertyBase64 = originalImageUri.split(",")[1] ?? "";
        } else if (originalImageUri) {
          try {
            const resp = await fetch(originalImageUri);
            const blob = await resp.blob();
            propertyBase64 = await new Promise<string>((res) => {
              const reader = new FileReader();
              reader.onloadend = () => {
                const result = reader.result as string;
                res(result.split(",")[1] ?? "");
              };
              reader.readAsDataURL(blob);
            });
          } catch {
            propertyBase64 = "";
          }
        }
      } catch {
        propertyBase64 = "";
      }

      const doorData = getDoorByKey(selectedDoor);

      try {
        const result = await generateDoorVisualization({
          propertyBase64,
          propertyMimeType: "image/jpeg",
          compositeBase64,
          compositeMimeType: "image/jpeg",
          doorKey:      selectedDoor,
          doorType:     doorData?.nameAr ?? selectedDoor,
          color:        selectedColor,
          windowStyle:  selectedWindowStyle ?? "",
          width:        dimensions?.width  ?? 3.0,
          height:       dimensions?.height ?? 2.1,
        });

        if (result.base64 && !result.isMock) {
          setAiB64(result.base64);
          setGeneratedImage(result.base64);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else {
          // AI failed — fall back to composite
          setAiB64(null);
          setGeneratedImage(compositeBase64);
          if (result.mockReason) setAiError(result.mockReason);
        }
      } catch {
        setAiB64(null);
        setGeneratedImage(compositeBase64);
        setAiError("تعذّر الاتصال بالذكاء الاصطناعي");
      } finally {
        setPhase("preview");
        fadeAnim.setValue(0);
        Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
      }
    },
    [
      selectedDoor, selectedColor, selectedWindowStyle, dimensions,
      originalImageUri, setGeneratedImage, fadeAnim,
    ]
  );

  const handleRedo = useCallback(() => {
    setCompositeB64(null);
    setAiB64(null);
    setAiError(null);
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

  // The displayed image: prefer AI result, fall back to composite
  const displayB64 = aiB64 ?? compositeB64 ?? generatedImageBase64;
  const isAiResult  = !!aiB64;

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

        {/* ── ENHANCING phase — show composite + loading overlay ── */}
        {phase === "enhancing" && compositeB64 && (
          <Animated.View style={{ opacity: fadeAnim, gap: 16 }}>
            <View style={[styles.previewCard, { borderColor: colors.border }]}>
              <View style={styles.enhancingHeader}>
                <ActivityIndicator color={colors.copper} size="small" />
                <Text style={[styles.enhancingLabel, { color: colors.copper }]}>
                  الذكاء الاصطناعي يعالج الصورة…
                </Text>
              </View>
              <Image
                source={{ uri: `data:image/jpeg;base64,${compositeB64}` }}
                style={{
                  width: compositorWidth,
                  height: compositorWidth * 0.72,
                  borderRadius: 14,
                  opacity: 0.72,
                }}
                contentFit="cover"
              />
              <Text style={[styles.enhancingHint, { color: colors.mutedForeground }]}>
                يتم الآن تحسين الصورة لتبدو واقعية بالكامل. قد يستغرق ذلك 15-30 ثانية.
              </Text>
            </View>
          </Animated.View>
        )}

        {/* ── PREVIEW phase ── */}
        {phase === "preview" && displayB64 && (
          <Animated.View style={{ opacity: fadeAnim, gap: 16 }}>

            {/* Result quality badge */}
            {isAiResult ? (
              <View style={[styles.qualityBadge, { backgroundColor: `${colors.copper}18`, borderColor: `${colors.copper}40` }]}>
                <Ionicons name="sparkles" size={13} color={colors.copper} />
                <Text style={[styles.qualityText, { color: colors.copper }]}>
                  صورة واقعية مُعالَجة بالذكاء الاصطناعي
                </Text>
              </View>
            ) : (
              <View style={[styles.qualityBadge, { backgroundColor: `${colors.mutedForeground}14`, borderColor: `${colors.mutedForeground}30` }]}>
                <Ionicons name="image-outline" size={13} color={colors.mutedForeground} />
                <Text style={[styles.qualityText, { color: colors.mutedForeground }]}>
                  معاينة محلية {aiError ? `(${aiError})` : ""}
                </Text>
              </View>
            )}

            {/* Large preview image */}
            <View style={[styles.previewCard, { borderColor: colors.border }]}>
              <Image
                source={{ uri: `data:image/jpeg;base64,${displayB64}` }}
                style={{
                  width: compositorWidth,
                  height: compositorWidth * 0.72,
                  borderRadius: 14,
                }}
                contentFit="cover"
              />

              {/* Before/After comparison row */}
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
                    style={[styles.thumb, { flex: 1 }]}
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

            {/* Primary CTA */}
            <TouchableOpacity
              style={[styles.nextBtn, { backgroundColor: colors.copper }]}
              onPress={() => router.push("/(tabs)/recommendation")}
              activeOpacity={0.85}
            >
              <Ionicons name="arrow-back" size={22} color="#fff" style={{ marginLeft: 8 }} />
              <Text style={styles.nextBtnText}>التالي — التوصية</Text>
            </TouchableOpacity>

            {/* Secondary: redo */}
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

        {Platform.OS === "web" && <View style={{ height: 40 }} />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 32, gap: 14 },

  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 40 },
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

  // Enhancing state
  enhancingHeader: {
    flexDirection: "row-reverse", alignItems: "center", gap: 8,
    paddingHorizontal: 16, paddingVertical: 10,
  },
  enhancingLabel: { fontSize: 13, fontWeight: "700", writingDirection: "rtl" },
  enhancingHint: {
    fontSize: 11, textAlign: "center", writingDirection: "rtl",
    paddingHorizontal: 20, paddingVertical: 10,
  },

  // Preview card
  previewCard: {
    borderRadius: 16, borderWidth: 1, overflow: "hidden",
  },

  // Comparison
  compareRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 8,
    padding: 12,
  },
  thumbWrapper: {
    alignItems: "center", gap: 4,
  },
  thumb: {
    width: 80, height: 54, borderRadius: 8,
  },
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
