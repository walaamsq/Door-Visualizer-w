import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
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
import { analyzePropertyImage } from "@/services/gemini";
import { ProgressHeader } from "@/components/ProgressHeader";
import { PremiumCard } from "@/components/PremiumCard";
import { LoadingOverlay } from "@/components/LoadingOverlay";

const { width } = Dimensions.get("window");

export default function AnalysisScreen() {
  const colors = useColors();
  const router = useRouter();
  const { originalImageUri, originalImageBase64, dimensions, setDimensions, setOpeningBox } = useApp();

  const [analyzing, setAnalyzing] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editWidth, setEditWidth] = useState("");
  const [editHeight, setEditHeight] = useState("");
  const [usedFallback, setUsedFallback] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!dimensions) {
      runAnalysis();
    } else {
      animateIn();
    }
  }, []);

  const animateIn = () => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  };

  const runAnalysis = async () => {
    if (!originalImageBase64) {
      Alert.alert("خطأ", "لم يتم رفع الصورة. يرجى العودة والمحاولة مجدداً.");
      return;
    }
    setAnalyzing(true);
    try {
      const result = await analyzePropertyImage(originalImageBase64);
      setDimensions({
        width: result.width,
        height: result.height,
        openingType: result.openingType,
      });
      if (result.box) {
        setOpeningBox(result.box);
      }
      animateIn();
      setTimeout(() => setShowConfirmModal(true), 500);
    } catch {
      // Use default dimensions gracefully — no blocking alert
      setUsedFallback(true);
      setDimensions({ width: 3.0, height: 2.5, openingType: "باب كراج" });
      animateIn();
      setTimeout(() => setShowConfirmModal(true), 500);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleConfirm = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowConfirmModal(false);
    router.push("/door-selection");
  };

  const handleEdit = () => {
    setEditWidth(String(dimensions?.width ?? 3.0));
    setEditHeight(String(dimensions?.height ?? 2.5));
    setShowConfirmModal(false);
    setShowEditModal(true);
  };

  const handleSaveEdit = () => {
    const w = parseFloat(editWidth);
    const h = parseFloat(editHeight);
    if (isNaN(w) || isNaN(h) || w <= 0 || h <= 0) {
      Alert.alert("خطأ", "يرجى إدخال قيم صحيحة");
      return;
    }
    setDimensions({
      width: w,
      height: h,
      openingType: dimensions?.openingType ?? "باب كراج",
    });
    setShowEditModal(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    router.push("/door-selection");
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <LoadingOverlay
        visible={analyzing}
        message="جاري تحليل الصورة..."
        subMessage="يقوم الذكاء الاصطناعي بتحديد موقع الفتحة وتقدير الأبعاد"
      />

      <ProgressHeader step={2} title="تحليل العقار" />

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Fallback banner */}
        {usedFallback && (
          <View style={[styles.fallbackBanner, { backgroundColor: `${colors.copper}15`, borderColor: `${colors.copper}40` }]}>
            <Ionicons name="information-circle-outline" size={16} color={colors.copper} />
            <Text style={[styles.fallbackText, { color: colors.copper }]}>
              تم استخدام أبعاد افتراضية — أضف مفتاح Gemini API للتحليل الذكي
            </Text>
          </View>
        )}

        {/* Property Image */}
        {originalImageUri && (
          <Animated.View style={{ opacity: fadeAnim }}>
            <Image
              source={{ uri: originalImageUri }}
              style={[styles.propertyImage, { borderRadius: 16 }]}
              contentFit="cover"
            />
          </Animated.View>
        )}

        {/* Results Card */}
        {dimensions && (
          <Animated.View style={{ opacity: fadeAnim }}>
            <PremiumCard style={styles.resultsCard}>
              <View style={styles.resultHeader}>
                <View style={[styles.aiTag, { backgroundColor: `${colors.copper}15`, borderColor: colors.copper }]}>
                  <Ionicons name="sparkles" size={14} color={colors.copper} />
                  <Text style={[styles.aiTagText, { color: colors.copper }]}>
                    نتائج الذكاء الاصطناعي
                  </Text>
                </View>
              </View>

              <View style={styles.dimRow}>
                <View style={[styles.dimCard, { backgroundColor: colors.creamLight, borderColor: colors.border }]}>
                  <Text style={[styles.dimLabel, { color: colors.mutedForeground }]}>العرض التقريبي</Text>
                  <Text style={[styles.dimValue, { color: colors.copper }]}>
                    {dimensions.width.toFixed(1)} م
                  </Text>
                </View>
                <View style={[styles.dimCard, { backgroundColor: colors.creamLight, borderColor: colors.border }]}>
                  <Text style={[styles.dimLabel, { color: colors.mutedForeground }]}>الارتفاع التقريبي</Text>
                  <Text style={[styles.dimValue, { color: colors.copper }]}>
                    {dimensions.height.toFixed(1)} م
                  </Text>
                </View>
              </View>

              <View style={[styles.typeRow, { backgroundColor: colors.muted, borderRadius: 12 }]}>
                <Ionicons name="home-outline" size={18} color={colors.copper} />
                <Text style={[styles.typeLabel, { color: colors.mutedForeground }]}>نوع الفتحة:</Text>
                <Text style={[styles.typeValue, { color: colors.foreground }]}>
                  {dimensions.openingType}
                </Text>
              </View>

              <Text style={[styles.note, { color: colors.mutedForeground }]}>
                هذه تقديرات أولية. يمكنك تعديلها قبل المتابعة.
              </Text>
            </PremiumCard>

            <View style={styles.actions}>
              <TouchableOpacity
                style={[styles.actionBtn, { backgroundColor: colors.copper }]}
                onPress={handleConfirm}
                activeOpacity={0.85}
              >
                <Text style={styles.actionBtnText}>اعتماد الأبعاد</Text>
                <Ionicons name="checkmark" size={20} color="#fff" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.actionBtnOutline, { borderColor: colors.copper }]}
                onPress={handleEdit}
                activeOpacity={0.8}
              >
                <Text style={[styles.actionBtnOutlineText, { color: colors.copper }]}>
                  تعديل الأبعاد
                </Text>
                <Ionicons name="create-outline" size={18} color={colors.copper} />
              </TouchableOpacity>
            </View>
          </Animated.View>
        )}

        {!dimensions && !analyzing && (
          <View style={styles.retryArea}>
            <Text style={[styles.retryText, { color: colors.mutedForeground }]}>
              فشل التحليل. حاول مجدداً.
            </Text>
            <TouchableOpacity
              style={[styles.retryBtn, { backgroundColor: colors.copper }]}
              onPress={runAnalysis}
            >
              <Text style={styles.retryBtnText}>إعادة المحاولة</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Confirm Modal */}
      <Modal transparent visible={showConfirmModal} animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modal, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              تأكيد الأبعاد
            </Text>
            <Text style={[styles.modalBody, { color: colors.mutedForeground }]}>
              تم تقدير أبعاد الفتحة تلقائياً.
            </Text>
            <View style={styles.modalDims}>
              <View style={[styles.modalDimItem, { backgroundColor: colors.muted }]}>
                <Text style={[styles.modalDimLabel, { color: colors.mutedForeground }]}>العرض</Text>
                <Text style={[styles.modalDimVal, { color: colors.copper }]}>
                  {dimensions?.width.toFixed(1)} م
                </Text>
              </View>
              <View style={[styles.modalDimItem, { backgroundColor: colors.muted }]}>
                <Text style={[styles.modalDimLabel, { color: colors.mutedForeground }]}>الارتفاع</Text>
                <Text style={[styles.modalDimVal, { color: colors.copper }]}>
                  {dimensions?.height.toFixed(1)} م
                </Text>
              </View>
            </View>
            <Text style={[styles.modalQuestion, { color: colors.foreground }]}>
              هل ترغب باعتماد هذه الأبعاد؟
            </Text>
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={[styles.modalBtnSecondary, { borderColor: colors.border }]}
                onPress={handleEdit}
              >
                <Text style={[styles.modalBtnSecondaryText, { color: colors.copper }]}>تعديل</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnPrimary, { backgroundColor: colors.copper }]}
                onPress={handleConfirm}
              >
                <Text style={styles.modalBtnPrimaryText}>اعتماد</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Modal */}
      <Modal transparent visible={showEditModal} animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <View style={[styles.modal, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              تعديل الأبعاد
            </Text>
            <View style={styles.inputRow}>
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>العرض (متر)</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.muted }]}
                  value={editWidth}
                  onChangeText={setEditWidth}
                  keyboardType="decimal-pad"
                  textAlign="right"
                  placeholder="3.0"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.mutedForeground }]}>الارتفاع (متر)</Text>
                <TextInput
                  style={[styles.input, { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.muted }]}
                  value={editHeight}
                  onChangeText={setEditHeight}
                  keyboardType="decimal-pad"
                  textAlign="right"
                  placeholder="2.5"
                  placeholderTextColor={colors.mutedForeground}
                />
              </View>
            </View>
            <View style={styles.modalBtns}>
              <TouchableOpacity
                style={[styles.modalBtnSecondary, { borderColor: colors.border }]}
                onPress={() => setShowEditModal(false)}
              >
                <Text style={[styles.modalBtnSecondaryText, { color: colors.mutedForeground }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtnPrimary, { backgroundColor: colors.copper }]}
                onPress={handleSaveEdit}
              >
                <Text style={styles.modalBtnPrimaryText}>حفظ</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 16, paddingBottom: 40 },
  propertyImage: { width: "100%", height: 220 },
  resultsCard: { gap: 16 },
  resultHeader: { alignItems: "flex-end" },
  aiTag: {
    flexDirection: "row-reverse",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    gap: 6,
  },
  aiTagText: { fontSize: 12, fontWeight: "600" },
  dimRow: { flexDirection: "row-reverse", gap: 12 },
  dimCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    gap: 6,
  },
  fallbackBanner: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  fallbackText: { flex: 1, fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  dimLabel: { fontSize: 12, writingDirection: "rtl" },
  dimValue: { fontSize: 26, fontWeight: "700" },
  typeRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
    padding: 14,
  },
  typeLabel: { fontSize: 13, writingDirection: "rtl" },
  typeValue: { fontSize: 14, fontWeight: "600", flex: 1, textAlign: "right", writingDirection: "rtl" },
  note: { fontSize: 12, textAlign: "right", writingDirection: "rtl" },
  actions: { gap: 12, marginTop: 4 },
  actionBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 14,
    gap: 8,
  },
  actionBtnText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  actionBtnOutline: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    gap: 8,
  },
  actionBtnOutlineText: { fontSize: 16, fontWeight: "600" },
  retryArea: { alignItems: "center", gap: 16, paddingTop: 40 },
  retryText: { fontSize: 15, writingDirection: "rtl" },
  retryBtn: { paddingHorizontal: 28, paddingVertical: 14, borderRadius: 12 },
  retryBtnText: { color: "#fff", fontWeight: "700" },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modal: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 28,
    gap: 16,
  },
  modalTitle: { fontSize: 20, fontWeight: "700", textAlign: "right", writingDirection: "rtl" },
  modalBody: { fontSize: 14, textAlign: "right", writingDirection: "rtl" },
  modalDims: { flexDirection: "row-reverse", gap: 12 },
  modalDimItem: { flex: 1, borderRadius: 12, padding: 16, alignItems: "center", gap: 4 },
  modalDimLabel: { fontSize: 12 },
  modalDimVal: { fontSize: 22, fontWeight: "700" },
  modalQuestion: { fontSize: 16, fontWeight: "600", textAlign: "right", writingDirection: "rtl" },
  modalBtns: { flexDirection: "row-reverse", gap: 12 },
  modalBtnPrimary: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: "center" },
  modalBtnPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  modalBtnSecondary: { flex: 1, paddingVertical: 14, borderRadius: 12, borderWidth: 1, alignItems: "center" },
  modalBtnSecondaryText: { fontWeight: "600", fontSize: 16 },
  inputRow: { flexDirection: "row-reverse", gap: 12 },
  inputGroup: { flex: 1, gap: 6 },
  inputLabel: { fontSize: 13, textAlign: "right", writingDirection: "rtl" },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    fontWeight: "600",
  },
});
