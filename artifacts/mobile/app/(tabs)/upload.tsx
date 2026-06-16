import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useState } from "react";
import {
  Alert,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";
import { ProgressHeader } from "@/components/ProgressHeader";
import { PremiumCard } from "@/components/PremiumCard";

const { width } = Dimensions.get("window");

export default function UploadScreen() {
  const colors = useColors();
  const router = useRouter();
  const { setOriginalImage, originalImageUri } = useApp();
  const [localUri, setLocalUri] = useState<string | null>(originalImageUri);

  const pickFromGallery = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("إذن مطلوب", "يحتاج التطبيق للوصول إلى مكتبة الصور");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
      base64: true,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setLocalUri(asset.uri);
      setOriginalImage(asset.uri, asset.base64 ?? "");
    }
  };

  const pickFromCamera = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("إذن مطلوب", "يحتاج التطبيق للوصول إلى الكاميرا");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.85,
      base64: true,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setLocalUri(asset.uri);
      setOriginalImage(asset.uri, asset.base64 ?? "");
    }
  };

  const handleAnalyze = () => {
    if (!localUri) {
      Alert.alert("تنبيه", "يرجى اختيار صورة أولاً");
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push("/analysis");
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={1} title="رفع صورة العقار" />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Instructions */}
        <View style={styles.section}>
          <Text style={[styles.heading, { color: colors.foreground }]}>
            صوّر أو اختر صورة واضحة
          </Text>
          <Text style={[styles.sub, { color: colors.mutedForeground }]}>
            للحصول على أفضل النتائج، تأكد أن الفتحة (الكراج أو البوابة) واضحة في الصورة
          </Text>
        </View>

        {/* Upload buttons */}
        <View style={styles.uploadRow}>
          <TouchableOpacity
            style={[styles.uploadBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={pickFromCamera}
            activeOpacity={0.75}
          >
            <View style={[styles.uploadIcon, { backgroundColor: `${colors.copper}18` }]}>
              <Ionicons name="camera" size={28} color={colors.copper} />
            </View>
            <Text style={[styles.uploadBtnLabel, { color: colors.foreground }]}>الكاميرا</Text>
            <Text style={[styles.uploadBtnSub, { color: colors.mutedForeground }]}>التقط صورة الآن</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.uploadBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={pickFromGallery}
            activeOpacity={0.75}
          >
            <View style={[styles.uploadIcon, { backgroundColor: `${colors.copper}18` }]}>
              <Ionicons name="images" size={28} color={colors.copper} />
            </View>
            <Text style={[styles.uploadBtnLabel, { color: colors.foreground }]}>المعرض</Text>
            <Text style={[styles.uploadBtnSub, { color: colors.mutedForeground }]}>اختر من صورك</Text>
          </TouchableOpacity>
        </View>

        {/* Preview */}
        {localUri ? (
          <PremiumCard style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <Ionicons name="checkmark-circle" size={18} color={colors.copper} />
              <Text style={[styles.previewLabel, { color: colors.copper }]}>
                الصورة جاهزة للتحليل
              </Text>
            </View>
            <Image
              source={{ uri: localUri }}
              style={[styles.preview, { borderRadius: 12 }]}
              contentFit="cover"
            />
            <TouchableOpacity
              onPress={pickFromGallery}
              style={styles.changeBtn}
            >
              <Text style={[styles.changeBtnText, { color: colors.mutedForeground }]}>
                تغيير الصورة
              </Text>
            </TouchableOpacity>
          </PremiumCard>
        ) : (
          <PremiumCard style={[styles.emptyCard, { borderStyle: "dashed", borderColor: colors.copper }]}>
            <MaterialCommunityIcons
              name="home-search-outline"
              size={52}
              color={`${colors.copper}60`}
            />
            <Text style={[styles.emptyText, { color: colors.mutedForeground }]}>
              لم تُختر صورة بعد
            </Text>
          </PremiumCard>
        )}

        {/* Tips */}
        <PremiumCard style={styles.tipsCard}>
          <Text style={[styles.tipsTitle, { color: colors.foreground }]}>نصائح للصورة المثالية</Text>
          {[
            "صوّر من الأمام مباشرة وليس من زاوية",
            "تأكد من وضوح حواف الفتحة كاملة",
            "الصورة في ضوء النهار تُعطي نتائج أفضل",
            "تجنب الظلال الحادة على الفتحة",
          ].map((tip, i) => (
            <View key={i} style={styles.tipRow}>
              <View style={[styles.tipDot, { backgroundColor: colors.copper }]} />
              <Text style={[styles.tipText, { color: colors.mutedForeground }]}>{tip}</Text>
            </View>
          ))}
        </PremiumCard>
      </ScrollView>

      {/* Analyze button */}
      <View
        style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.border }]}
      >
        <TouchableOpacity
          style={[
            styles.analyzeBtn,
            { backgroundColor: localUri ? colors.copper : colors.muted },
          ]}
          onPress={handleAnalyze}
          activeOpacity={0.85}
        >
          <Text
            style={[
              styles.analyzeBtnText,
              { color: localUri ? "#fff" : colors.mutedForeground },
            ]}
          >
            تحليل الصورة
          </Text>
          <Ionicons
            name="scan"
            size={20}
            color={localUri ? "#fff" : colors.mutedForeground}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 16, paddingBottom: 120 },
  section: { gap: 6 },
  heading: {
    fontSize: 22,
    fontWeight: "700",
    textAlign: "right",
    writingDirection: "rtl",
  },
  sub: {
    fontSize: 14,
    textAlign: "right",
    writingDirection: "rtl",
    lineHeight: 22,
  },
  uploadRow: {
    flexDirection: "row-reverse",
    gap: 12,
  },
  uploadBtn: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: "center",
    gap: 10,
  },
  uploadIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  uploadBtnLabel: {
    fontSize: 16,
    fontWeight: "700",
    writingDirection: "rtl",
  },
  uploadBtnSub: {
    fontSize: 12,
    writingDirection: "rtl",
  },
  previewCard: { gap: 12, padding: 16 },
  previewHeader: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 6,
  },
  previewLabel: {
    fontSize: 14,
    fontWeight: "600",
    writingDirection: "rtl",
  },
  preview: {
    width: "100%",
    height: 220,
  },
  changeBtn: { alignItems: "center", paddingTop: 4 },
  changeBtnText: { fontSize: 13 },
  emptyCard: {
    alignItems: "center",
    gap: 12,
    paddingVertical: 40,
  },
  emptyText: {
    fontSize: 14,
    writingDirection: "rtl",
  },
  tipsCard: { gap: 10 },
  tipsTitle: {
    fontSize: 15,
    fontWeight: "700",
    textAlign: "right",
    marginBottom: 4,
    writingDirection: "rtl",
  },
  tipRow: {
    flexDirection: "row-reverse",
    alignItems: "flex-start",
    gap: 10,
  },
  tipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 6,
  },
  tipText: {
    flex: 1,
    fontSize: 13,
    textAlign: "right",
    writingDirection: "rtl",
    lineHeight: 20,
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    borderTopWidth: 1,
  },
  analyzeBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 16,
    gap: 10,
  },
  analyzeBtnText: {
    fontSize: 17,
    fontWeight: "700",
  },
});
