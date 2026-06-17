import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";
import { DOOR_TYPES } from "@/data/doorTypes";
import { ProgressHeader } from "@/components/ProgressHeader";

const { width } = Dimensions.get("window");

export default function DoorSelectionScreen() {
  const colors = useColors();
  const router = useRouter();
  const { selectedDoor, analysisDetails, setSelectedDoor } = useApp();

  const aiRecommended = analysisDetails?.aiRecommendedDoor ?? null;
  const [selected, setSelected] = useState<string | null>(selectedDoor ?? aiRecommended);

  const handleSelect = (key: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelected(key);
  };

  const handleNext = () => {
    if (!selected) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSelectedDoor(selected);
    router.push("/customization");
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={3} title="اختيار نوع الباب" />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[styles.heading, { color: colors.foreground }]}>
            الأبواب المناسبة لمقاس كراجك
          </Text>
          {aiRecommended && (
            <View style={[styles.aiHint, { backgroundColor: `${colors.copper}12`, borderColor: `${colors.copper}35` }]}>
              <Ionicons name="sparkles" size={13} color={colors.copper} />
              <Text style={[styles.aiHintText, { color: colors.copper }]}>
                الذكاء الاصطناعي أوصى بالباب المحدد بالنجمة
              </Text>
            </View>
          )}
        </View>

        {DOOR_TYPES.map((door) => {
          const isSelected = selected === door.key;
          const isAiRec = door.key === aiRecommended;
          return (
            <TouchableOpacity
              key={door.key}
              style={[
                styles.card,
                {
                  backgroundColor: isSelected ? `${colors.copper}10` : colors.card,
                  borderColor: isSelected ? colors.copper : isAiRec ? `${colors.copper}60` : colors.border,
                  borderWidth: isSelected ? 2 : isAiRec ? 1.5 : 1,
                },
              ]}
              onPress={() => handleSelect(door.key)}
              activeOpacity={0.8}
            >
              {/* AI recommended badge */}
              {isAiRec && (
                <View style={[styles.aiBadge, { backgroundColor: colors.copper }]}>
                  <Ionicons name="star" size={11} color="#fff" />
                  <Text style={styles.aiBadgeText}>موصى به بالذكاء الاصطناعي</Text>
                </View>
              )}

              {/* Product image */}
              <Image
                source={door.imagePath}
                style={[styles.doorImage, { borderRadius: isAiRec ? 0 : 12 }]}
                contentFit="cover"
              />

              {/* Info */}
              <View style={styles.cardBody}>
                <View style={styles.cardHeader}>
                  <View
                    style={[
                      styles.checkCircle,
                      {
                        backgroundColor: isSelected ? colors.copper : "transparent",
                        borderColor: isSelected ? colors.copper : colors.border,
                      },
                    ]}
                  >
                    {isSelected && <Ionicons name="checkmark" size={14} color="#fff" />}
                  </View>
                  <Text style={[styles.doorName, { color: colors.foreground }]}>
                    {door.nameAr}
                  </Text>
                </View>

                <Text style={[styles.doorDesc, { color: colors.mutedForeground }]}>
                  {door.descAr}
                </Text>

                {/* Features */}
                <View style={styles.features}>
                  {door.features.map((f, i) => (
                    <View
                      key={i}
                      style={[styles.featureTag, { backgroundColor: isAiRec ? `${colors.copper}15` : colors.muted }]}
                    >
                      <Text style={[styles.featureText, { color: isAiRec ? colors.copper : colors.mutedForeground }]}>
                        {f}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Price indicator */}
                <View style={styles.priceRow}>
                  <Text style={[styles.priceLabel, { color: colors.copper }]}>
                    يبدأ من {door.basePrice.toLocaleString("ar-SA")} ريال
                  </Text>
                  <Ionicons name="pricetag-outline" size={14} color={colors.copper} />
                </View>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View
        style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}
      >
        <TouchableOpacity
          style={[
            styles.nextBtn,
            { backgroundColor: selected ? colors.copper : colors.muted },
          ]}
          onPress={handleNext}
          activeOpacity={0.85}
        >
          <Text
            style={[
              styles.nextBtnText,
              { color: selected ? "#fff" : colors.mutedForeground },
            ]}
          >
            {selected ? "التالي — التخصيص" : "اختر نوع الباب للمتابعة"}
          </Text>
          {selected && <Ionicons name="arrow-back" size={20} color="#fff" />}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 14, paddingBottom: 120 },
  header: { gap: 10, marginBottom: 4 },
  heading: { fontSize: 22, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  aiHint: {
    flexDirection: "row-reverse", alignItems: "center", gap: 6,
    borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7,
  },
  aiHintText: { fontSize: 12, fontWeight: "600", writingDirection: "rtl" },

  card: { borderRadius: 18, overflow: "hidden" },
  aiBadge: {
    flexDirection: "row-reverse", alignItems: "center", gap: 5,
    paddingHorizontal: 12, paddingVertical: 6,
  },
  aiBadgeText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  doorImage: { width: "100%", height: 180 },
  cardBody: { padding: 16, gap: 10 },
  cardHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  checkCircle: {
    width: 24, height: 24, borderRadius: 12, borderWidth: 2,
    alignItems: "center", justifyContent: "center",
  },
  doorName: { flex: 1, fontSize: 17, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  doorDesc: { fontSize: 13, textAlign: "right", writingDirection: "rtl", lineHeight: 20 },
  features: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 6 },
  featureTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  featureText: { fontSize: 11, fontWeight: "500" },
  priceRow: { flexDirection: "row-reverse", alignItems: "center", gap: 6, marginTop: 2 },
  priceLabel: { fontSize: 13, fontWeight: "600" },
  footer: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    padding: 20, borderTopWidth: 1,
  },
  nextBtn: {
    flexDirection: "row-reverse", alignItems: "center", justifyContent: "center",
    paddingVertical: 16, borderRadius: 16, gap: 10,
  },
  nextBtnText: { fontSize: 17, fontWeight: "700" },
});
