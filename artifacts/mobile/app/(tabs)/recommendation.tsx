import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";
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
import { getLocalRecommendation } from "@/services/localRecommendation";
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

  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const scoreAnim = useRef(new Animated.Value(0)).current;

  const door = selectedDoor ? getDoorByKey(selectedDoor) : null;

  // Generate recommendation instantly on mount (no API call)
  useEffect(() => {
    if (!aiRecommendation) {
      const result = getLocalRecommendation({
        width:     dimensions?.width  ?? 3.0,
        height:    dimensions?.height ?? 2.5,
        doorType:  door?.nameAr ?? "باب مقطعي",
        doorKey:   selectedDoor ?? "sectional",
        color:     selectedColor,
        motorType: selectedMotor,
      });
      setRecommendation(result.text, result.score);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    animateIn(matchScore || 92);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function animateIn(score: number) {
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(scoreAnim, { toValue: score / 100, duration: 1100, useNativeDriver: false }),
    ]).start();
  }

  const scoreWidth = scoreAnim.interpolate({ inputRange:[0,1], outputRange:["0%","100%"] });
  const displayScore = matchScore || 92;

  // Re-compute local result for price/reasons display
  const localResult = getLocalRecommendation({
    width:     dimensions?.width  ?? 3.0,
    height:    dimensions?.height ?? 2.5,
    doorType:  door?.nameAr ?? "باب مقطعي",
    doorKey:   selectedDoor ?? "sectional",
    color:     selectedColor,
    motorType: selectedMotor,
  });

  const scoreColor =
    displayScore >= 93 ? "#22c55e" :
    displayScore >= 87 ? colors.copper : "#f59e0b";

  const scoreLabel =
    displayScore >= 93 ? "توافق ممتاز" :
    displayScore >= 87 ? "توافق جيد جداً" : "توافق جيد";

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={6} title="التوصية الاحترافية" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: fadeAnim, gap: 18 }}>

          {/* ── Match score card ── */}
          <View style={[styles.scoreCard, { backgroundColor: colors.dark }]}>
            <View style={styles.scoreTop}>
              <Ionicons name="star" size={20} color={scoreColor} />
              <Text style={[styles.scoreTitle, { color: colors.cream }]}>درجة التوافق</Text>
            </View>

            <Text style={[styles.scoreNumber, { color: scoreColor }]}>
              {displayScore}%
            </Text>

            <View style={[styles.scoreTrack, { backgroundColor: "rgba(255,255,255,0.12)" }]}>
              <Animated.View style={[styles.scoreFill, { width: scoreWidth, backgroundColor: scoreColor }]} />
            </View>

            <Text style={[styles.scoreDesc, { color: colors.cream }]}>{scoreLabel}</Text>
          </View>

          {/* ── Recommendation text ── */}
          <View style={[styles.recCard, { backgroundColor: colors.card, borderColor: colors.copper }]}>
            <View style={styles.recHeader}>
              <Ionicons name="bulb" size={22} color={colors.copper} />
              <Text style={[styles.recTitle, { color: colors.copper }]}>توصية خبير البراك</Text>
            </View>
            <View style={[styles.recDivider, { backgroundColor: `${colors.copper}30` }]} />
            <Text style={[styles.recText, { color: colors.foreground }]}>
              {aiRecommendation || localResult.text}
            </Text>
            <View style={styles.doorTag}>
              <View style={[styles.doorTagBadge, { backgroundColor: `${colors.copper}15` }]}>
                <Text style={[styles.doorTagText, { color: colors.copper }]}>{door?.nameAr}</Text>
              </View>
            </View>
          </View>

          {/* ── Why this door ── */}
          <View style={[styles.reasonsCard, { backgroundColor: colors.muted, borderRadius: 16 }]}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>لماذا هذا الاختيار؟</Text>
            {localResult.reasons.map((r, i) => (
              <Text key={i} style={[styles.reasonText, { color: colors.foreground }]}>{r}</Text>
            ))}
          </View>

          {/* ── Price estimate ── */}
          <View style={[styles.priceCard, { backgroundColor: colors.dark }]}>
            <View style={styles.priceHeader}>
              <Ionicons name="cash-outline" size={20} color={colors.copper} />
              <Text style={[styles.priceTitle, { color: colors.cream }]}>تقدير السعر التقريبي</Text>
            </View>
            <Text style={[styles.priceRange, { color: colors.copper }]}>
              {localResult.priceMin.toLocaleString()} — {localResult.priceMax.toLocaleString()} ريال
            </Text>
            <Text style={[styles.priceNote, { color: colors.cream }]}>
              شامل التركيب والمحرك والضمان • السعر النهائي حسب الزيارة
            </Text>
          </View>

          {/* ── Recommendations ── */}
          <View style={[styles.altCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>توصيات إضافية</Text>
            <View style={styles.altRow}>
              <Ionicons name="color-palette-outline" size={16} color={colors.copper} />
              <Text style={[styles.altLabel, { color: colors.mutedForeground }]}>اللون الموصى به:</Text>
              <Text style={[styles.altVal, { color: colors.foreground }]}>{localResult.recommendedColor}</Text>
            </View>
            <View style={styles.altRow}>
              <Ionicons name="settings-outline" size={16} color={colors.copper} />
              <Text style={[styles.altLabel, { color: colors.mutedForeground }]}>المحرك الموصى به:</Text>
              <Text style={[styles.altVal, { color: colors.foreground }]}>{localResult.recommendedMotor}</Text>
            </View>
          </View>

          {/* ── Specs summary ── */}
          <View style={[styles.specsCard, { backgroundColor: colors.muted, borderRadius: 14 }]}>
            <Text style={[styles.sectionTitle, { color: colors.foreground }]}>ملخص الاختيار</Text>
            {[
              { label: "النوع",    value: door?.nameAr ?? "—" },
              { label: "اللون",    value: selectedColor },
              { label: "المحرك",   value: selectedMotor },
              { label: "الأبعاد",  value: `${dimensions?.width ?? "—"}م × ${dimensions?.height ?? "—"}م` },
            ].map((item) => (
              <View key={item.label} style={styles.specRow}>
                <Text style={[styles.specValue, { color: colors.copper }]}>{item.value}</Text>
                <Text style={[styles.specLabel, { color: colors.mutedForeground }]}>{item.label}</Text>
              </View>
            ))}
          </View>

          {/* ── Primary CTA ── */}
          <TouchableOpacity
            style={[styles.nextBtn, { backgroundColor: colors.copper }]}
            onPress={() => router.push("/(tabs)/pricing")}
            activeOpacity={0.85}
          >
            <Ionicons name="arrow-back" size={22} color="#fff" style={{ marginLeft: 8 }} />
            <Text style={styles.nextBtnText}>التالي — طلب عرض سعر</Text>
          </TouchableOpacity>

          {Platform.OS === "web" && <View style={{ height: 40 }} />}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, gap: 16 },

  // Score
  scoreCard: { borderRadius: 20, padding: 24, alignItems: "center", gap: 12 },
  scoreTop:  { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  scoreTitle: { fontSize: 15, fontWeight: "600", writingDirection: "rtl" },
  scoreNumber: { fontSize: 66, fontWeight: "700", lineHeight: 74 },
  scoreTrack: { width: "100%", height: 8, borderRadius: 4, overflow: "hidden" },
  scoreFill:  { height: 8, borderRadius: 4 },
  scoreDesc:  { fontSize: 14, fontWeight: "500", writingDirection: "rtl" },

  // Rec card
  recCard:   { borderRadius: 16, padding: 20, borderWidth: 1.5, gap: 14 },
  recHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  recTitle:  { fontSize: 16, fontWeight: "700", writingDirection: "rtl" },
  recDivider:{ height: 1 },
  recText:   { fontSize: 15, lineHeight: 27, textAlign: "right", writingDirection: "rtl" },
  doorTag:   { alignItems: "flex-end" },
  doorTagBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  doorTagText:  { fontSize: 13, fontWeight: "700", writingDirection: "rtl" },

  // Reasons
  reasonsCard: { padding: 16, gap: 8 },
  reasonText:  { fontSize: 14, lineHeight: 22, textAlign: "right", writingDirection: "rtl" },

  // Price
  priceCard:   { borderRadius: 16, padding: 20, gap: 8 },
  priceHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  priceTitle:  { fontSize: 14, fontWeight: "600", writingDirection: "rtl" },
  priceRange:  { fontSize: 22, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  priceNote:   { fontSize: 12, textAlign: "right", writingDirection: "rtl", opacity: 0.7 },

  // Alt recommendations
  altCard: { borderRadius: 14, padding: 16, borderWidth: 1, gap: 10 },
  altRow:  { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  altLabel:{ fontSize: 13, writingDirection: "rtl" },
  altVal:  { fontSize: 14, fontWeight: "700", writingDirection: "rtl", flex: 1, textAlign: "right" },

  // Specs
  specsCard: { padding: 16, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: "700", textAlign: "right", writingDirection: "rtl", marginBottom: 4 },
  specRow:  { flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" },
  specLabel:{ fontSize: 13, writingDirection: "rtl" },
  specValue:{ fontSize: 14, fontWeight: "600", writingDirection: "rtl" },

  // Button
  nextBtn: {
    flexDirection: "row-reverse", alignItems: "center", justifyContent: "center",
    gap: 10, paddingVertical: 20, borderRadius: 16,
    shadowColor: "#A67C52", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35, shadowRadius: 10, elevation: 8,
  },
  nextBtnText: { color: "#fff", fontSize: 18, fontWeight: "700", writingDirection: "rtl" },
});
