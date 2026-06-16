import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Modal,
  Animated,
} from "react-native";
import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";
import { getDoorByKey } from "@/data/doorTypes";
import { ProgressHeader } from "@/components/ProgressHeader";
import { PremiumCard } from "@/components/PremiumCard";

export default function QuoteScreen() {
  const colors = useColors();
  const router = useRouter();
  const {
    selectedDoor,
    selectedColor,
    selectedMotor,
    dimensions,
    estimatedPrice,
    setQuoteSubmitted,
  } = useApp();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);

  const door = getDoorByKey(selectedDoor ?? "");

  const validatePhone = (p: string) => /^05\d{8}$/.test(p.replace(/\s/g, ""));

  const handleSubmit = async () => {
    if (!name.trim()) {
      Alert.alert("تنبيه", "يرجى إدخال الاسم");
      return;
    }
    if (!validatePhone(phone)) {
      Alert.alert("تنبيه", "يرجى إدخال رقم جوال صحيح (05XXXXXXXX)");
      return;
    }
    if (!city.trim()) {
      Alert.alert("تنبيه", "يرجى إدخال المدينة");
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSubmitting(true);

    // Simulate network call
    await new Promise((r) => setTimeout(r, 1500));

    setSubmitting(false);
    setQuoteSubmitted(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowSuccess(true);
  };

  const handleStartOver = () => {
    setShowSuccess(false);
    router.replace("/");
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={8} title="طلب عرض سعر" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {/* Order Summary */}
          <PremiumCard dark style={{ gap: 12 }}>
            <Text style={[styles.summaryTitle, { color: colors.cream }]}>
              ملخص طلبك
            </Text>
            <View style={styles.summaryGrid}>
              {[
                { label: "النوع", val: door?.nameAr ?? "" },
                { label: "اللون", val: selectedColor },
                { label: "المحرك", val: selectedMotor === "smart" ? "ذكي" : "قياسي" },
                {
                  label: "الأبعاد",
                  val: `${dimensions?.width.toFixed(1)}م × ${dimensions?.height.toFixed(1)}م`,
                },
              ].map((row) => (
                <View key={row.label} style={[styles.summaryRow, { borderBottomColor: "rgba(255,255,255,0.08)" }]}>
                  <Text style={[styles.summaryVal, { color: colors.cream }]}>{row.val}</Text>
                  <Text style={[styles.summaryLabel, { color: colors.copper }]}>{row.label}</Text>
                </View>
              ))}
            </View>
            {estimatedPrice && (
              <View style={[styles.totalRow, { backgroundColor: `${colors.copper}20`, borderRadius: 10 }]}>
                <Text style={[styles.totalAmt, { color: colors.copper }]}>
                  {estimatedPrice.total.toLocaleString("ar-SA")} ريال
                </Text>
                <Text style={[styles.totalLbl, { color: colors.cream }]}>
                  السعر التقديري
                </Text>
              </View>
            )}
          </PremiumCard>

          {/* Contact form */}
          <PremiumCard style={{ gap: 16 }}>
            <Text style={[styles.formTitle, { color: colors.foreground }]}>
              بياناتك للتواصل
            </Text>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>الاسم الكامل *</Text>
              <TextInput
                style={[
                  styles.input,
                  { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.creamLight },
                ]}
                value={name}
                onChangeText={setName}
                placeholder="محمد عبدالله"
                placeholderTextColor={colors.mutedForeground}
                textAlign="right"
                autoCapitalize="words"
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>رقم الجوال *</Text>
              <TextInput
                style={[
                  styles.input,
                  { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.creamLight },
                ]}
                value={phone}
                onChangeText={setPhone}
                placeholder="05XXXXXXXX"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="phone-pad"
                textAlign="right"
                maxLength={10}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>المدينة *</Text>
              <TextInput
                style={[
                  styles.input,
                  { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.creamLight },
                ]}
                value={city}
                onChangeText={setCity}
                placeholder="الرياض"
                placeholderTextColor={colors.mutedForeground}
                textAlign="right"
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.fieldLabel, { color: colors.mutedForeground }]}>ملاحظات إضافية</Text>
              <TextInput
                style={[
                  styles.input,
                  styles.textarea,
                  { borderColor: colors.border, color: colors.foreground, backgroundColor: colors.creamLight },
                ]}
                value={notes}
                onChangeText={setNotes}
                placeholder="أي تفاصيل إضافية..."
                placeholderTextColor={colors.mutedForeground}
                textAlign="right"
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>
          </PremiumCard>

          {/* Privacy note */}
          <View style={[styles.privacyRow, { backgroundColor: `${colors.copper}08` }]}>
            <Ionicons name="lock-closed-outline" size={14} color={colors.copper} />
            <Text style={[styles.privacyText, { color: colors.mutedForeground }]}>
              بياناتك محفوظة ولن تُشارك مع أي جهة خارجية
            </Text>
          </View>

          {/* Submit */}
          <TouchableOpacity
            style={[
              styles.submitBtn,
              { backgroundColor: submitting ? colors.copperDark : colors.copper },
            ]}
            onPress={handleSubmit}
            disabled={submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <Text style={styles.submitBtnText}>جاري الإرسال...</Text>
            ) : (
              <>
                <Text style={styles.submitBtnText}>إرسال طلب عرض السعر</Text>
                <Ionicons name="send" size={18} color="#fff" />
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Success Modal */}
      <Modal visible={showSuccess} transparent animationType="fade">
        <View style={[styles.successOverlay, { backgroundColor: "rgba(27,27,27,0.92)" }]}>
          <View style={[styles.successCard, { backgroundColor: colors.card }]}>
            <View style={[styles.successIcon, { backgroundColor: `${colors.copper}15` }]}>
              <Ionicons name="checkmark-circle" size={60} color={colors.copper} />
            </View>

            <Text style={[styles.successTitle, { color: colors.foreground }]}>
              تم استلام طلبك!
            </Text>

            <Text style={[styles.successBody, { color: colors.mutedForeground }]}>
              شكراً {name}، سيتواصل معك فريق مصنع البراك خلال 24 ساعة على الرقم {phone}
            </Text>

            <View style={[styles.successDivider, { backgroundColor: colors.border }]} />

            <View style={[styles.refRow, { backgroundColor: colors.muted }]}>
              <Text style={[styles.refLabel, { color: colors.mutedForeground }]}>رقم الطلب</Text>
              <Text style={[styles.refVal, { color: colors.copper }]}>
                BRK-{Date.now().toString().slice(-6)}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.doneBtn, { backgroundColor: colors.copper }]}
              onPress={handleStartOver}
            >
              <Text style={styles.doneBtnText}>العودة للرئيسية</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, gap: 16, paddingBottom: 40 },
  summaryTitle: {
    fontSize: 16,
    fontWeight: "700",
    textAlign: "right",
    writingDirection: "rtl",
  },
  summaryGrid: { gap: 2 },
  summaryRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  summaryLabel: { fontSize: 12, fontWeight: "600", writingDirection: "rtl" },
  summaryVal: { fontSize: 14, fontWeight: "600", writingDirection: "rtl" },
  totalRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
    marginTop: 4,
  },
  totalAmt: { fontSize: 22, fontWeight: "700" },
  totalLbl: { fontSize: 13, writingDirection: "rtl" },
  formTitle: {
    fontSize: 17,
    fontWeight: "700",
    textAlign: "right",
    writingDirection: "rtl",
  },
  field: { gap: 6 },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "500",
    textAlign: "right",
    writingDirection: "rtl",
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    writingDirection: "rtl",
  },
  textarea: { minHeight: 80, paddingTop: 12 },
  privacyRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 10,
  },
  privacyText: {
    flex: 1,
    fontSize: 12,
    textAlign: "right",
    writingDirection: "rtl",
  },
  submitBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 18,
    borderRadius: 16,
    gap: 10,
    shadowColor: "#A67C52",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  submitBtnText: { color: "#fff", fontSize: 17, fontWeight: "700" },
  successOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  successCard: {
    borderRadius: 24,
    padding: 32,
    width: "100%",
    alignItems: "center",
    gap: 16,
  },
  successIcon: { width: 100, height: 100, borderRadius: 50, alignItems: "center", justifyContent: "center" },
  successTitle: { fontSize: 24, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  successBody: {
    fontSize: 14,
    textAlign: "center",
    lineHeight: 22,
    writingDirection: "rtl",
  },
  successDivider: { width: "80%", height: 1 },
  refRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    width: "100%",
    justifyContent: "space-between",
  },
  refLabel: { fontSize: 13, writingDirection: "rtl" },
  refVal: { fontSize: 18, fontWeight: "700" },
  doneBtn: {
    paddingVertical: 16,
    paddingHorizontal: 40,
    borderRadius: 14,
    width: "100%",
    alignItems: "center",
  },
  doneBtnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
});
