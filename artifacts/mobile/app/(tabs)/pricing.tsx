import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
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
import { getDoorByKey, calculatePrice, FRAME_PRICE, INSTALLATION_PRICE } from "@/data/doorTypes";

export default function PricingScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    dimensions,
    selectedDoor,
    selectedColor,
    selectedMotor,
    selectedWindowStyle,
    setEstimatedPrice,
  } = useApp();

  const door = selectedDoor ? getDoorByKey(selectedDoor) : null;

  const pricing =
    dimensions && selectedDoor
      ? calculatePrice({
          doorKey:     selectedDoor,
          width:       dimensions.width,
          height:      dimensions.height,
          colorName:   selectedColor,
          motorKey:    selectedMotor === "smart" ? "smart" : "standard",
          windowStyle: selectedWindowStyle ?? "مسطر",
        })
      : {
          doorPrice: 0, motorPrice: 0, customizationPrice: 0,
          windowPrice: 0, framePrice: 0, installationPrice: 0, total: 0,
        };

  const fadeAnim  = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    if (pricing.total > 0) {
      setEstimatedPrice(pricing);
    }
    Animated.parallel([
      Animated.timing(fadeAnim,  { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, tension: 80, friction: 8, useNativeDriver: true }),
    ]).start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleNext() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.push("/(tabs)/quote");
  }

  const motorLabel = selectedMotor === "smart" ? "محرك ذكي" : "محرك قياسي";

  const items = [
    {
      label:    "سعر الباب",
      sublabel: door?.nameAr ?? "",
      amount:   pricing.doorPrice,
      icon:     "storefront-outline" as const,
    },
    {
      label:    "تكلفة اللون",
      sublabel: `لون ${selectedColor}`,
      amount:   pricing.customizationPrice,
      icon:     "color-palette-outline" as const,
    },
    {
      label:    "نمط النوافذ",
      sublabel: selectedWindowStyle ?? "مسطر",
      amount:   pricing.windowPrice,
      icon:     "grid-outline" as const,
    },
    {
      label:    "تكلفة المحرك",
      sublabel: motorLabel,
      amount:   pricing.motorPrice,
      icon:     "settings-outline" as const,
    },
    {
      label:    "إطار الباب",
      sublabel: "إطار ألومنيوم قياسي",
      amount:   FRAME_PRICE,
      icon:     "square-outline" as const,
    },
    {
      label:    "التركيب والتوصيل",
      sublabel: "تركيب احترافي + ضمان",
      amount:   INSTALLATION_PRICE,
      icon:     "construct-outline" as const,
    },
  ];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={7} title="تقدير السعر" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: fadeAnim, gap: 16 }}>

          {/* Total price hero */}
          <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
            <LinearGradient
              colors={[colors.dark, "#2D2008"]}
              style={styles.totalCard}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Text style={[styles.totalLabel, { color: colors.cream }]}>الإجمالي التقريبي</Text>
              <Text style={[styles.totalAmount, { color: colors.copper }]}>
                {pricing.total.toLocaleString("ar-SA")}
              </Text>
              <Text style={[styles.totalCurrency, { color: colors.cream }]}>ريال سعودي</Text>

              <View style={[styles.totalDivider, { backgroundColor: "rgba(216,195,165,0.2)" }]} />

              <View style={styles.dimensionsRow}>
                <View style={styles.dimItem}>
                  <Text style={[styles.dimValue, { color: "#fff" }]}>{dimensions?.height.toFixed(1)}م</Text>
                  <Text style={[styles.dimLbl,   { color: colors.cream }]}>ارتفاع</Text>
                </View>
                <Text style={[styles.dimSep, { color: colors.cream }]}>×</Text>
                <View style={styles.dimItem}>
                  <Text style={[styles.dimValue, { color: "#fff" }]}>{dimensions?.width.toFixed(1)}م</Text>
                  <Text style={[styles.dimLbl,   { color: colors.cream }]}>عرض</Text>
                </View>
              </View>
            </LinearGradient>
          </Animated.View>

          {/* Price breakdown */}
          <View style={[styles.breakdownCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.breakdownTitle, { color: colors.foreground }]}>تفصيل التكاليف</Text>

            {items.map((item, i) => (
              <View key={i}>
                <View style={styles.breakdownRow}>
                  <View style={styles.amountCol}>
                    <Text style={[styles.itemAmount, { color: item.amount === 0 ? colors.mutedForeground : colors.copper }]}>
                      {item.amount === 0 ? "مجاناً" : item.amount.toLocaleString("ar-SA")}
                    </Text>
                    {item.amount > 0 && (
                      <Text style={[styles.itemCurrency, { color: colors.mutedForeground }]}>ر.س</Text>
                    )}
                  </View>
                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemLabel, { color: colors.foreground }]}>{item.label}</Text>
                    <Text style={[styles.itemSub,   { color: colors.mutedForeground }]}>{item.sublabel}</Text>
                  </View>
                  <View style={[styles.itemIcon, { backgroundColor: `${colors.copper}15` }]}>
                    <Ionicons name={item.icon} size={20} color={colors.copper} />
                  </View>
                </View>
                {i < items.length - 1 && (
                  <View style={[styles.separator, { backgroundColor: colors.border }]} />
                )}
              </View>
            ))}

            {/* Total row */}
            <View style={[styles.totalRow, { borderTopColor: `${colors.copper}40` }]}>
              <View style={styles.totalRowLeft}>
                <Text style={[styles.totalRowAmount, { color: colors.copper }]}>
                  {pricing.total.toLocaleString("ar-SA")}
                </Text>
                <Text style={[styles.totalRowCurrency, { color: colors.mutedForeground }]}>ر.س</Text>
              </View>
              <Text style={[styles.totalRowLabel, { color: colors.foreground }]}>الإجمالي</Text>
            </View>
          </View>

          {/* Formula note */}
          <View style={[styles.formulaCard, { backgroundColor: `${colors.copper}08`, borderColor: `${colors.copper}25` }]}>
            <Ionicons name="calculator-outline" size={16} color={colors.copper} />
            <Text style={[styles.formulaText, { color: colors.mutedForeground }]}>
              الباب + اللون + النوافذ + المحرك + الإطار + التركيب = الإجمالي
            </Text>
          </View>

          {/* Disclaimer */}
          <View style={[styles.disclaimerCard, { backgroundColor: `${colors.copper}10`, borderColor: `${colors.copper}30` }]}>
            <Ionicons name="information-circle" size={18} color={colors.copper} />
            <Text style={[styles.disclaimerText, { color: colors.mutedForeground }]}>
              السعر تقديري وقد يختلف بعد المعاينة الفنية من فريق البراك
            </Text>
          </View>

          <TouchableOpacity
            style={[styles.quoteBtn, { backgroundColor: colors.copper }]}
            onPress={handleNext}
            activeOpacity={0.85}
          >
            <Ionicons name="document-text" size={20} color="#fff" style={{ marginLeft: 8 }} />
            <Text style={styles.quoteBtnText}>طلب عرض سعر رسمي</Text>
          </TouchableOpacity>

          {Platform.OS === "web" && <View style={{ height: 34 }} />}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll:    { padding: 20, gap: 16 },

  totalCard: { borderRadius: 20, padding: 28, alignItems: "center", gap: 4 },
  totalLabel:    { fontSize: 14, fontWeight: "500", writingDirection: "rtl" },
  totalAmount:   { fontSize: 56, fontWeight: "700", lineHeight: 64 },
  totalCurrency: { fontSize: 16, fontWeight: "500", writingDirection: "rtl" },
  totalDivider:  { width: "60%", height: 1, marginVertical: 16 },
  dimensionsRow: { flexDirection: "row-reverse", alignItems: "center", gap: 16 },
  dimItem:  { alignItems: "center", gap: 2 },
  dimValue: { fontSize: 20, fontWeight: "700" },
  dimLbl:   { fontSize: 12 },
  dimSep:   { fontSize: 18, fontWeight: "300" },

  breakdownCard: { borderRadius: 16, padding: 20, borderWidth: 1, gap: 0 },
  breakdownTitle: { fontSize: 16, fontWeight: "700", textAlign: "right", marginBottom: 16, writingDirection: "rtl" },

  breakdownRow: { flexDirection: "row-reverse", alignItems: "center", paddingVertical: 12, gap: 12 },
  itemIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  itemInfo: { flex: 1, alignItems: "flex-end", gap: 2 },
  itemLabel:    { fontSize: 15, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  itemSub:      { fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  amountCol:    { alignItems: "flex-start" },
  itemAmount:   { fontSize: 18, fontWeight: "700" },
  itemCurrency: { fontSize: 11 },
  separator:    { height: 1, marginLeft: -4, marginRight: -4 },

  totalRow: {
    flexDirection: "row-reverse", alignItems: "center",
    justifyContent: "space-between", paddingTop: 14, marginTop: 6,
    borderTopWidth: 1.5,
  },
  totalRowLeft:     { flexDirection: "row", alignItems: "baseline", gap: 4 },
  totalRowAmount:   { fontSize: 26, fontWeight: "800" },
  totalRowCurrency: { fontSize: 13, fontWeight: "500" },
  totalRowLabel:    { fontSize: 16, fontWeight: "700", writingDirection: "rtl" },

  formulaCard: {
    flexDirection: "row-reverse", alignItems: "center", gap: 8,
    padding: 12, borderRadius: 10, borderWidth: 1,
  },
  formulaText: { flex: 1, fontSize: 12, textAlign: "right", writingDirection: "rtl" },

  disclaimerCard: {
    flexDirection: "row-reverse", alignItems: "flex-start", gap: 10,
    padding: 14, borderRadius: 12, borderWidth: 1,
  },
  disclaimerText: {
    flex: 1, fontSize: 13, lineHeight: 20, textAlign: "right", writingDirection: "rtl",
  },

  quoteBtn: {
    flexDirection: "row-reverse", alignItems: "center", justifyContent: "center",
    gap: 10, padding: 18, borderRadius: 14,
    shadowColor: "#A67C52", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  quoteBtnText: { color: "#fff", fontSize: 17, fontWeight: "700", writingDirection: "rtl" },
});
