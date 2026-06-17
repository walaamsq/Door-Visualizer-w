/**
 * Visualization screen — never shows a blank white screen.
 *
 * Safety layers:
 *  1. LocalErrorBoundary class — catches ANY render crash, shows Arabic message
 *  2. MissingDataScreen — shown when image/door data is absent
 *  3. GarageCompositor is rendered lazily (after mount) so its animated-value
 *     / gesture setup cannot crash the initial paint
 *  4. Every nullable value has a concrete fallback before touching the DOM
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

// ── Lazy import so a Compositor crash never blank-screens the route ────────────
const GarageCompositor = React.lazy(
  () => import("@/components/GarageCompositor")
);

// ── Type shared with GarageCompositor ─────────────────────────────────────────
interface Box { xPct: number; yPct: number; wPct: number; hPct: number }

const { width: SCREEN_WIDTH } = Dimensions.get("window");

const COLOR_HEX: Record<string, string> = {
  أبيض: "#F5F5F5", بيج: "#D8C3A5", رمادي: "#9E9E9E",
  أسود: "#212121", خشبي: "#8B5E3C", ذهبي: "#FFC107",
  فضي: "#CFD8DC", أزرق: "#1565C0",
};

// ─────────────────────────────────────────────────────────────────────────────
// Local Error Boundary — any crash inside this screen shows Arabic text, never
// a blank white screen.
// ─────────────────────────────────────────────────────────────────────────────

interface EBState { crashed: boolean; message: string }

class LocalErrorBoundary extends Component<
  { children: React.ReactNode },
  EBState
> {
  state: EBState = { crashed: false, message: "" };

  static getDerivedStateFromError(e: unknown): EBState {
    const msg = e instanceof Error ? e.message : String(e);
    return { crashed: true, message: msg };
  }

  render() {
    if (this.state.crashed) {
      return (
        <View style={eb.wrap}>
          <Ionicons name="alert-circle-outline" size={52} color="#A67C52" />
          <Text style={eb.title}>حدث خطأ في عرض الشاشة</Text>
          <Text style={eb.sub}>
            {
              "لم يتم العثور على بيانات المعاينة، الرجاء العودة واختيار الصورة والباب مرة أخرى."
            }
          </Text>
          <TouchableOpacity
            style={eb.btn}
            onPress={() => this.setState({ crashed: false, message: "" })}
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
  wrap: {
    flex: 1,
    backgroundColor: "#0A0A0A",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 32,
  },
  title: {
    color: "#F5F0EB",
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    writingDirection: "rtl",
  },
  sub: {
    color: "#8A7A6A",
    fontSize: 14,
    textAlign: "center",
    writingDirection: "rtl",
    lineHeight: 22,
  },
  btn: {
    marginTop: 8,
    backgroundColor: "#A67C52",
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 12,
  },
  btnTxt: { color: "#fff", fontWeight: "700", fontSize: 15 },
});

// ─────────────────────────────────────────────────────────────────────────────
// MissingDataScreen — shown when the user lands here without completing the
// wizard. Shows whatever partial data is available plus a clear back button.
// ─────────────────────────────────────────────────────────────────────────────

function MissingDataScreen({
  originalImageUri,
  selectedDoor,
  selectedColor,
}: {
  originalImageUri: string | null;
  selectedDoor: string | null;
  selectedColor: string;
}) {
  const colors = useColors();
  const router = useRouter();
  const door = selectedDoor ? getDoorByKey(selectedDoor) : null;

  return (
    <View style={[s.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={5} title="التصور المرئي" />

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Main notice */}
        <View
          style={[
            s.noticeBanner,
            { backgroundColor: `${colors.copper}12`, borderColor: `${colors.copper}30` },
          ]}
        >
          <Ionicons name="information-circle-outline" size={22} color={colors.copper} />
          <Text style={[s.noticeText, { color: colors.foreground }]}>
            لم يتم العثور على بيانات المعاينة، الرجاء العودة واختيار الصورة والباب مرة أخرى.
          </Text>
        </View>

        {/* Show uploaded image if available */}
        {originalImageUri ? (
          <View style={[s.card, { borderColor: colors.border }]}>
            <Text style={[s.placeholderTxt, { color: colors.mutedForeground }]}>
              الصورة المرفوعة
            </Text>
            <Image
              source={{ uri: originalImageUri }}
              style={[s.uploadedImg, { width: SCREEN_WIDTH - 48 }]}
              contentFit="cover"
            />
          </View>
        ) : (
          <View
            style={[
              s.card,
              s.uploadPlaceholder,
              { borderColor: colors.border, backgroundColor: colors.card },
            ]}
          >
            <Ionicons
              name="image-outline"
              size={40}
              color={colors.mutedForeground}
            />
            <Text style={[s.placeholderTxt, { color: colors.mutedForeground }]}>
              لم يتم رفع صورة بعد
            </Text>
          </View>
        )}

        {/* Show door info if available */}
        {door ? (
          <View
            style={[
              s.card,
              s.doorInfo,
              { borderColor: colors.border, backgroundColor: colors.card },
            ]}
          >
            <View
              style={[
                s.colorSwatch,
                {
                  backgroundColor: COLOR_HEX[selectedColor] ?? "#888",
                  borderColor: colors.border,
                },
              ]}
            />
            <View style={{ flex: 1 }}>
              <Text style={[s.doorName, { color: colors.foreground }]}>
                {door.nameAr}
              </Text>
              <Text style={[s.doorColor, { color: colors.mutedForeground }]}>
                اللون: {selectedColor}
              </Text>
            </View>
          </View>
        ) : (
          <View
            style={[
              s.card,
              s.doorInfo,
              { borderColor: colors.border, backgroundColor: colors.card },
            ]}
          >
            <Ionicons
              name="cube-outline"
              size={28}
              color={colors.mutedForeground}
            />
            <Text style={[s.placeholderTxt, { color: colors.mutedForeground }]}>
              لم يتم اختيار نوع الباب
            </Text>
          </View>
        )}

        {/* Navigation buttons */}
        {!originalImageUri && (
          <TouchableOpacity
            style={[s.primaryBtn, { backgroundColor: colors.copper }]}
            onPress={() => router.push("/(tabs)/upload")}
            activeOpacity={0.85}
          >
            <Ionicons name="cloud-upload-outline" size={20} color="#fff" style={{ marginLeft: 8 }} />
            <Text style={s.primaryBtnTxt}>رفع صورة المنزل</Text>
          </TouchableOpacity>
        )}

        {originalImageUri && !selectedDoor && (
          <TouchableOpacity
            style={[s.primaryBtn, { backgroundColor: colors.copper }]}
            onPress={() => router.push("/(tabs)/door-selection")}
            activeOpacity={0.85}
          >
            <Ionicons name="grid-outline" size={20} color="#fff" style={{ marginLeft: 8 }} />
            <Text style={s.primaryBtnTxt}>اختيار نوع الباب</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[s.secondaryBtn, { borderColor: colors.border }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Ionicons name="arrow-forward" size={18} color={colors.mutedForeground} />
          <Text style={[s.secondaryBtnTxt, { color: colors.mutedForeground }]}>
            العودة للخطوة السابقة
          </Text>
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

  // Gate GarageCompositor rendering until after first paint — prevents
  // animated-value / gesture-setup crashes from showing a blank screen.
  const [compositorReady, setCompositorReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setCompositorReady(true), 60);
    return () => clearTimeout(t);
  }, []);

  const [phase, setPhase] = useState<Phase>(() =>
    generatedImageBase64 ? "preview" : "compose"
  );

  const compositeRef = useRef<string | null>(null);
  const [compositeB64, setCompositeB64] = useState<string | null>(null);
  const [aiB64,   setAiB64]   = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiDone,  setAiDone]  = useState(false);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const compositorWidth = SCREEN_WIDTH - 24;
  const door     = selectedDoor ? getDoorByKey(selectedDoor) : null;
  const colorHex = COLOR_HEX[selectedColor ?? "أبيض"] ?? "#DDD";

  // Restore preview if returning to this screen after generation
  useEffect(() => {
    if (generatedImageBase64 && phase === "compose") {
      setAiB64(generatedImageBase64);
      setAiDone(true);
      setPhase("preview");
      fadeAnim.setValue(1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

      compositeRef.current = composite;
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
          windowStyle:         selectedWindowStyle ?? "",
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
    compositeRef.current = null;
    setAiB64(null);
    setAiError(null);
    setAiDone(false);
    setPhase("compose");
    fadeAnim.setValue(0);
  }, [fadeAnim]);

  // ── Missing data — show a helpful screen, never blank ─────────────────────
  if (!originalImageUri || !selectedDoor) {
    return (
      <MissingDataScreen
        originalImageUri={originalImageUri}
        selectedDoor={selectedDoor}
        selectedColor={selectedColor ?? "أبيض"}
      />
    );
  }

  // displayB64: AI result → local composite → previously saved image
  const displayB64 = aiB64 ?? compositeB64 ?? generatedImageBase64;
  const isAiResult = !!aiB64 && aiDone;

  return (
    <View style={[s.container, { backgroundColor: colors.background }]}>
      <ProgressHeader step={5} title="التصور المرئي" />

      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
      >

        {/* ── COMPOSE phase ─────────────────────────────────────────────────── */}
        {phase === "compose" && (
          <>
            {/* Instruction badge */}
            <View style={s.rowEnd}>
              <View
                style={[
                  s.badge,
                  { backgroundColor: `${colors.copper}18`, borderColor: `${colors.copper}40` },
                ]}
              >
                <Ionicons name="move" size={13} color={colors.copper} />
                <Text style={[s.badgeText, { color: colors.copper }]}>
                  {openingBox ? "تم اكتشاف الفتحة تلقائياً" : "اضبط موضع الباب بالسحب"}
                </Text>
              </View>
            </View>

            {/* GarageCompositor — rendered lazily after mount */}
            {compositorReady ? (
              <React.Suspense
                fallback={
                  <View
                    style={[
                      s.compositorPlaceholder,
                      { width: compositorWidth, backgroundColor: colors.card, borderColor: colors.border },
                    ]}
                  >
                    <ActivityIndicator color={colors.copper} />
                    <Text style={[s.loadingTxt, { color: colors.mutedForeground }]}>
                      جارٍ تحميل المحاكي…
                    </Text>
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
              /* Before compositor is ready: show house photo + spinner */
              <View
                style={[
                  s.compositorPlaceholder,
                  { width: compositorWidth, borderColor: colors.border },
                ]}
              >
                <Image
                  source={{ uri: originalImageUri }}
                  style={[StyleSheet.absoluteFill, { borderRadius: 14 }]}
                  contentFit="cover"
                />
                <View style={s.compositorSpinnerOverlay}>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text style={s.compositorSpinnerTxt}>جارٍ التحضير…</Text>
                </View>
              </View>
            )}

            {/* Door specs strip */}
            <View
              style={[
                s.specsCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={s.specItem}>
                <View
                  style={[
                    s.colorDot,
                    { backgroundColor: colorHex, borderColor: colors.border },
                  ]}
                />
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
          </>
        )}

        {/* ── ENHANCING phase — composite always visible, never blank ─────── */}
        {phase === "enhancing" && (
          <Animated.View style={[s.gap16, { opacity: fadeAnim }]}>
            {/* Loading card */}
            <View
              style={[
                s.enhancingCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <ActivityIndicator color={colors.copper} size="small" />
              <View style={s.enhancingTextCol}>
                <Text style={[s.enhancingTitle, { color: colors.foreground }]}>
                  الذكاء الاصطناعي يُولّد الصورة الواقعية
                </Text>
                <Text style={[s.enhancingSub, { color: colors.mutedForeground }]}>
                  مطابقة الإضاءة والظلال والمواد مع الصورة الأصلية…
                </Text>
              </View>
            </View>

            {/* Always show composite preview */}
            {(compositeB64 ?? generatedImageBase64) && (
              <View style={[s.previewCard, { borderColor: colors.border }]}>
                <Image
                  source={{
                    uri: `data:image/jpeg;base64,${compositeB64 ?? generatedImageBase64}`,
                  }}
                  style={[s.previewImg, { width: compositorWidth, opacity: 0.6 }]}
                  contentFit="cover"
                />
                <View style={s.processingBadgeWrap}>
                  <ActivityIndicator color={colors.copper} size="small" />
                  <Text style={[s.processingBadgeText, { color: colors.copper }]}>
                    جارٍ المعالجة…
                  </Text>
                </View>
              </View>
            )}

            {/* Fallback if no composite yet */}
            {!(compositeB64 ?? generatedImageBase64) && (
              <View style={[s.previewCard, { borderColor: colors.border }]}>
                <Image
                  source={{ uri: originalImageUri }}
                  style={[s.previewImg, { width: compositorWidth, opacity: 0.5 }]}
                  contentFit="cover"
                />
              </View>
            )}

            <Text style={[s.enhancingNote, { color: colors.mutedForeground }]}>
              قد تستغرق العملية 15–30 ثانية
            </Text>
          </Animated.View>
        )}

        {/* ── PREVIEW phase ─────────────────────────────────────────────────── */}
        {phase === "preview" && (
          <Animated.View style={[s.gap16, { opacity: fadeAnim }]}>
            {/* Quality badge */}
            {isAiResult ? (
              <View
                style={[
                  s.qualityBadge,
                  { backgroundColor: `${colors.copper}18`, borderColor: `${colors.copper}40` },
                ]}
              >
                <Ionicons name="sparkles" size={13} color={colors.copper} />
                <Text style={[s.qualityText, { color: colors.copper }]}>
                  صورة واقعية بالذكاء الاصطناعي
                </Text>
              </View>
            ) : aiError ? (
              <View
                style={[
                  s.qualityBadge,
                  { backgroundColor: "#FF6B3318", borderColor: "#FF6B3340" },
                ]}
              >
                <Ionicons name="warning-outline" size={13} color="#FF6B33" />
                <Text style={[s.qualityText, { color: "#FF6B33" }]}>
                  معاينة محلية — خدمة الذكاء الاصطناعي غير متاحة حالياً
                </Text>
              </View>
            ) : (
              <View
                style={[
                  s.qualityBadge,
                  {
                    backgroundColor: `${colors.mutedForeground}14`,
                    borderColor: `${colors.mutedForeground}30`,
                  },
                ]}
              >
                <Ionicons name="image-outline" size={13} color={colors.mutedForeground} />
                <Text style={[s.qualityText, { color: colors.mutedForeground }]}>
                  معاينة محلية
                </Text>
              </View>
            )}

            {/* Main preview image or fallback */}
            <View style={[s.previewCard, { borderColor: colors.border }]}>
              {displayB64 ? (
                <Image
                  source={{ uri: `data:image/jpeg;base64,${displayB64}` }}
                  style={[s.previewImg, { width: compositorWidth }]}
                  contentFit="cover"
                />
              ) : (
                <Image
                  source={{ uri: originalImageUri }}
                  style={[s.previewImg, { width: compositorWidth }]}
                  contentFit="cover"
                />
              )}

              {/* Before / After comparison row */}
              <View style={s.compareRow}>
                <View style={s.thumbWrap}>
                  <Image
                    source={{ uri: originalImageUri }}
                    style={s.thumb}
                    contentFit="cover"
                  />
                  <Text style={[s.thumbLabel, { color: colors.mutedForeground }]}>قبل</Text>
                </View>

                <View
                  style={[s.compareArrow, { backgroundColor: `${colors.copper}18` }]}
                >
                  <Ionicons name="arrow-back" size={16} color={colors.copper} />
                </View>

                <View style={s.thumbWrap}>
                  {displayB64 ? (
                    <Image
                      source={{ uri: `data:image/jpeg;base64,${displayB64}` }}
                      style={[s.thumb, s.thumbAfter]}
                      contentFit="cover"
                    />
                  ) : (
                    <Image
                      source={{ uri: originalImageUri }}
                      style={[s.thumb, s.thumbAfter]}
                      contentFit="cover"
                    />
                  )}
                  <Text
                    style={[
                      s.thumbLabel,
                      { color: colors.copper, fontWeight: "700" },
                    ]}
                  >
                    بعد
                  </Text>
                </View>
              </View>
            </View>

            {/* Specs strip */}
            <View
              style={[
                s.specsCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={s.specItem}>
                <View
                  style={[
                    s.colorDot,
                    { backgroundColor: colorHex, borderColor: colors.border },
                  ]}
                />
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

            {/* Regenerate button */}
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
  scroll: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 32, gap: 14 },
  gap16: { gap: 16 },

  // ── Missing data screen
  noticeBanner: {
    flexDirection: "row-reverse",
    alignItems: "flex-start",
    gap: 10,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
  },
  noticeText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 22,
    writingDirection: "rtl",
    textAlign: "right",
  },
  card: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  uploadedImg: { height: undefined, aspectRatio: 1 / 0.65, borderRadius: 14 },
  uploadPlaceholder: {
    height: 180,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  placeholderTxt: { fontSize: 14, writingDirection: "rtl" },
  doorInfo: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 12,
    padding: 16,
  },
  colorSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
  },
  doorName: { fontSize: 15, fontWeight: "700", writingDirection: "rtl" },
  doorColor: { fontSize: 12, writingDirection: "rtl", marginTop: 2 },

  // ── Badges / instructions
  rowEnd: { alignItems: "flex-end" },
  badge: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  badgeText: { fontSize: 12, fontWeight: "600" },

  qualityBadge: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-end",
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  qualityText: { fontSize: 12, fontWeight: "600", writingDirection: "rtl" },

  // ── Compositor placeholder (shown while lazy-loading)
  compositorPlaceholder: {
    height: 260,
    borderRadius: 14,
    borderWidth: 1,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  compositorSpinnerOverlay: {
    position: "absolute",
    bottom: 16,
    left: 0,
    right: 0,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  compositorSpinnerTxt: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
    writingDirection: "rtl",
  },
  loadingTxt: { fontSize: 13, writingDirection: "rtl" },

  // ── Enhancing phase
  enhancingCard: {
    flexDirection: "row-reverse",
    alignItems: "flex-start",
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  enhancingTextCol: { flex: 1, gap: 4 },
  enhancingTitle: { fontSize: 14, fontWeight: "700", writingDirection: "rtl" },
  enhancingSub:   { fontSize: 12, writingDirection: "rtl", lineHeight: 18 },
  enhancingNote:  { textAlign: "center", writingDirection: "rtl", fontSize: 11 },

  // ── Preview card
  previewCard: { borderRadius: 16, borderWidth: 1, overflow: "hidden" },
  previewImg:  { height: undefined, aspectRatio: 1 / 0.72, borderRadius: 14 },

  processingBadgeWrap: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  processingBadgeText: { fontSize: 11, fontWeight: "700" },

  // ── Comparison
  compareRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 8,
    padding: 12,
  },
  thumbWrap:   { alignItems: "center", gap: 4 },
  thumb:       { width: 80,  height: 54, borderRadius: 8 },
  thumbAfter:  { width: 120 },
  thumbLabel:  { fontSize: 10, writingDirection: "rtl" },
  compareArrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Specs strip
  specsCard: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    flexDirection: "row-reverse",
    alignItems: "center",
  },
  specItem:    { flex: 1, alignItems: "center", gap: 4 },
  specLabel:   { fontSize: 10, writingDirection: "rtl" },
  specVal:     { fontSize: 13, fontWeight: "700", textAlign: "center", writingDirection: "rtl" },
  specDivider: { width: 1, height: 32, marginHorizontal: 6 },
  colorDot:    { width: 18, height: 18, borderRadius: 9, borderWidth: 1 },

  // ── Buttons
  primaryBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 18,
    borderRadius: 14,
  },
  primaryBtnTxt: { color: "#fff", fontSize: 16, fontWeight: "700", writingDirection: "rtl" },

  secondaryBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryBtnTxt: { fontSize: 14, writingDirection: "rtl" },

  nextBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 20,
    borderRadius: 16,
    shadowColor: "#A67C52",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 8,
  },
  nextBtnTxt: { color: "#fff", fontSize: 18, fontWeight: "700", writingDirection: "rtl" },

  regenBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  regenTxt: { fontSize: 14, fontWeight: "600", writingDirection: "rtl" },
});
