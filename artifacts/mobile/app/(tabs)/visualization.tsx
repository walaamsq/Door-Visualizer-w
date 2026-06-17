import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import {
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

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const COLOR_HEX: Record<string, string> = {
  أبيض: "#F5F5F5", بيج: "#D8C3A5", رمادي: "#9E9E9E",
  أسود: "#212121", خشبي: "#8B5E3C", ذهبي: "#FFC107",
  فضي: "#CFD8DC", أزرق: "#1565C0",
};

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

  const [phase, setPhase] = useState<"compose" | "preview">(
    generatedImageBase64 ? "preview" : "compose"
  );
  const [capturedBase64, setCapturedBase64] = useState<string | null>(generatedImageBase64);
  const fadeAnim = useRef(new Animated.Value(generatedImageBase64 ? 1 : 0)).current;

  // Full width minus small padding for maximum image size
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

  const handleCapture = useCallback(
    (base64: string) => {
      setCapturedBase64(base64);
      setGeneratedImage(base64);
      setPhase("preview");
      fadeAnim.setValue(0);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    },
    [setGeneratedImage, fadeAnim]
  );

  const handleRedo = useCallback(() => {
    setCapturedBase64(null);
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

        {/* ── PREVIEW phase ── */}
        {phase === "preview" && capturedBase64 && (
          <Animated.View style={{ opacity: fadeAnim, gap: 16 }}>

            {/* ── Large preview image (primary focus) ── */}
            <View style={[styles.previewCard, { borderColor: colors.border }]}>
              <Text style={[styles.previewLabel, { color: colors.mutedForeground }]}>
                المعاينة المولّدة
              </Text>
              <Image
                source={{ uri: `data:image/jpeg;base64,${capturedBase64}` }}
                style={{
                  width: compositorWidth,
                  height: compositorWidth * 0.72,
                  borderRadius: 14,
                }}
                contentFit="cover"
              />
              {/* Before/After badge row */}
              <View style={styles.compareRow}>
                <Image
                  source={{ uri: originalImageUri }}
                  style={styles.thumbBefore}
                  contentFit="cover"
                />
                <View style={styles.compareArrow}>
                  <Ionicons name="arrow-back" size={16} color={colors.copper} />
                </View>
                <Image
                  source={{ uri: `data:image/jpeg;base64,${capturedBase64}` }}
                  style={styles.thumbAfter}
                  contentFit="cover"
                />
                <View>
                  <Text style={[styles.thumbLabelBefore, { color: colors.mutedForeground }]}>قبل</Text>
                  <Text style={[styles.thumbLabelAfter, { color: colors.copper }]}>بعد</Text>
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

            {/* ── Primary CTA: التالي ── */}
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

  // Preview card
  previewCard: {
    borderRadius: 16, borderWidth: 1, overflow: "hidden",
    gap: 0,
  },
  previewLabel: {
    fontSize: 11, textAlign: "center", writingDirection: "rtl",
    paddingVertical: 8, paddingHorizontal: 16,
  },

  // Comparison thumbnails
  compareRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
    padding: 12,
  },
  thumbBefore: {
    width: 80, height: 54, borderRadius: 8,
  },
  thumbAfter: {
    flex: 1, height: 54, borderRadius: 8,
  },
  compareArrow: {
    width: 28, height: 28, borderRadius: 14,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.08)",
  },
  thumbLabelBefore: { fontSize: 10, textAlign: "right", writingDirection: "rtl" },
  thumbLabelAfter:  { fontSize: 10, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },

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
