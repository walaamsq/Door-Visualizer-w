import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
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
import { BeforeAfterSlider } from "@/components/BeforeAfterSlider";
import GarageCompositor, { type Box } from "@/components/GarageCompositor";
import { getDoorByKey } from "@/data/doorTypes";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const COLOR_HEX: Record<string, string> = {
  أبيض: "#F5F5F5", بيج: "#D8C3A5", رمادي: "#9E9E9E",
  أسود: "#212121", خشبي: "#8B5E3C", ذهبي: "#FFC107",
  فضي: "#CFD8DC", أزرق: "#1565C0",
};

export default function VisualizationScreen() {
  const colors = useColors();
  const router = useRouter();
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

  const sliderWidth = SCREEN_WIDTH - 40;
  const door = selectedDoor ? getDoorByKey(selectedDoor) : null;
  const colorHex = COLOR_HEX[selectedColor] ?? colors.copper;

  // Default box: centered horizontally, lower-middle of frame — typical garage opening zone
  const defaultBox: Box = { xPct: 0.20, yPct: 0.35, wPct: 0.58, hPct: 0.46 };
  const initialBox: Box = openingBox
    ? {
        xPct: Math.max(0, Math.min(0.85, openingBox.xPct)),
        yPct: Math.max(0, Math.min(0.85, openingBox.yPct)),
        wPct: Math.max(0.15, Math.min(0.95, openingBox.wPct)),
        hPct: Math.max(0.15, Math.min(0.95, openingBox.hPct)),
      }
    : defaultBox;

  const handleCapture = useCallback(
    (base64: string) => {
      setCapturedBase64(base64);
      setGeneratedImage(base64);
      setPhase("preview");
      fadeAnim.setValue(0);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Animated.timing(fadeAnim, { toValue: 1, duration: 700, useNativeDriver: true }).start();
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

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* ── COMPOSE phase: adjust & capture ── */}
        {phase === "compose" && (
          <>
            <View style={styles.instructionRow}>
              <View style={[styles.badge, { backgroundColor: `${colors.copper}18`, borderColor: `${colors.copper}40` }]}>
                <Ionicons name="sparkles" size={13} color={colors.copper} />
                <Text style={[styles.badgeText, { color: colors.copper }]}>
                  {openingBox ? "تم اكتشاف الفتحة تلقائياً" : "موضع افتراضي"}
                </Text>
              </View>
            </View>
            <Text style={[styles.instruction, { color: colors.foreground }]}>
              ضع الباب على فتحة الكراج
            </Text>
            <Text style={[styles.subInstruction, { color: colors.mutedForeground }]}>
              اسحب الإطار لتحريكه، اسحب الزوايا لتغيير حجمه، ثم التقط المعاينة.
            </Text>

            <GarageCompositor
              propertyUri={originalImageUri}
              doorKey={selectedDoor}
              color={selectedColor}
              windowStyle={selectedWindowStyle}
              initialBox={initialBox}
              containerWidth={sliderWidth}
              onCapture={handleCapture}
            />
          </>
        )}

        {/* ── PREVIEW phase: before/after slider ── */}
        {phase === "preview" && capturedBase64 && (
          <Animated.View style={{ opacity: fadeAnim, gap: 16 }}>
            <Text style={[styles.previewHint, { color: colors.mutedForeground }]}>
              المعاينة المولّدة — اسحب للمقارنة مع الصورة الأصلية
            </Text>

            <BeforeAfterSlider
              beforeUri={originalImageUri}
              afterBase64={capturedBase64}
              width={sliderWidth}
              height={sliderWidth * 0.65}
            />

            {/* Specs card */}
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
                  {dimensions?.width}م × {dimensions?.height}م
                </Text>
                <Text style={[styles.specLabel, { color: colors.mutedForeground }]}>الأبعاد</Text>
              </View>
            </View>

            {/* Navigation */}
            <TouchableOpacity
              style={[styles.nextBtn, { backgroundColor: colors.copper }]}
              onPress={() => router.push("/(tabs)/recommendation")}
              activeOpacity={0.85}
            >
              <Ionicons name="arrow-back" size={20} color="#fff" style={{ marginLeft: 8 }} />
              <Text style={styles.nextBtnText}>توصية الذكاء الاصطناعي</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.regenBtn, { borderColor: colors.border }]}
              onPress={handleRedo}
              activeOpacity={0.8}
            >
              <Ionicons name="create-outline" size={16} color={colors.copper} />
              <Text style={[styles.regenText, { color: colors.copper }]}>إعادة ضبط موضع الباب</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {Platform.OS === "web" && <View style={{ height: 34 }} />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 14 },

  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 40 },
  emptyText: { textAlign: "center", writingDirection: "rtl", fontSize: 15 },

  instructionRow: { alignItems: "flex-end" },
  badge: {
    flexDirection: "row-reverse", alignItems: "center", gap: 6,
    borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4,
  },
  badgeText: { fontSize: 12, fontWeight: "600" },

  instruction: {
    fontSize: 18, fontWeight: "700", textAlign: "right", writingDirection: "rtl",
  },
  subInstruction: {
    fontSize: 13, textAlign: "right", writingDirection: "rtl", marginTop: -6,
  },

  previewHint: { fontSize: 13, textAlign: "center", writingDirection: "rtl" },

  specsCard: {
    borderRadius: 14, padding: 16, borderWidth: 1,
    flexDirection: "row-reverse", alignItems: "center",
  },
  specItem: { flex: 1, alignItems: "center", gap: 4 },
  specLabel: { fontSize: 11, writingDirection: "rtl" },
  specVal: { fontSize: 13, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  specDivider: { width: 1, height: 36, marginHorizontal: 8 },
  colorDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },

  nextBtn: {
    flexDirection: "row-reverse", alignItems: "center", justifyContent: "center",
    gap: 10, padding: 18, borderRadius: 14,
    shadowColor: "#A67C52", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  nextBtnText: { color: "#fff", fontSize: 17, fontWeight: "700", writingDirection: "rtl" },

  regenBtn: {
    flexDirection: "row-reverse", alignItems: "center", justifyContent: "center",
    gap: 8, padding: 12, borderRadius: 10, borderWidth: 1,
  },
  regenText: { fontSize: 14, fontWeight: "600", writingDirection: "rtl" },
});
