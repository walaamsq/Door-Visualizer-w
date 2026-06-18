import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";
import { analyzePropertyImage, type AnalysisResult } from "@/services/gemini";
import { ProgressHeader } from "@/components/ProgressHeader";
import { LoadingOverlay } from "@/components/LoadingOverlay";
import { getDoorByKey } from "@/data/doorTypes";

const { width } = Dimensions.get("window");

export default function AnalysisScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    originalImageUri,
    originalImageBase64,
    dimensions,
    analysisDetails,
    setDimensions,
    setOpeningBox,
    setAnalysisDetails,
  } = useApp();

  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [editWidth, setEditWidth] = useState("");
  const [editHeight, setEditHeight] = useState("");
  const [showEditModal, setShowEditModal] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    if (dimensions && analysisDetails) {
      setResult({
        garageDetected: analysisDetails.garageDetected,
        width: dimensions.width,
        height: dimensions.height,
        openingType: dimensions.openingType,
        houseStyle: analysisDetails.houseStyle,
        facadeColor: analysisDetails.facadeColor,
        recommendedDoorKey: analysisDetails.aiRecommendedDoor,
        arabicExplanation: analysisDetails.arabicExplanation,
        confidence: analysisDetails.confidence,
        confidenceReason: analysisDetails.confidenceReason ?? "",
        box: null,
        edgesPct: null,
      });
      animateIn();
    } else {
      runAnalysis();
    }
  }, []);

  const animateIn = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.spring(slideAnim, { toValue: 0, tension: 70, friction: 10, useNativeDriver: true }),
    ]).start();
  };

  const runAnalysis = async () => {
    if (!originalImageBase64) {
      Alert.alert("خطأ", "لم يتم رفع الصورة. يرجى العودة والمحاولة مجدداً.");
      return;
    }
    setAnalyzing(true);
    fadeAnim.setValue(0);
    slideAnim.setValue(24);
    try {
      const r = await analyzePropertyImage(originalImageBase64);
      setResult(r);
      setUsedFallback(false);
      animateIn();
    } catch {
      setUsedFallback(true);
      const fallback: AnalysisResult = {
        garageDetected: true,
        width: 3.0, height: 2.5,
        openingType: "باب كراج",
        houseStyle: "عصري",
        facadeColor: "بيج",
        recommendedDoorKey: "sectional",
        arabicExplanation: "تم استخدام قيم افتراضية — يرجى التحقق من الاتصال بالإنترنت أو إضافة مفتاح Gemini API.",
        confidence: 0.6,
        confidenceReason: "قيم افتراضية — لم يتم إجراء تحليل فعلي",
        box: null,
        edgesPct: null,
      };
      setResult(fallback);
      animateIn();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirm = () => {
    if (!result) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setDimensions({ width: result.width, height: result.height, openingType: result.openingType });
    if (result.box) setOpeningBox(result.box);
    setAnalysisDetails({
      houseStyle: result.houseStyle,
      facadeColor: result.facadeColor,
      arabicExplanation: result.arabicExplanation,
      aiRecommendedDoor: result.recommendedDoorKey,
      confidence: result.confidence,
      confidenceReason: result.confidenceReason,
      garageDetected: result.garageDetected,
    });
    router.push("/(tabs)/door-selection");
  };

  const handleEdit = () => {
    setEditWidth(String(result?.width ?? 3.0));
    setEditHeight(String(result?.height ?? 2.5));
    setShowEditModal(true);
  };

  const handleSaveEdit = () => {
    const w = parseFloat(editWidth);
    const h = parseFloat(editHeight);
    if (isNaN(w) || isNaN(h) || w <= 0 || h <= 0) {
      Alert.alert("خطأ", "يرجى إدخال قيم صحيحة");
      return;
    }
    if (result) setResult({ ...result, width: w, height: h });
    setShowEditModal(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const recommendedDoor = result ? getDoorByKey(result.recommendedDoorKey) : null;
  const confidencePct = result ? Math.round(result.confidence * 100) : 0;
  const confidenceColor =
    confidencePct >= 80 ? "#22C55E" : confidencePct >= 60 ? "#F59E0B" : "#EF4444";

  return (
    <View style={[st.container, { backgroundColor: colors.background }]}>
      <LoadingOverlay
        visible={analyzing}
        message="تحليل الصورة بالذكاء الاصطناعي..."
        subMessage="Gemini Vision يكتشف الفتحة ويقدّر الأبعاد"
      />

      <ProgressHeader step={2} title="تحليل العقار" />

      <ScrollView contentContainerStyle={st.scroll} showsVerticalScrollIndicator={false}>

        {/* ── House photo with detection badge ── */}
        {originalImageUri && (
          <View style={st.photoWrap}>
            <Image
              source={{ uri: originalImageUri }}
              style={st.photo}
              contentFit="cover"
            />
            {result && (
              <View
                style={[
                  st.detectionBadge,
                  { backgroundColor: result.garageDetected ? "#16A34A" : "#DC2626" },
                ]}
              >
                <Ionicons
                  name={result.garageDetected ? "checkmark-circle" : "warning"}
                  size={14}
                  color="#fff"
                />
                <Text style={st.detectionBadgeText}>
                  {result.garageDetected ? "تم اكتشاف الكراج" : "لم يُكتشف الكراج"}
                </Text>
              </View>
            )}
            <LinearGradient
              colors={["transparent", "rgba(0,0,0,0.55)"]}
              style={st.photoGradient}
              pointerEvents="none"
            />
          </View>
        )}

        {result && (
          <Animated.View
            style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }], gap: 14 }}
          >
            {/* ── Fallback notice ── */}
            {usedFallback && (
              <View style={[st.fallbackBanner, { backgroundColor: `${colors.copper}12`, borderColor: `${colors.copper}35` }]}>
                <Ionicons name="information-circle-outline" size={15} color={colors.copper} />
                <Text style={[st.fallbackText, { color: colors.copper }]}>
                  قيم افتراضية — أضف مفتاح Gemini API للتحليل الذكي الكامل
                </Text>
              </View>
            )}

            {/* ── AI tag row ── */}
            <View style={st.tagRow}>
              <View style={[st.aiTag, { backgroundColor: `${colors.copper}18`, borderColor: `${colors.copper}40` }]}>
                <Ionicons name="sparkles" size={13} color={colors.copper} />
                <Text style={[st.aiTagText, { color: colors.copper }]}>
                  تحليل الذكاء الاصطناعي — Gemini Vision
                </Text>
              </View>
              <View style={[st.confBadge, { backgroundColor: confidenceColor + "20", borderColor: confidenceColor + "40", borderWidth: 1 }]}>
                <Text style={[st.confText, { color: confidenceColor }]}>دقة {confidencePct}%</Text>
              </View>
            </View>

            {/* ── Confidence reason ── */}
            {result.confidenceReason ? (
              <View style={[st.confReasonRow, { backgroundColor: confidenceColor + "10" }]}>
                <Ionicons name="information-circle-outline" size={13} color={confidenceColor} />
                <Text style={[st.confReasonText, { color: confidenceColor }]}>
                  {result.confidenceReason}
                </Text>
              </View>
            ) : null}

            {/* ── المقاس التقديري ── */}
            <View style={[st.dimCard, { backgroundColor: colors.dark }]}>
              <Text style={[st.dimCardLabel, { color: colors.cream }]}>المقاس التقديري</Text>
              <View style={st.dimRow}>
                <View style={st.dimItem}>
                  <Text style={[st.dimVal, { color: colors.copper }]}>
                    {result.width.toFixed(1)}
                  </Text>
                  <Text style={[st.dimUnit, { color: colors.cream }]}>م عرض</Text>
                </View>
                <View style={[st.dimSep, { backgroundColor: "rgba(255,255,255,0.15)" }]} />
                <View style={st.dimItem}>
                  <Text style={[st.dimVal, { color: colors.copper }]}>
                    {result.height.toFixed(1)}
                  </Text>
                  <Text style={[st.dimUnit, { color: colors.cream }]}>م ارتفاع</Text>
                </View>
                <View style={[st.dimSep, { backgroundColor: "rgba(255,255,255,0.15)" }]} />
                <View style={st.dimItem}>
                  <Text style={[st.dimVal2, { color: "#fff" }]}>{result.openingType}</Text>
                  <Text style={[st.dimUnit, { color: colors.cream }]}>نوع الفتحة</Text>
                </View>
              </View>

              {/* Edit dimensions inline */}
              <TouchableOpacity
                style={[st.editDimBtn, { borderColor: `${colors.copper}60` }]}
                onPress={handleEdit}
                activeOpacity={0.7}
              >
                <Ionicons name="create-outline" size={14} color={colors.copper} />
                <Text style={[st.editDimText, { color: colors.copper }]}>تعديل الأبعاد يدوياً</Text>
              </TouchableOpacity>
            </View>

            {/* ── House style + facade color ── */}
            <View style={[st.infoRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={st.infoItem}>
                <Ionicons name="home-outline" size={18} color={colors.copper} />
                <View style={st.infoText}>
                  <Text style={[st.infoLabel, { color: colors.mutedForeground }]}>طراز المنزل</Text>
                  <Text style={[st.infoVal, { color: colors.foreground }]}>{result.houseStyle}</Text>
                </View>
              </View>
              <View style={[st.infoDiv, { backgroundColor: colors.border }]} />
              <View style={st.infoItem}>
                <Ionicons name="color-palette-outline" size={18} color={colors.copper} />
                <View style={st.infoText}>
                  <Text style={[st.infoLabel, { color: colors.mutedForeground }]}>لون الواجهة</Text>
                  <Text style={[st.infoVal, { color: colors.foreground }]}>{result.facadeColor}</Text>
                </View>
              </View>
            </View>

            {/* ── Arabic AI Explanation ── */}
            <View style={[st.explanationCard, { backgroundColor: colors.card, borderColor: `${colors.copper}30` }]}>
              <View style={st.expHeader}>
                <Ionicons name="bulb-outline" size={18} color={colors.copper} />
                <Text style={[st.expTitle, { color: colors.copper }]}>تقرير الذكاء الاصطناعي</Text>
              </View>
              <Text style={[st.expText, { color: colors.foreground }]}>
                {result.arabicExplanation}
              </Text>
            </View>

            {/* ── Recommended door ── */}
            {recommendedDoor && (
              <View style={[st.recCard, { backgroundColor: `${colors.copper}10`, borderColor: colors.copper }]}>
                <View style={st.recHeader}>
                  <View style={[st.recBadge, { backgroundColor: colors.copper }]}>
                    <Ionicons name="star" size={11} color="#fff" />
                    <Text style={st.recBadgeText}>الأبواب المناسبة لمقاس كراجك</Text>
                  </View>
                </View>
                <Text style={[st.recDoorName, { color: colors.foreground }]}>
                  {recommendedDoor.nameAr}
                </Text>
                <Text style={[st.recDoorDesc, { color: colors.mutedForeground }]}>
                  {recommendedDoor.descAr}
                </Text>
                <View style={st.recFeatures}>
                  {recommendedDoor.features.slice(0, 3).map((f, i) => (
                    <View key={i} style={[st.recFeatureTag, { backgroundColor: `${colors.copper}18` }]}>
                      <Text style={[st.recFeatureText, { color: colors.copper }]}>{f}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* ── Action buttons ── */}
            <TouchableOpacity
              style={[st.primaryBtn, { backgroundColor: colors.copper }]}
              onPress={handleConfirm}
              activeOpacity={0.85}
            >
              <Ionicons name="arrow-back" size={20} color="#fff" style={{ marginLeft: 8 }} />
              <Text style={st.primaryBtnText}>اعتماد والمتابعة</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[st.secondaryBtn, { borderColor: colors.border }]}
              onPress={runAnalysis}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh-outline" size={16} color={colors.mutedForeground} />
              <Text style={[st.secondaryBtnText, { color: colors.mutedForeground }]}>
                إعادة التحليل
              </Text>
            </TouchableOpacity>

            {Platform.OS === "web" && <View style={{ height: 34 }} />}
          </Animated.View>
        )}

        {!result && !analyzing && (
          <View style={st.retryArea}>
            <Ionicons name="cloud-offline-outline" size={48} color={colors.mutedForeground} />
            <Text style={[st.retryText, { color: colors.mutedForeground }]}>
              فشل التحليل. تحقق من الاتصال وحاول مجدداً.
            </Text>
            <TouchableOpacity
              style={[st.retryBtn, { backgroundColor: colors.copper }]}
              onPress={runAnalysis}
            >
              <Text style={st.retryBtnText}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* ── Edit Dimensions Modal ── */}
      <Modal transparent visible={showEditModal} animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={st.modalOverlay}
        >
          <View style={[st.modal, { backgroundColor: colors.card }]}>
            <Text style={[st.modalTitle, { color: colors.foreground }]}>تعديل الأبعاد يدوياً</Text>
            <Text style={[st.modalSub, { color: colors.mutedForeground }]}>
              قِس فتحة الكراج بالمتر وأدخل القيم الدقيقة
            </Text>
            <View style={st.inputRow}>
              <View style={st.inputGroup}>
                <Text style={[st.inputLabel, { color: colors.mutedForeground }]}>العرض (متر)</Text>
                <TextInput
                  style={[st.input, { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.muted }]}
                  value={editWidth}
                  onChangeText={setEditWidth}
                  keyboardType="decimal-pad"
                  textAlign="right"
                  placeholder="3.0"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
              <View style={st.inputGroup}>
                <Text style={[st.inputLabel, { color: colors.mutedForeground }]}>الارتفاع (متر)</Text>
                <TextInput
                  style={[st.input, { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.muted }]}
                  value={editHeight}
                  onChangeText={setEditHeight}
                  keyboardType="decimal-pad"
                  textAlign="right"
                  placeholder="2.5"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
            </View>
            <View style={st.modalBtns}>
              <TouchableOpacity
                style={[st.modalBtnSecondary, { borderColor: colors.border }]}
                onPress={() => setShowEditModal(false)}
              >
                <Text style={[st.modalBtnSecText, { color: colors.mutedForeground }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[st.modalBtnPrimary, { backgroundColor: colors.copper }]}
                onPress={handleSaveEdit}
              >
                <Text style={st.modalBtnPriText}>حفظ</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const st = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 14, paddingBottom: 40 },

  photoWrap: { borderRadius: 16, overflow: "hidden", height: 200 },
  photo: { width: "100%", height: "100%" },
  photoGradient: { position: "absolute", bottom: 0, left: 0, right: 0, height: 80 },
  detectionBadge: {
    position: "absolute", top: 12, right: 12,
    flexDirection: "row-reverse", alignItems: "center", gap: 5,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20,
  },
  detectionBadgeText: { color: "#fff", fontSize: 12, fontWeight: "700" },

  fallbackBanner: {
    flexDirection: "row-reverse", alignItems: "center", gap: 8,
    padding: 12, borderRadius: 10, borderWidth: 1,
  },
  fallbackText: { flex: 1, fontSize: 12, textAlign: "right", writingDirection: "rtl" },

  tagRow: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" },
  aiTag: {
    flexDirection: "row-reverse", alignItems: "center", gap: 6,
    borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5,
  },
  aiTagText: { fontSize: 12, fontWeight: "600" },
  confBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  confText: { fontSize: 12, fontWeight: "700" },
  confReasonRow: {
    flexDirection: "row-reverse", alignItems: "flex-start", gap: 7,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, marginTop: -4,
  },
  confReasonText: { flex: 1, fontSize: 12, textAlign: "right", writingDirection: "rtl", lineHeight: 18 },

  dimCard: { borderRadius: 18, padding: 20, gap: 16 },
  dimCardLabel: { fontSize: 13, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  dimRow: { flexDirection: "row-reverse", alignItems: "center", gap: 0 },
  dimItem: { flex: 1, alignItems: "center", gap: 4 },
  dimVal: { fontSize: 34, fontWeight: "800", lineHeight: 38 },
  dimVal2: { fontSize: 14, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  dimUnit: { fontSize: 11, writingDirection: "rtl" },
  dimSep: { width: 1, height: 50, marginHorizontal: 4 },
  editDimBtn: {
    flexDirection: "row-reverse", alignItems: "center", gap: 6,
    alignSelf: "center", paddingHorizontal: 14, paddingVertical: 7,
    borderWidth: 1, borderRadius: 20,
  },
  editDimText: { fontSize: 12, fontWeight: "600" },

  infoRow: {
    flexDirection: "row-reverse", borderRadius: 14, padding: 16, borderWidth: 1,
    alignItems: "center",
  },
  infoItem: { flex: 1, flexDirection: "row-reverse", alignItems: "center", gap: 10 },
  infoDiv: { width: 1, height: 40, marginHorizontal: 8 },
  infoText: { flex: 1, gap: 2, alignItems: "flex-end" },
  infoLabel: { fontSize: 11, writingDirection: "rtl" },
  infoVal: { fontSize: 14, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },

  explanationCard: {
    borderRadius: 14, padding: 18, borderWidth: 1.5, gap: 12,
  },
  expHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 8 },
  expTitle: { fontSize: 15, fontWeight: "700", writingDirection: "rtl" },
  expText: { fontSize: 14, lineHeight: 26, textAlign: "right", writingDirection: "rtl" },

  recCard: { borderRadius: 14, padding: 16, borderWidth: 1.5, gap: 10 },
  recHeader: { alignItems: "flex-end" },
  recBadge: {
    flexDirection: "row-reverse", alignItems: "center", gap: 5,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20,
  },
  recBadgeText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  recDoorName: { fontSize: 18, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  recDoorDesc: { fontSize: 13, textAlign: "right", writingDirection: "rtl", lineHeight: 20 },
  recFeatures: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 6 },
  recFeatureTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  recFeatureText: { fontSize: 11, fontWeight: "600" },

  primaryBtn: {
    flexDirection: "row-reverse", alignItems: "center", justifyContent: "center",
    paddingVertical: 17, borderRadius: 14, gap: 8,
    shadowColor: "#A67C52", shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3, shadowRadius: 8, elevation: 6,
  },
  primaryBtnText: { color: "#fff", fontSize: 17, fontWeight: "700" },

  secondaryBtn: {
    flexDirection: "row-reverse", alignItems: "center", justifyContent: "center",
    paddingVertical: 13, borderRadius: 14, gap: 8, borderWidth: 1,
  },
  secondaryBtnText: { fontSize: 14, fontWeight: "600" },

  retryArea: { alignItems: "center", gap: 20, paddingTop: 60 },
  retryText: { fontSize: 15, textAlign: "center", writingDirection: "rtl" },
  retryBtn: { paddingHorizontal: 32, paddingVertical: 14, borderRadius: 12 },
  retryBtnText: { color: "#fff", fontWeight: "700", fontSize: 16 },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  modal: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 28, gap: 16 },
  modalTitle: { fontSize: 20, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  modalSub: { fontSize: 13, textAlign: "right", writingDirection: "rtl", marginTop: -8 },
  inputRow: { flexDirection: "row-reverse", gap: 12 },
  inputGroup: { flex: 1, gap: 6 },
  inputLabel: { fontSize: 13, textAlign: "right", writingDirection: "rtl" },
  input: { borderWidth: 1, borderRadius: 10, padding: 12, fontSize: 16, fontWeight: "600" },
  modalBtns: { flexDirection: "row-reverse", gap: 12 },
  modalBtnPrimary: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  modalBtnPriText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  modalBtnSecondary: { flex: 1, paddingVertical: 14, borderRadius: 12, borderWidth: 1, alignItems: "center" },
  modalBtnSecText: { fontWeight: "600", fontSize: 16 },
});
