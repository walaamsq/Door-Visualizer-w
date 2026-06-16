import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";
import { COLORS, WINDOW_STYLES, MOTOR_TYPES } from "@/data/doorTypes";
import { ProgressHeader } from "@/components/ProgressHeader";
import { PremiumCard } from "@/components/PremiumCard";

export default function CustomizationScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    selectedColor,
    selectedWindowStyle,
    selectedMotor,
    setSelectedColor,
    setSelectedWindowStyle,
    setSelectedMotor,
  } = useApp();

  const [color, setColor] = useState(selectedColor || "أبيض");
  const [windowStyle, setWindowStyle] = useState(selectedWindowStyle || "مسطر");
  const [motor, setMotor] = useState(selectedMotor || "standard");

  const handleNext = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelectedColor(color);
    setSelectedWindowStyle(windowStyle);
    setSelectedMotor(motor);
    router.push("/visualization");
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={4} title="التخصيص" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Color Selection */}
        <PremiumCard>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>اللون</Text>
          <Text style={[styles.sectionSub, { color: colors.mutedForeground }]}>
            اختر اللون المناسب لواجهة منزلك
          </Text>
          <View style={styles.colorsRow}>
            {COLORS.map((c) => (
              <TouchableOpacity
                key={c.nameAr}
                onPress={() => { Haptics.selectionAsync(); setColor(c.nameAr); }}
                style={styles.colorItem}
              >
                <View
                  style={[
                    styles.colorSwatch,
                    {
                      backgroundColor: c.hex,
                      borderColor: color === c.nameAr ? colors.copper : colors.border,
                      borderWidth: color === c.nameAr ? 3 : 1.5,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.colorLabel,
                    { color: color === c.nameAr ? colors.copper : colors.mutedForeground,
                      fontWeight: color === c.nameAr ? "700" : "400" },
                  ]}
                >
                  {c.nameAr}
                </Text>
                {c.extraPrice > 0 && (
                  <Text style={[styles.colorPrice, { color: colors.mutedForeground }]}>
                    +{c.extraPrice}
                  </Text>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </PremiumCard>

        {/* Window Style */}
        <PremiumCard>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>نمط النوافذ</Text>
          <Text style={[styles.sectionSub, { color: colors.mutedForeground }]}>
            اختر نمط الألواح والنوافذ
          </Text>
          <View style={styles.optionsCol}>
            {WINDOW_STYLES.map((ws) => {
              const isSelected = windowStyle === ws.nameAr;
              return (
                <TouchableOpacity
                  key={ws.key}
                  style={[
                    styles.optionRow,
                    {
                      borderColor: isSelected ? colors.copper : colors.border,
                      backgroundColor: isSelected ? `${colors.copper}10` : colors.creamLight,
                    },
                  ]}
                  onPress={() => { Haptics.selectionAsync(); setWindowStyle(ws.nameAr); }}
                >
                  <View style={[styles.radioOuter, { borderColor: isSelected ? colors.copper : colors.border }]}>
                    {isSelected && <View style={[styles.radioInner, { backgroundColor: colors.copper }]} />}
                  </View>
                  <Text style={[styles.optionText,
                    { color: isSelected ? colors.foreground : colors.mutedForeground,
                      fontWeight: isSelected ? "600" : "400" }]}>
                    {ws.nameAr}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </PremiumCard>

        {/* Motor Type */}
        <PremiumCard>
          <Text style={[styles.sectionTitle, { color: colors.foreground }]}>نوع المحرك</Text>
          <Text style={[styles.sectionSub, { color: colors.mutedForeground }]}>
            اختر نوع المحرك حسب احتياجك
          </Text>
          <View style={styles.motorCol}>
            {MOTOR_TYPES.map((mt) => {
              const isSelected = motor === mt.key;
              const motorLabel = mt.key === "standard" ? "محرك قياسي" : "محرك ذكي";
              return (
                <TouchableOpacity
                  key={mt.key}
                  style={[
                    styles.motorCard,
                    {
                      borderColor: isSelected ? colors.copper : colors.border,
                      backgroundColor: isSelected ? `${colors.copper}10` : colors.creamLight,
                    },
                  ]}
                  onPress={() => { Haptics.selectionAsync(); setMotor(mt.key); }}
                >
                  <View style={styles.motorHeader}>
                    <View style={[styles.radioOuter, { borderColor: isSelected ? colors.copper : colors.border }]}>
                      {isSelected && <View style={[styles.radioInner, { backgroundColor: colors.copper }]} />}
                    </View>
                    <View style={styles.motorInfo}>
                      <Text style={[styles.motorName,
                        { color: isSelected ? colors.foreground : colors.mutedForeground,
                          fontWeight: isSelected ? "700" : "500" }]}>
                        {motorLabel}
                      </Text>
                      <Text style={[styles.motorDesc, { color: colors.mutedForeground }]}>
                        {mt.descAr}
                      </Text>
                    </View>
                    <Text style={[styles.motorPrice, { color: colors.copper }]}>
                      {mt.extraPrice.toLocaleString("ar-SA")} ر
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </PremiumCard>

        {/* Summary */}
        <PremiumCard style={{ backgroundColor: `${colors.copper}08`, borderColor: colors.copper }}>
          <Text style={[styles.summaryTitle, { color: colors.foreground }]}>ملخص اختياراتك</Text>
          {[
            { label: "اللون", val: color },
            { label: "نمط النوافذ", val: windowStyle },
            { label: "المحرك", val: motor === "standard" ? "قياسي" : "ذكي" },
          ].map((row) => (
            <View key={row.label} style={[styles.summaryRow, { borderBottomColor: colors.border }]}>
              <Text style={[styles.summaryVal, { color: colors.foreground }]}>{row.val}</Text>
              <Text style={[styles.summaryLabel, { color: colors.mutedForeground }]}>{row.label}</Text>
            </View>
          ))}
        </PremiumCard>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.nextBtn, { backgroundColor: colors.copper }]}
          onPress={handleNext}
          activeOpacity={0.85}
        >
          <Text style={styles.nextBtnText}>التالي — التصور البصري</Text>
          <Ionicons name="arrow-back" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 16, paddingBottom: 120 },
  sectionTitle: { fontSize: 17, fontWeight: "700", textAlign: "right", writingDirection: "rtl", marginBottom: 4 },
  sectionSub: { fontSize: 13, textAlign: "right", writingDirection: "rtl", marginBottom: 12 },
  colorsRow: { flexDirection: "row-reverse", justifyContent: "space-between" },
  colorItem: { alignItems: "center", gap: 6 },
  colorSwatch: { width: 44, height: 44, borderRadius: 22 },
  colorLabel: { fontSize: 11, writingDirection: "rtl" },
  colorPrice: { fontSize: 10 },
  optionsCol: { gap: 10 },
  optionRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 12,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: { width: 10, height: 10, borderRadius: 5 },
  optionText: { flex: 1, fontSize: 15, textAlign: "right", writingDirection: "rtl" },
  motorCol: { gap: 10 },
  motorCard: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 14,
  },
  motorHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 12 },
  motorInfo: { flex: 1, gap: 4 },
  motorName: { fontSize: 15, textAlign: "right", writingDirection: "rtl" },
  motorDesc: { fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  motorPrice: { fontSize: 14, fontWeight: "700" },
  summaryTitle: { fontSize: 15, fontWeight: "700", textAlign: "right", writingDirection: "rtl", marginBottom: 8 },
  summaryRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  summaryLabel: { fontSize: 13, writingDirection: "rtl" },
  summaryVal: { fontSize: 14, fontWeight: "600", writingDirection: "rtl" },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    borderTopWidth: 1,
  },
  nextBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 16,
    gap: 10,
  },
  nextBtnText: { color: "#fff", fontSize: 17, fontWeight: "700" },
});
