import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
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
import { LoadingOverlay } from "@/components/LoadingOverlay";
import { getAIRecommendation } from "@/services/gemini";
import { getDoorByKey } from "@/data/doorTypes";

export default function RecommendationScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    dimensions,
    selectedDoor,
    selectedColor,
    selectedMotor,
    aiRecommendation,
    matchScore,
    setRecommendation,
  } = useApp();

  const [loading, setLoading] = useState(!aiRecommendation);
  const [error, setError] = useState<string | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scoreAnim = useRef(new Animated.Value(0)).current;

  const door = selectedDoor ? getDoorByKey(selectedDoor) : null;

  useEffect(() => {
    if (aiRecommendation) {
      animateIn(matchScore);
    } else {
      fetchRecommendation();
    }
  }, []);

  async function fetchRecommendation() {
    if (!dimensions || !door) {
      setError("بيانات غير كاملة");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const result = await getAIRecommendation({
        width: dimensions.width,
        height: dimensions.height,
        doorType: door.nameAr,
        color: selectedColor,
        motorType: selectedMotor,
      });
      setRecommendation(result.text, result.score);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      animateIn(result.score);
    } catch (err: any) {
      setError(err.message || "فشل الحصول على التوصية");
    } finally {
      setLoading(false);
    }
  }

  function animateIn(score: number) {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(scoreAnim, { toValue: score / 100, duration: 1200, useNativeDriver: false }),
    ]).start();
  }

  const scoreWidth = scoreAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  const displayScore = matchScore || 0;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={6} title="توصية الذكاء الاصطناعي" />
      <LoadingOverlay
        visible={loading}
        message="يحلل الذكاء الاصطناعي..."
        subMessage="جاري إعداد التوصية المثالية لك"
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {error && (
          <View style={[styles.errorCard, { borderColor: colors.destructive, backgroundColor: `${colors.destructive}10` }]}>
            <Text style={[styles.errorText, { color: colors.destructive }]}>{error}</Text>
            <TouchableOpacity
              style={[styles.retryBtn, { borderColor: colors.copper }]}
              onPress={fetchRecommendation}
            >
              <Text style={[styles.retryText, { color: colors.copper }]}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        )}

        {aiRecommendation && (
          <Animated.View style={{ opacity: fadeAnim, gap: 20 }}>
            {/* Match Score Card */}
            <View style={[styles.scoreCard, { backgroundColor: colors.dark }]}>
              <View style={styles.scoreTop}>
                <Ionicons name="star" size={20} color={colors.copper} />
                <Text style={[styles.scoreTitle, { color: colors.cream }]}>درجة التوافق</Text>
              </View>

              <Text style={[styles.scoreNumber, { color: colors.copper }]}>
                {displayScore}%
              </Text>

              <View style={[styles.scoreTrack, { backgroundColor: "rgba(255,255,255,0.1)" }]}>
                <Animated.View
                  style={[styles.scoreFill, { width: scoreWidth, backgroundColor: colors.copper }]}
                />
              </View>

              <Text style={[styles.scoreDesc, { color: colors.cream }]}>
                {displayScore >= 90 ? "توافق ممتاز" : displayScore >= 80 ? "توافق جيد جداً" : "توافق جيد"}
              </Text>
            </View>

            {/* Recommendation text */}
            <View style={[styles.recommendCard, { backgroundColor: colors.card, borderColor: colors.copper }]}>
              <View style={styles.recHeader}>
                <Ionicons name="bulb" size={22} color={colors.copper} />
                <Text style={[styles.recTitle, { color: colors.copper }]}>توصية خبير البراك</Text>
              </View>

              <View style={[styles.recDivider, { backgroundColor: `${colors.copper}30` }]} />

              <Text style={[styles.recText, { color: colors.foreground }]}>
                {aiRecommendation}
              </Text>

              <View style={styles.doorTag}>
                <View style={[styles.doorTagBadge, { backgroundColor: `${colors.copper}15` }]}>
                  <Text style={[styles.doorTagText, { color: colors.copper }]}>
                    {door?.nameAr}
                  </Text>
                </View>
              </View>
            </View>

            {/* Specs summary */}
            <View style={[styles.specsCard, { backgroundColor: colors.muted, borderRadius: 14 }]}>
              <Text style={[styles.specsTitle, { color: colors.foreground }]}>ملخص الاختيار</Text>
              {[
                { label: "النوع", value: door?.nameAr || "" },
                { label: "اللون", value: selectedColor },
                { label: "المحرك", value: selectedMotor },
                { label: "الأبعاد", value: `${dimensions?.width}م × ${dimensions?.height}م` },
              ].map((item) => (
                <View key={item.label} style={styles.specRow}>
                  <Text style={[styles.specValue, { color: colors.copper }]}>{item.value}</Text>
                  <Text style={[styles.specLabel, { color: colors.mutedForeground }]}>{item.label}</Text>
                </View>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.nextBtn, { backgroundColor: colors.copper }]}
              onPress={() => router.push("/(tabs)/pricing")}
              activeOpacity={0.85}
            >
              <Ionicons name="arrow-back" size={20} color="#fff" style={{ marginLeft: 8 }} />
              <Text style={styles.nextBtnText}>تقدير السعر</Text>
            </TouchableOpacity>

            {Platform.OS === "web" && <View style={{ height: 34 }} />}
          </Animated.View>
        )}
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
    gap: 12,
    alignItems: "center",
  },
  errorText: { fontSize: 14, textAlign: "center", writingDirection: "rtl" },
  retryBtn: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 24, paddingVertical: 10 },
  retryText: { fontSize: 15, fontWeight: "600" },
  scoreCard: {
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    gap: 12,
  },
  scoreTop: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  scoreTitle: { fontSize: 15, fontWeight: "600", writingDirection: "rtl" },
  scoreNumber: { fontSize: 64, fontWeight: "700", lineHeight: 72 },
  scoreTrack: {
    width: "100%",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  scoreFill: { height: 8, borderRadius: 4 },
  scoreDesc: { fontSize: 14, fontWeight: "500", writingDirection: "rtl" },
  recommendCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1.5,
    gap: 14,
  },
  recHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  recTitle: { fontSize: 16, fontWeight: "700", writingDirection: "rtl" },
  recDivider: { height: 1 },
  recText: {
    fontSize: 15,
    lineHeight: 26,
    textAlign: "right",
    writingDirection: "rtl",
  },
  doorTag: { alignItems: "flex-end" },
  doorTagBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  doorTagText: { fontSize: 13, fontWeight: "700", writingDirection: "rtl" },
  specsCard: { padding: 16, gap: 10 },
  specsTitle: { fontSize: 15, fontWeight: "700", textAlign: "right", marginBottom: 4, writingDirection: "rtl" },
  specRow: { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
  specLabel: { fontSize: 13, writingDirection: "rtl" },
  specValue: { fontSize: 14, fontWeight: "600", writingDirection: "rtl" },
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
});
