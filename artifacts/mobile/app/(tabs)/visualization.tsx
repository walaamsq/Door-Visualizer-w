import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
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
import { generateDoorVisualization } from "@/services/imageGenerationService";
import { getDoorByKey } from "@/data/doorTypes";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const COLOR_HEX: Record<string, string> = {
  أبيض: "#F5F5F5",
  بيج: "#D8C3A5",
  رمادي: "#9E9E9E",
  أسود: "#212121",
  بني: "#795548",
  ذهبي: "#FFC107",
  فضي: "#CFD8DC",
  أزرق: "#1565C0",
};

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
    generatedImageBase64,
    setGeneratedImage,
  } = useApp();

  const [loading, setLoading] = useState(false);
  const [generated, setGenerated] = useState<string | null>(generatedImageBase64);
  const [isMock, setIsMock] = useState(false);
  const [mockReason, setMockReason] = useState<string | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const door = selectedDoor ? getDoorByKey(selectedDoor) : null;
  const sliderWidth = SCREEN_WIDTH - 40;
  const colorHex = COLOR_HEX[selectedColor] ?? colors.copper;

  useEffect(() => {
    if (!generated) {
      runGeneration();
    } else {
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
    }
  }, []);

  async function runGeneration() {
    if (!originalImageBase64 || !dimensions || !door) return;

    setLoading(true);
    setGenerated(null);
    setIsMock(false);
    setMockReason(null);

    try {
      const result = await generateDoorVisualization({
        propertyBase64: originalImageBase64,
        doorType: door.nameAr,
        color: selectedColor,
        windowStyle: selectedWindowStyle,
        width: dimensions.width,
        height: dimensions.height,
      });

      if (!result.isMock && result.base64) {
        setGenerated(result.base64);
        setGeneratedImage(result.base64);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        setIsMock(true);
        setMockReason(result.mockReason ?? null);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    } catch {
      setIsMock(true);
      setMockReason("تعذّر توليد الصورة");
    } finally {
      setLoading(false);
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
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
        {/* ── Real generated image ── */}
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
            <SpecsCard colors={colors} door={door} selectedColor={selectedColor} dimensions={dimensions} colorHex={colorHex} />
            <NavButtons colors={colors} router={router} onRegen={runGeneration} />
          </Animated.View>
        )}

        {/* ── Mock / fallback visualization ── */}
        {!loading && isMock && (
          <Animated.View style={{ opacity: fadeAnim, gap: 16 }}>
            {/* Original property image */}
            {originalImageUri && (
              <View style={styles.imageWrapper}>
                <Image
                  source={{ uri: originalImageUri }}
                  style={[styles.propertyImage, { borderRadius: 16 }]}
                  contentFit="cover"
                />
                {/* Door overlay badge */}
                <View style={[styles.overlayBadge, { backgroundColor: `${colors.copper}E6` }]}>
                  <Ionicons name="construct-outline" size={14} color="#fff" />
                  <Text style={styles.overlayBadgeText}>نموذج توضيحي</Text>
                </View>
              </View>
            )}

            {/* Mock reason banner */}
            {mockReason && (
              <View style={[styles.infoBanner, { backgroundColor: `${colors.copper}12`, borderColor: `${colors.copper}30` }]}>
                <Ionicons name="information-circle-outline" size={16} color={colors.copper} />
                <Text style={[styles.infoBannerText, { color: colors.copper }]}>{mockReason}</Text>
              </View>
            )}

            {/* Door preview card */}
            <View style={[styles.mockCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.mockCardTitle, { color: colors.foreground }]}>معاينة الباب المختار</Text>

              <View style={styles.mockRow}>
                <View style={styles.mockItem}>
                  <View style={[styles.colorSwatch, { backgroundColor: colorHex, borderColor: colors.border }]} />
                  <Text style={[styles.mockLabel, { color: colors.mutedForeground }]}>اللون</Text>
                  <Text style={[styles.mockValue, { color: colors.foreground }]}>{selectedColor}</Text>
                </View>
                <View style={[styles.mockDivider, { backgroundColor: colors.border }]} />
                <View style={styles.mockItem}>
                  <Ionicons name="cube-outline" size={28} color={colors.copper} />
                  <Text style={[styles.mockLabel, { color: colors.mutedForeground }]}>النوع</Text>
                  <Text style={[styles.mockValue, { color: colors.foreground }]}>{door?.nameAr ?? "-"}</Text>
                </View>
                <View style={[styles.mockDivider, { backgroundColor: colors.border }]} />
                <View style={styles.mockItem}>
                  <Ionicons name="resize-outline" size={28} color={colors.copper} />
                  <Text style={[styles.mockLabel, { color: colors.mutedForeground }]}>الأبعاد</Text>
                  <Text style={[styles.mockValue, { color: colors.foreground }]}>
                    {dimensions?.width}م × {dimensions?.height}م
                  </Text>
                </View>
              </View>

              <Text style={[styles.mockNote, { color: colors.mutedForeground }]}>
                {selectedWindowStyle} · {door?.nameAr}
              </Text>
            </View>

            <NavButtons colors={colors} router={router} onRegen={runGeneration} regenLabel="إعادة المحاولة" />
          </Animated.View>
        )}

        {Platform.OS === "web" && <View style={{ height: 34 }} />}
      </ScrollView>
    </View>
  );
}

function SpecsCard({ colors, door, selectedColor, dimensions, colorHex }: {
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
  door: ReturnType<typeof getDoorByKey>;
  selectedColor: string;
  dimensions: { width: number; height: number } | null;
  colorHex: string;
}) {
  return (
    <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.infoRow}>
        <View style={[styles.colorSwatchSmall, { backgroundColor: colorHex, borderColor: colors.border }]} />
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
  );
}

function NavButtons({ colors, router, onRegen, regenLabel = "إعادة التوليد" }: {
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
  router: ReturnType<typeof useRouter>;
  onRegen: () => void;
  regenLabel?: string;
}) {
  return (
    <>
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
        onPress={onRegen}
        activeOpacity={0.8}
      >
        <Ionicons name="refresh" size={16} color={colors.copper} />
        <Text style={[styles.regenText, { color: colors.copper }]}>{regenLabel}</Text>
      </TouchableOpacity>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 16 },
  sliderHint: { fontSize: 13, textAlign: "center", writingDirection: "rtl" },

  imageWrapper: { position: "relative" },
  propertyImage: { width: "100%", aspectRatio: 4 / 3 },
  overlayBadge: {
    position: "absolute",
    bottom: 12,
    right: 12,
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  overlayBadgeText: { color: "#fff", fontSize: 12, fontWeight: "700", writingDirection: "rtl" },

  infoBanner: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  infoBannerText: { flex: 1, fontSize: 12, textAlign: "right", writingDirection: "rtl" },

  mockCard: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    gap: 16,
  },
  mockCardTitle: { fontSize: 16, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  mockRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-around",
  },
  mockItem: { flex: 1, alignItems: "center", gap: 6 },
  mockDivider: { width: 1, height: 60 },
  colorSwatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1 },
  colorSwatchSmall: { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },
  mockLabel: { fontSize: 11, writingDirection: "rtl" },
  mockValue: { fontSize: 13, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  mockNote: { fontSize: 12, textAlign: "center", writingDirection: "rtl" },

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
