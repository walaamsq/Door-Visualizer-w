/**
 * Visualization screen — never blank, never stale.
 *
 * Safety layers:
 *  1. LocalErrorBoundary — any render crash shows Arabic message, never white
 *  2. Phase always starts as "compose" — stale generated images never cause opacity=0 white screen
 *  3. Previous preview (from context) shown as reference in compose phase
 *  4. GarageCompositor lazy-mounted after 60ms to prevent startup crash
 *  5. Every nullable value has a concrete fallback
 */

import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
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
import { getDoorByKey } from "@/data/doorTypes";
import { generateDoorVisualization } from "@/services/imageGenerationService";

const GarageCompositor = React.lazy(
  () => import("@/components/GarageCompositor")
);

interface Box { xPct: number; yPct: number; wPct: number; hPct: number }

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const COLOR_HEX: Record<string, string> = {
  أبيض: "#F5F5F5", بيج: "#D8C3A5", رمادي: "#9E9E9E",
  أسود: "#212121", خشبي: "#8B5E3C", ذهبي: "#FFC107",
  فضي: "#CFD8DC", أزرق: "#1565C0",
};

// ─────────────────────────────────────────────────────────────────────────────
// Local Error Boundary — any crash shows Arabic message, never blank white
// ─────────────────────────────────────────────────────────────────────────────

interface EBState { crashed: boolean }

class LocalErrorBoundary extends Component<{ children: React.ReactNode }, EBState> {
  state: EBState = { crashed: false };
  static getDerivedStateFromError(): EBState { return { crashed: true }; }

  render() {
    if (this.state.crashed) {
      return (
        <View style={eb.wrap}>
          <Ionicons name="alert-circle-outline" size={52} color="#A67C52" />
          <Text style={eb.title}>حدث خطأ في عرض الشاشة</Text>
          <Text style={eb.sub}>
            يرجى العودة واختيار الصورة والباب مرة أخرى.
          </Text>
          <TouchableOpacity
            style={eb.btn}
            onPress={() => this.setState({ crashed: false })}
          >
            <Text style={eb.btnTxt}>إعادة المحاولة</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

const eb = StyleSheet.create({
  wrap:   { flex: 1, backgroundColor: "#0A0A0A", alignItems: "center", justifyContent: "center", gap: 16, padding: 32 },
  title:  { color: "#F5F0EB", fontSize: 18, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  sub:    { color: "#8A7A6A", fontSize: 14, textAlign: "center", writingDirection: "rtl", lineHeight: 22 },
  btn:    { marginTop: 8, backgroundColor: "#A67C52", paddingHorizontal: 28, paddingVertical: 14, borderRadius: 12 },
  btnTxt: { color: "#fff", fontWeight: "700", fontSize: 15 },
});

// ─────────────────────────────────────────────────────────────────────────────
// Missing data screen — shown when image or door is absent
// ─────────────────────────────────────────────────────────────────────────────

function MissingDataScreen({
  originalImageUri,
  selectedDoor,
  selectedColor,
}: {
  originalImageUri: string | null;
  selectedDoor:     string | null;
  selectedColor:    string;
}) {
  const colors = useColors();
  const router = useRouter();
  const door = selectedDoor ? getDoorByKey(selectedDoor) : null;

  return (
    <View style={[s.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={5} title="التصور المرئي" />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={[s.noticeBanner, { backgroundColor: `${colors.copper}12`, borderColor: `${colors.copper}30` }]}>
          <Ionicons name="information-circle-outline" size={22} color={colors.copper} />
          <Text style={[s.noticeText, { color: colors.foreground }]}>
            لم يتم العثور على بيانات المعاينة، الرجاء العودة واختيار الصورة والباب مرة أخرى.
          </Text>
        </View>

        {originalImageUri ? (
          <Image source={{ uri: originalImageUri }} style={[s.missingImg, { width: SCREEN_WIDTH - 48 }]} contentFit="cover" />
        ) : (
          <View style={[s.missingImgPlaceholder, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <Ionicons name="image-outline" size={40} color={colors.mutedForeground} />
            <Text style={[s.placeholderTxt, { color: colors.mutedForeground }]}>لم يتم رفع صورة بعد</Text>
          </View>
        )}

        {door ? (
          <View style={[s.doorInfoCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
            <View style={[s.colorDot, { backgroundColor: COLOR_HEX[selectedColor] ?? "#888", borderColor: colors.border }]} />
            <View style={{ flex: 1 }}>
              <Text style={[s.doorName, { color: colors.foreground }]}>{door.nameAr}</Text>
              <Text style={[s.doorColor, { color: colors.mutedForeground }]}>اللون: {selectedColor}</Text>
            </View>
          </View>
        ) : null}

        {!originalImageUri && (
          <TouchableOpacity style={[s.primaryBtn, { backgroundColor: colors.copper }]} onPress={() => router.push("/(tabs)/upload")} activeOpacity={0.85}>
            <Ionicons name="cloud-upload-outline" size={20} color="#fff" style={{ marginLeft: 8 }} />
            <Text style={s.primaryBtnTxt}>رفع صورة المنزل</Text>
          </TouchableOpacity>
        )}
        {originalImageUri && !selectedDoor && (
          <TouchableOpacity style={[s.primaryBtn, { backgroundColor: colors.copper }]} onPress={() => router.push("/(tabs)/door-selection")} activeOpacity={0.85}>
            <Ionicons name="grid-outline" size={20} color="#fff" style={{ marginLeft: 8 }} />
            <Text style={s.primaryBtnTxt}>اختيار نوع الباب</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={[s.secondaryBtn, { borderColor: colors.border }]} onPress={() => router.back()} activeOpacity={0.8}>
          <Ionicons name="arrow-forward" size={18} color={colors.mutedForeground} />
          <Text style={[s.secondaryBtnTxt, { color: colors.mutedForeground }]}>العودة للخطوة السابقة</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Main visualization logic
// ─────────────────────────────────────────────────────────────────────────────

type Phase = "compose" | "enhancing" | "preview";

function VisualizationInner() {
  const colors = useColors();
  const router = useRouter();
  const {
    originalImageUri,
    originalImageBase64,
    openingBox,
    dimensions,
    selectedDoor,
    selectedColor,
    selectedWindowStyle,
    generatedImageBase64,
    setGeneratedImage,
  } = useApp();

  // Always start in "compose" — this prevents the fadeAnim=0 blank-white bug
  // that occurred when phase was initialized directly to "preview".
  // The old generated image is shown as a reference card in compose phase.
  const [phase,         setPhase]         = useState<Phase>("compose");
  const [compositorReady, setCompositorReady] = useState(false);
  const [compositeB64, setCompositeB64]   = useState<string | null>(null);
  const [aiB64,        setAiB64]          = useState<string | null>(null);
  const [aiError,      setAiError]        = useState<string | null>(null);
  const [aiDone,       setAiDone]         = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const t = setTimeout(() => setCompositorReady(true), 60);
    return () => clearTimeout(t);
  }, []);

  const compositorWidth = SCREEN_WIDTH - 24;
  const door     = selectedDoor ? getDoorByKey(selectedDoor) : null;
  const colorHex = COLOR_HEX[selectedColor ?? "أبيض"] ?? "#DDD";

  const defaultBox: Box = { xPct: 0.18, yPct: 0.32, wPct: 0.62, hPct: 0.48 };
  const initialBox: Box = openingBox
    ? {
        xPct: Math.max(0, Math.min(0.85, openingBox.xPct)),
        yPct: Math.max(0, Math.min(0.85, openingBox.yPct)),
        wPct: Math.max(0.15, Math.min(0.90, openingBox.wPct)),
        hPct: Math.max(0.15, Math.min(0.90, openingBox.hPct)),
      }
    : defaultBox;

  const handleCapture = useCallback(
    async (composite: string) => {
      if (!composite || composite.length < 50) return;

      setCompositeB64(composite);
      setAiB64(null);
      setAiError(null);
      setAiDone(false);
      setPhase("enhancing");
      fadeAnim.setValue(0);
      Animated.timing(fadeAnim, { toValue: 1, duration: 350, useNativeDriver: true }).start();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

      if (!selectedDoor || !selectedColor) {
        setGeneratedImage(composite);
        setAiDone(true);
        setPhase("preview");
        return;
      }

      try {
        const result = await generateDoorVisualization({
          originalImageBase64: originalImageBase64 ?? undefined,
          originalMimeType:    "image/jpeg",
          compositeBase64:     composite,
          compositeMimeType:   "image/jpeg",
          doorKey:             selectedDoor,
          color:               selectedColor,
          windowStyle:         selectedWindowStyle ?? "مسطر",
          width:               dimensions?.width  ?? 3.0,
          height:              dimensions?.height ?? 2.1,
          openingBox:          openingBox ?? undefined,
        });

        if (result.base64 && !result.isMock) {
          setAiB64(result.base64);
          setGeneratedImage(result.base64);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        } else {
          setAiB64(null);
          setGeneratedImage(composite);
          setAiError(result.mockReason ?? null);
        }
      } catch {
        setAiB64(null);
        setGeneratedImage(composite);
        setAiError("تعذّر الاتصال بالذكاء الاصطناعي");
      } finally {
        setAiDone(true);
        setPhase("preview");
        fadeAnim.setValue(0);
        Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }).start();
      }
    },
    [
      selectedDoor, selectedColor, selectedWindowStyle, dimensions,
      originalImageBase64, openingBox, setGeneratedImage, fadeAnim,
    ]
  );

  const handleRedo = useCallback(() => {
    setCompositeB64(null);
    setAiB64(null);
    setAiError(null);
    setAiDone(false);
    setPhase("compose");
    fadeAnim.setValue(0);
  }, [fadeAnim]);

  // ── Missing data — never blank ───────────────────────────────────────────
  if (!originalImageUri || !selectedDoor) {
    return (
      <MissingDataScreen
        originalImageUri={originalImageUri}
        selectedDoor={selectedDoor}
        selectedColor={selectedColor ?? "أبيض"}
      />
    );
  }

  const displayB64 = aiB64 ?? compositeB64 ?? generatedImageBase64;
  const isAiResult = !!aiB64 && aiDone;

  return (
    <View style={[s.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={5} title="التصور المرئي" />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* ── COMPOSE phase ───────────────────────────────────────────────── */}
        {phase === "compose" && (
          <>
            {/* Detection badge */}
            <View style={s.rowEnd}>
              <View style={[s.badge, { backgroundColor: `${colors.copper}18`, borderColor: `${colors.copper}40` }]}>
                <Ionicons name={openingBox ? "eye" : "move"} size={13} color={colors.copper} />
                <Text style={[s.badgeText, { color: colors.copper }]}>
                  {openingBox ? "رؤية حاسوبية — تم اكتشاف الفتحة تلقائياً" : "اضبط موضع الباب بالسحب"}
                </Text>
              </View>
            </View>

            {/* GarageCompositor — lazy to prevent startup crash */}
            {compositorReady ? (
              <React.Suspense
                fallback={
                  <View style={[s.compositorFallback, { width: compositorWidth, backgroundColor: colors.card, borderColor: colors.border }]}>
                    <ActivityIndicator color={colors.copper} />
                    <Text style={[s.loadingTxt, { color: colors.mutedForeground }]}>جارٍ تحميل المحاكي…</Text>
                  </View>
                }
              >
                <GarageCompositor
                  propertyUri={originalImageUri}
                  doorKey={selectedDoor}
                  color={selectedColor ?? "أبيض"}
                  windowStyle={selectedWindowStyle ?? "مسطر"}
                  initialBox={initialBox}
                  containerWidth={compositorWidth}
                  realWidthM={dimensions?.width}
                  realHeightM={dimensions?.height}
                  onCapture={handleCapture}
                />
              </React.Suspense>
            ) : (
              /* House photo visible immediately while compositor loads */
              <View style={[s.compositorFallback, { width: compositorWidth, borderColor: colors.border }]}>
                <Image source={{ uri: originalImageUri }} style={[StyleSheet.absoluteFill, { borderRadius: 14 }]} contentFit="cover" />
                <View style={s.spinnerOverlay}>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text style={s.spinnerTxt}>جارٍ التحضير…</Text>
                </View>
              </View>
            )}

            {/* Specs strip */}
            <View style={[s.specsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={s.specItem}>
                <View style={[s.colorDot2, { backgroundColor: colorHex, borderColor: colors.border }]} />
                <Text style={[s.specVal, { color: colors.copper }]}>{selectedColor}</Text>
                <Text style={[s.specLabel, { color: colors.mutedForeground }]}>اللون</Text>
              </View>
              <View style={[s.specDivider, { backgroundColor: colors.border }]} />
              <View style={s.specItem}>
                <Text style={[s.specVal, { color: colors.copper }]}>{door?.nameAr ?? "—"}</Text>
                <Text style={[s.specLabel, { color: colors.mutedForeground }]}>النوع</Text>
              </View>
              <View style={[s.specDivider, { backgroundColor: colors.border }]} />
              <View style={s.specItem}>
                <Text style={[s.specVal, { color: colors.copper }]}>
                  {dimensions?.width ?? "—"}م × {dimensions?.height ?? "—"}م
                </Text>
                <Text style={[s.specLabel, { color: colors.mutedForeground }]}>الأبعاد</Text>
              </View>
            </View>

            {/* Previous preview reference — shown when user comes back after changing options */}
            {generatedImageBase64 && (
              <View style={[s.prevPreviewCard, { borderColor: `${colors.copper}30`, backgroundColor: `${colors.copper}08` }]}>
                <View style={s.prevPreviewHeader}>
                  <Ionicons name="image-outline" size={14} color={colors.copper} />
                  <Text style={[s.prevPreviewLabel, { color: colors.copper }]}>
                    المعاينة السابقة — التقاط جديد سيستبدلها
                  </Text>
                </View>
                <Image
                  source={{ uri: `data:image/jpeg;base64,${generatedImageBase64}` }}
                  style={[s.prevPreviewImg, { width: compositorWidth - 24 }]}
                  contentFit="cover"
                />
              </View>
            )}
          </>
        )}

        {/* ── ENHANCING phase — never blank ───────────────────────────────── */}
        {phase === "enhancing" && (
          <Animated.View style={[s.gap16, { opacity: fadeAnim }]}>
            {/* Status card */}
            <View style={[s.enhancingCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <ActivityIndicator color={colors.copper} size="small" />
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[s.enhancingTitle, { color: colors.foreground }]}>
                  الذكاء الاصطناعي يُولّد الصورة الواقعية
                </Text>
                <Text style={[s.enhancingSub, { color: colors.mutedForeground }]}>
                  {door?.nameAr} • {selectedColor} • {selectedWindowStyle}
                </Text>
              </View>
            </View>

            {/* Always show house + composite while waiting */}
            <View style={[s.previewCard, { borderColor: colors.border }]}>
              <Image
                source={
                  compositeB64
                    ? { uri: `data:image/jpeg;base64,${compositeB64}` }
                    : { uri: originalImageUri }
                }
                style={[s.previewImg, { width: compositorWidth, opacity: 0.6 }]}
                contentFit="cover"
              />
              <View style={s.processingBadge}>
                <ActivityIndicator color={colors.copper} size="small" />
                <Text style={[s.processingBadgeTxt, { color: colors.copper }]}>جارٍ المعالجة…</Text>
              </View>
            </View>

            <Text style={[s.enhancingNote, { color: colors.mutedForeground }]}>
              قد تستغرق العملية 15–30 ثانية
            </Text>
          </Animated.View>
        )}

        {/* ── PREVIEW phase ────────────────────────────────────────────────── */}
        {phase === "preview" && (
          <Animated.View style={[s.gap16, { opacity: fadeAnim }]}>
            {/* Quality badge */}
            {isAiResult ? (
              <View style={[s.qualityBadge, { backgroundColor: `${colors.copper}18`, borderColor: `${colors.copper}40` }]}>
                <Ionicons name="sparkles" size={13} color={colors.copper} />
                <Text style={[s.qualityText, { color: colors.copper }]}>صورة واقعية بالذكاء الاصطناعي</Text>
              </View>
            ) : aiError ? (
              <View style={[s.qualityBadge, { backgroundColor: "#FF6B3318", borderColor: "#FF6B3340" }]}>
                <Ionicons name="warning-outline" size={13} color="#FF6B33" />
                <Text style={[s.qualityText, { color: "#FF6B33" }]}>
                  معاينة محلية — الذكاء الاصطناعي غير متاح حالياً
                </Text>
              </View>
            ) : (
              <View style={[s.qualityBadge, { backgroundColor: `${colors.mutedForeground}14`, borderColor: `${colors.mutedForeground}30` }]}>
                <Ionicons name="image-outline" size={13} color={colors.mutedForeground} />
                <Text style={[s.qualityText, { color: colors.mutedForeground }]}>معاينة محلية</Text>
              </View>
            )}

            {/* Main preview */}
            <View style={[s.previewCard, { borderColor: colors.border }]}>
              <Image
                source={
                  displayB64
                    ? { uri: `data:image/jpeg;base64,${displayB64}` }
                    : { uri: originalImageUri }
                }
                style={[s.previewImg, { width: compositorWidth }]}
                contentFit="cover"
              />
              {/* Before / After row */}
              <View style={s.compareRow}>
                <View style={s.thumbWrap}>
                  <Image source={{ uri: originalImageUri }} style={s.thumb} contentFit="cover" />
                  <Text style={[s.thumbLabel, { color: colors.mutedForeground }]}>قبل</Text>
                </View>
                <View style={[s.compareArrow, { backgroundColor: `${colors.copper}18` }]}>
                  <Ionicons name="arrow-back" size={16} color={colors.copper} />
                </View>
                <View style={s.thumbWrap}>
                  <Image
                    source={displayB64 ? { uri: `data:image/jpeg;base64,${displayB64}` } : { uri: originalImageUri }}
                    style={[s.thumb, { width: 120 }]}
                    contentFit="cover"
                  />
                  <Text style={[s.thumbLabel, { color: colors.copper, fontWeight: "700" }]}>بعد</Text>
                </View>
              </View>
            </View>

            {/* Specs strip */}
            <View style={[s.specsCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={s.specItem}>
                <View style={[s.colorDot2, { backgroundColor: colorHex, borderColor: colors.border }]} />
                <Text style={[s.specVal, { color: colors.copper }]}>{selectedColor}</Text>
                <Text style={[s.specLabel, { color: colors.mutedForeground }]}>اللون</Text>
              </View>
              <View style={[s.specDivider, { backgroundColor: colors.border }]} />
              <View style={s.specItem}>
                <Text style={[s.specVal, { color: colors.copper }]}>{door?.nameAr ?? "—"}</Text>
                <Text style={[s.specLabel, { color: colors.mutedForeground }]}>النوع</Text>
              </View>
              <View style={[s.specDivider, { backgroundColor: colors.border }]} />
              <View style={s.specItem}>
                <Text style={[s.specVal, { color: colors.copper }]}>
                  {dimensions?.width ?? "—"}م × {dimensions?.height ?? "—"}م
                </Text>
                <Text style={[s.specLabel, { color: colors.mutedForeground }]}>الأبعاد</Text>
              </View>
            </View>

            {/* Window style label */}
            <View style={[s.windowStyleCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="grid-outline" size={16} color={colors.copper} />
              <Text style={[s.windowStyleLabel, { color: colors.mutedForeground }]}>نمط النوافذ:</Text>
              <Text style={[s.windowStyleVal, { color: colors.foreground }]}>{selectedWindowStyle}</Text>
            </View>

            {/* Regenerate */}
            <TouchableOpacity
              style={[s.regenBtn, { borderColor: `${colors.copper}60`, backgroundColor: `${colors.copper}10` }]}
              onPress={handleRedo}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={16} color={colors.copper} />
              <Text style={[s.regenTxt, { color: colors.copper }]}>توليد المعاينة مرة أخرى</Text>
            </TouchableOpacity>

            {/* Next CTA */}
            <TouchableOpacity
              style={[s.nextBtn, { backgroundColor: colors.copper }]}
              onPress={() => router.push("/(tabs)/recommendation")}
              activeOpacity={0.85}
            >
              <Ionicons name="arrow-back" size={22} color="#fff" style={{ marginLeft: 8 }} />
              <Text style={s.nextBtnTxt}>التالي — التوصية</Text>
            </TouchableOpacity>
          </Animated.View>
        )}

        {Platform.OS === "web" && <View style={{ height: 40 }} />}
      </ScrollView>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Exported default — always wrapped in the local error boundary
// ─────────────────────────────────────────────────────────────────────────────

export default function VisualizationScreen() {
  return (
    <LocalErrorBoundary>
      <VisualizationInner />
    </LocalErrorBoundary>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  container: { flex: 1 },
  scroll:    { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 32, gap: 14 },
  gap16:     { gap: 16 },

  // Missing data
  noticeBanner:       { flexDirection: "row-reverse", alignItems: "flex-start", gap: 10, padding: 16, borderRadius: 14, borderWidth: 1 },
  noticeText:         { flex: 1, fontSize: 14, lineHeight: 22, writingDirection: "rtl", textAlign: "right" },
  missingImg:         { height: undefined, aspectRatio: 1 / 0.65, borderRadius: 14 },
  missingImgPlaceholder: { height: 180, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center", gap: 10 },
  placeholderTxt:     { fontSize: 14, writingDirection: "rtl" },
  doorInfoCard:       { flexDirection: "row-reverse", alignItems: "center", gap: 12, padding: 16, borderRadius: 14, borderWidth: 1 },
  doorName:           { fontSize: 15, fontWeight: "700", writingDirection: "rtl" },
  doorColor:          { fontSize: 12, writingDirection: "rtl", marginTop: 2 },

  // Badges
  rowEnd:      { alignItems: "flex-end" },
  badge:       { flexDirection: "row-reverse", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5 },
  badgeText:   { fontSize: 12, fontWeight: "600" },
  qualityBadge:{ flexDirection: "row-reverse", alignItems: "center", gap: 6, alignSelf: "flex-end", borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 5 },
  qualityText: { fontSize: 12, fontWeight: "600", writingDirection: "rtl" },

  // Compositor fallback
  compositorFallback: { height: 260, borderRadius: 14, borderWidth: 1, overflow: "hidden", alignItems: "center", justifyContent: "center", gap: 10 },
  spinnerOverlay:     { position: "absolute", bottom: 16, left: 0, right: 0, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 8 },
  spinnerTxt:         { color: "#fff", fontSize: 13, fontWeight: "600", writingDirection: "rtl" },
  loadingTxt:         { fontSize: 13, writingDirection: "rtl" },

  // Previous preview reference
  prevPreviewCard:   { borderRadius: 14, borderWidth: 1, overflow: "hidden", padding: 12, gap: 8 },
  prevPreviewHeader: { flexDirection: "row-reverse", alignItems: "center", gap: 6 },
  prevPreviewLabel:  { fontSize: 12, fontWeight: "600", writingDirection: "rtl" },
  prevPreviewImg:    { height: undefined, aspectRatio: 1 / 0.65, borderRadius: 10, opacity: 0.75 },

  // Enhancing
  enhancingCard:  { flexDirection: "row-reverse", alignItems: "flex-start", gap: 12, borderRadius: 14, borderWidth: 1, padding: 16 },
  enhancingTitle: { fontSize: 14, fontWeight: "700", writingDirection: "rtl" },
  enhancingSub:   { fontSize: 12, writingDirection: "rtl", lineHeight: 18 },
  enhancingNote:  { textAlign: "center", writingDirection: "rtl", fontSize: 11 },

  // Preview
  previewCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  previewImg:  { height: undefined, aspectRatio: 1 / 0.72, borderRadius: 14 },

  processingBadge:    { position: "absolute", top: 10, right: 10, flexDirection: "row-reverse", alignItems: "center", gap: 6, backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  processingBadgeTxt: { fontSize: 11, fontWeight: "700" },

  // Compare
  compareRow:  { flexDirection: "row-reverse", alignItems: "center", gap: 8, padding: 12 },
  thumbWrap:   { alignItems: "center", gap: 4 },
  thumb:       { width: 80, height: 54, borderRadius: 8 },
  thumbLabel:  { fontSize: 10, writingDirection: "rtl" },
  compareArrow:{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },

  // Specs strip
  specsCard:  { borderRadius: 14, padding: 14, borderWidth: 1, flexDirection: "row-reverse", alignItems: "center" },
  specItem:   { flex: 1, alignItems: "center", gap: 4 },
  specLabel:  { fontSize: 10, writingDirection: "rtl" },
  specVal:    { fontSize: 13, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  specDivider:{ width: 1, height: 32, marginHorizontal: 6 },
  colorDot:   { width: 32, height: 32, borderRadius: 16, borderWidth: 1 },
  colorDot2:  { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },

  // Window style row
  windowStyleCard:  { flexDirection: "row-reverse", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, borderWidth: 1 },
  windowStyleLabel: { fontSize: 13, writingDirection: "rtl" },
  windowStyleVal:   { fontSize: 14, fontWeight: "700", writingDirection: "rtl", flex: 1, textAlign: "right" },

  // Buttons
  primaryBtn:    { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 18, borderRadius: 14 },
  primaryBtnTxt: { color: "#fff", fontSize: 16, fontWeight: "700", writingDirection: "rtl" },
  secondaryBtn:  { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  secondaryBtnTxt:{ fontSize: 14, writingDirection: "rtl" },

  nextBtn:    { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 20, borderRadius: 16, shadowColor: "#A67C52", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 10, elevation: 8 },
  nextBtnTxt: { color: "#fff", fontSize: 18, fontWeight: "700", writingDirection: "rtl" },

  regenBtn: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  regenTxt: { fontSize: 14, fontWeight: "600", writingDirection: "rtl" },
});
