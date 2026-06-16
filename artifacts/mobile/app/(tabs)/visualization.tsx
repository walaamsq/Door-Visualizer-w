import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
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
import { LoadingOverlay } from "@/components/LoadingOverlay";
import { generateDoorVisualization } from "@/services/gemini";
import { getDoorByKey } from "@/data/doorTypes";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

export default function VisualizationScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    originalImageUri,
    originalImageBase64,
    dimensions,
    selectedDoor,
    selectedColor,
    selectedWindowStyle,
    selectedMotor,
    generatedImageBase64,
    setGeneratedImage,
  } = useApp();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generated, setGenerated] = useState<string | null>(generatedImageBase64);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const door = selectedDoor ? getDoorByKey(selectedDoor) : null;
  const sliderWidth = SCREEN_WIDTH - 40;

  useEffect(() => {
    if (!generated) {
      runGeneration();
    } else {
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    }
  }, []);

  async function runGeneration() {
    if (!originalImageBase64 || !dimensions || !door) {
      setError("بيانات غير كاملة. يرجى العودة والبدء من جديد.");
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const base64 = await generateDoorVisualization({
        propertyBase64: originalImageBase64,
        doorType: door.nameAr,
        color: selectedColor,
        windowStyle: selectedWindowStyle,
        width: dimensions.width,
        height: dimensions.height,
      });
      setGenerated(base64);
      setGeneratedImage(base64);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    } catch (err: any) {
      setError(err.message || "فشل توليد الصورة. يرجى التحقق من مفتاح API.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={5} title="التصور المرئي" />
      <LoadingOverlay
        visible={loading}
        message="جاري توليد التصور..."
        subMessage="يقوم الذكاء الاصطناعي برسم الباب على عقارك"
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {error && (
          <View style={[styles.errorCard, { backgroundColor: `${colors.destructive}15`, borderColor: colors.destructive }]}>
            <Ionicons name="warning" size={24} color={colors.destructive} />
            <Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text>
            <TouchableOpacity
              style={[styles.retryBtn, { borderColor: colors.copper }]}
              onPress={runGeneration}
            >
              <Text style={[styles.retryText, { color: colors.copper }]}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        )}

        {!error && !generated && !loading && (
          <View style={[styles.placeholder, { backgroundColor: colors.muted }]}>
            <Ionicons name="image-outline" size={48} color={colors.mutedForeground} />
            <Text style={[styles.placeholderText, { color: colors.mutedForeground }]}>
              جاري تجهيز التصور...
            </Text>
          </View>
        )}

        {generated && originalImageUri && (
          <Animated.View style={{ opacity: fadeAnim, gap: 16 }}>
            <Text style={[styles.sliderHint, { color: colors.mutedForeground }]}>
              اسحب الشريط لمقارنة قبل وبعد
            </Text>
            <BeforeAfterSlider
              beforeUri={originalImageUri}
              afterBase64={generated}
              width={sliderWidth}
              height={sliderWidth * 0.65}
            />

            {/* Info card */}
            <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.infoRow}>
                <Text style={[styles.infoValue, { color: colors.copper }]}>{selectedColor}</Text>
                <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>اللون</Text>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.infoRow}>
                <Text style={[styles.infoValue, { color: colors.copper }]}>{door?.nameAr}</Text>
                <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>النوع</Text>
              </View>
              <View style={[styles.divider, { backgroundColor: colors.border }]} />
              <View style={styles.infoRow}>
                <Text style={[styles.infoValue, { color: colors.copper }]}>
                  {dimensions?.width}م × {dimensions?.height}م
                </Text>
                <Text style={[styles.infoLabel, { color: colors.mutedForeground }]}>الأبعاد</Text>
              </View>
            </View>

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
              onPress={runGeneration}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={16} color={colors.copper} />
              <Text style={[styles.regenText, { color: colors.copper }]}>إعادة التوليد</Text>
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
  scroll: { padding: 20, gap: 16 },
  errorCard: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 20,
    alignItems: "center",
    gap: 12,
  },
  errorText: { fontSize: 14, textAlign: "center", writingDirection: "rtl" },
  retryBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 24,
  },
  retryText: { fontSize: 15, fontWeight: "600" },
  placeholder: {
    height: 200,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  placeholderText: { fontSize: 15, writingDirection: "rtl" },
  sliderHint: { fontSize: 13, textAlign: "center", writingDirection: "rtl" },
  infoCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    flexDirection: "row-reverse",
    alignItems: "center",
  },
  infoRow: { flex: 1, alignItems: "center", gap: 4 },
  infoLabel: { fontSize: 11, writingDirection: "rtl" },
  infoValue: { fontSize: 14, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  divider: { width: 1, height: 36, marginHorizontal: 8 },
  nextBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    padding: 18,
    borderRadius: 14,
    shadowColor: "#A67C52",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  nextBtnText: { color: "#fff", fontSize: 17, fontWeight: "700", writingDirection: "rtl" },
  regenBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  regenText: { fontSize: 14, fontWeight: "600", writingDirection: "rtl" },
});
