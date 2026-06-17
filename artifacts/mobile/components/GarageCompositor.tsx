import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system";
import { LinearGradient } from "expo-linear-gradient";
import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Image } from "expo-image";
import { captureRef } from "react-native-view-shot";
import { useColors } from "@/hooks/useColors";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface Box {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
}

interface Props {
  propertyUri: string;
  doorKey: string;
  color: string;
  windowStyle: string;
  initialBox: Box;
  containerWidth: number;
  onCapture: (base64: string) => void;
}

// ── Door colour palette ───────────────────────────────────────────────────────

interface CS {
  base: string; light: string; lighter: string;
  dark: string; darker: string; highlight: string; frame: string;
}

const PALETTE: Record<string, CS> = {
  أبيض:  { base:"#E8E4DC", light:"#F2EFE8", lighter:"#F8F7F4", dark:"#C8C4BC", darker:"#AEAAA2", highlight:"#FAFAF8", frame:"#B0ACA4" },
  بيج:   { base:"#C4A87A", light:"#D4BC90", lighter:"#DECCAA", dark:"#A89060", darker:"#8C7850", highlight:"#E2CEA6", frame:"#8C7850" },
  رمادي: { base:"#787E84", light:"#8C9298", lighter:"#A2A8AE", dark:"#606670", darker:"#4A5058", highlight:"#B0B8C0", frame:"#4A5058" },
  أسود:  { base:"#282828", light:"#343434", lighter:"#404040", dark:"#181818", darker:"#0C0C0C", highlight:"#4A4A4A", frame:"#121212" },
  خشبي:  { base:"#7C4E2A", light:"#8E6038", lighter:"#A07244", dark:"#643C1E", darker:"#4E2E14", highlight:"#B08450", frame:"#4E2E14" },
  ذهبي:  { base:"#C9A84C", light:"#DDB85E", lighter:"#ECC870", dark:"#B4943C", darker:"#9A7E2E", highlight:"#F0D880", frame:"#9A7E2E" },
  فضي:   { base:"#A8B4BC", light:"#BCC8D0", lighter:"#CCD8E0", dark:"#909CA4", darker:"#78848C", highlight:"#D4E0E8", frame:"#78848C" },
  أزرق:  { base:"#1E4A7E", light:"#265A96", lighter:"#2E6AAE", dark:"#163A66", darker:"#0E2A4E", highlight:"#3A7EC0", frame:"#0E2A4E" },
};
const FALLBACK_CS: CS = { base:"#B0ACA4", light:"#C8C4BC", lighter:"#D8D4CC", dark:"#909088", darker:"#707068", highlight:"#D8D4CC", frame:"#707068" };
const cs = (color: string): CS => PALETTE[color] ?? FALLBACK_CS;

// ── Door panel renderers ──────────────────────────────────────────────────────

function GlassPane({ w, h, fc }: { w: number; h: number; fc: string }) {
  return (
    <View style={{ width: w, height: h, borderRadius: 1, borderWidth: 1, borderColor: fc, overflow: "hidden" }}>
      <LinearGradient colors={["#C2D8E8AA", "#88AABCEE", "#B0CCDACC"]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
      <View style={{ position: "absolute", top: 3, left: 4, width: w * 0.3, height: h * 0.28, backgroundColor: "rgba(255,255,255,0.42)", borderRadius: 1, transform: [{ skewY: "-8deg" }] }} />
    </View>
  );
}

function DoorContent({ doorKey, color, windowStyle, width: w, height: h }: { doorKey: string; color: string; windowStyle: string; width: number; height: number }) {
  const c = cs(color);
  const hasWindow = windowStyle !== "صلب بدون نوافذ" && windowStyle !== "بدون نوافذ" && windowStyle !== "solid";

  if (doorKey === "panorama") {
    const cols = 3;
    const cw = (w - (cols - 1) * 4) / cols;
    return (
      <View style={{ width: w, height: h, flexDirection: "row", gap: 4, overflow: "hidden" }}>
        {Array.from({ length: cols }).map((_, i) => (
          <View key={i} style={{ width: cw, height: h, borderRadius: 1, overflow: "hidden", borderWidth: 1.5, borderColor: c.frame }}>
            <LinearGradient colors={["#C0D4E4CC", "#7A9CB4EE", "#ACC4D4CC"]} locations={[0, 0.5, 1]} style={StyleSheet.absoluteFill} />
            <LinearGradient colors={[c.lighter, c.base]} style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 14 }} />
            <View style={{ position: "absolute", top: 10, left: 8, width: cw * 0.25, height: "35%", backgroundColor: "rgba(255,255,255,0.38)", borderRadius: 2, transform: [{ skewY: "-10deg" }] }} />
          </View>
        ))}
      </View>
    );
  }

  if (doorKey === "roll") {
    const slats = Math.max(8, Math.round(h / 18));
    const sh = h / slats;
    return (
      <View style={{ width: w, height: h, overflow: "hidden" }}>
        {Array.from({ length: slats }).map((_, i) => (
          <LinearGradient key={i} colors={[c.lighter, c.base, c.dark]} locations={[0, 0.4, 1]} style={{ width: w, height: sh, borderBottomWidth: 1, borderBottomColor: c.darker }}>
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1.5, backgroundColor: c.highlight, opacity: 0.6 }} />
          </LinearGradient>
        ))}
      </View>
    );
  }

  if (doorKey === "sliding") {
    const hw = w / 2 - 3;
    return (
      <View style={{ width: w, height: h, flexDirection: "row", gap: 6, overflow: "hidden" }}>
        {[0, 1].map((i) => (
          <LinearGradient key={i} colors={[c.lighter, c.base, c.dark]} locations={[0, 0.4, 1]} style={{ width: hw, height: h, borderWidth: 1, borderColor: c.frame, borderRadius: 1 }}>
            <View style={{ position: "absolute", left: "48%", top: 8, bottom: 8, width: 1, backgroundColor: c.darker, opacity: 0.4 }} />
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, backgroundColor: c.highlight, opacity: 0.6 }} />
            {hasWindow && (
              <View style={{ position: "absolute", top: "18%", left: 10, right: 10, height: "38%", borderRadius: 2, overflow: "hidden", borderWidth: 1, borderColor: c.frame }}>
                <LinearGradient colors={["#C0D4E4CC", "#7A9CB4EE"]} style={StyleSheet.absoluteFill} />
                <View style={{ position: "absolute", top: 4, left: 6, width: "35%", height: "30%", backgroundColor: "rgba(255,255,255,0.4)", borderRadius: 1 }} />
              </View>
            )}
          </LinearGradient>
        ))}
      </View>
    );
  }

  // sectional (default)
  const panels = 4;
  const ph = h / panels;
  return (
    <View style={{ width: w, height: h, overflow: "hidden" }}>
      {Array.from({ length: panels }).map((_, i) => (
        <LinearGradient key={i} colors={[c.lighter, c.base, c.dark]} locations={[0, 0.35, 1]} style={{ width: w, height: ph, borderBottomWidth: i < panels - 1 ? 1.5 : 0, borderBottomColor: c.darker }}>
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 2, backgroundColor: c.highlight, opacity: 0.7 }} />
          <View style={{ position: "absolute", top: ph * 0.42, left: 10, right: 10, height: 1, backgroundColor: c.darker, opacity: 0.35 }} />
          <View style={{ position: "absolute", top: ph * 0.44, left: 10, right: 10, height: 1, backgroundColor: c.highlight, opacity: 0.35 }} />
          {i === 0 && hasWindow && (
            <View style={{ position: "absolute", bottom: 7, left: 0, right: 0, flexDirection: "row", paddingHorizontal: w * 0.08, gap: 4 }}>
              {[0, 1, 2, 3].map((j) => (
                <GlassPane key={j} w={(w * 0.84) / 4 - 4} h={ph * 0.58} fc={c.frame} />
              ))}
            </View>
          )}
        </LinearGradient>
      ))}
    </View>
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const HANDLE_VIS = 22;   // visible dot size
const HANDLE_HIT = 44;   // invisible hit area (larger for easy touch)
const MIN_PCT    = 0.08;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

type Zone = "TL" | "TR" | "BL" | "BR" | "MOVE" | null;

function detectZone(lx: number, ly: number, bx: number, by: number, bw: number, bh: number): Zone {
  const h = HANDLE_HIT;
  if (Math.abs(lx - bx)        <= h && Math.abs(ly - by)        <= h) return "TL";
  if (Math.abs(lx - (bx + bw)) <= h && Math.abs(ly - by)        <= h) return "TR";
  if (Math.abs(lx - bx)        <= h && Math.abs(ly - (by + bh)) <= h) return "BL";
  if (Math.abs(lx - (bx + bw)) <= h && Math.abs(ly - (by + bh)) <= h) return "BR";
  if (lx > bx + h && lx < bx + bw - h && ly > by + h && ly < by + bh - h) return "MOVE";
  return null;
}

// ── Main GarageCompositor ─────────────────────────────────────────────────────

export default function GarageCompositor({
  propertyUri,
  doorKey,
  color,
  windowStyle,
  initialBox,
  containerWidth,
  onCapture,
}: Props) {
  const colors = useColors();
  const compositorRef = useRef<View>(null);
  const containerHeight = Math.round(containerWidth * 0.72);

  const [box, setBox]             = useState<Box>(initialBox);
  const [capturing, setCapturing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [showUI, setShowUI]       = useState(true); // hides handles + debug during capture

  // Mutable refs (PanResponder closures read these)
  const boxRef       = useRef(box);
  boxRef.current     = box;
  const activeZone   = useRef<Zone>(null);
  const startBox     = useRef<Box>(box);
  const startDx      = useRef(0);
  const startDy      = useRef(0);

  // ── Single PanResponder on the compositor ─────────────────────────────────
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        // Capture touch from the very first event so children don't steal it
        onStartShouldSetPanResponder:        () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder:         () => true,
        onMoveShouldSetPanResponderCapture:  () => true,

        onPanResponderGrant: (e, g) => {
          // locationX/Y is relative to the compositor view — exactly what we need
          const lx = e.nativeEvent.locationX ?? g.x0;
          const ly = e.nativeEvent.locationY ?? g.y0;
          const b  = boxRef.current;
          const bx = b.xPct * containerWidth;
          const by = b.yPct * containerHeight;
          const bw = b.wPct * containerWidth;
          const bh = b.hPct * containerHeight;

          activeZone.current = detectZone(lx, ly, bx, by, bw, bh);
          startBox.current   = { ...b };
          startDx.current    = g.dx;
          startDy.current    = g.dy;
        },

        onPanResponderMove: (_, g) => {
          const zone = activeZone.current;
          if (!zone) return;

          const dx = (g.dx - startDx.current) / containerWidth;
          const dy = (g.dy - startDy.current) / containerHeight;
          const s  = startBox.current;
          let { xPct, yPct, wPct, hPct } = s;

          if (zone === "MOVE") {
            xPct = clamp(s.xPct + dx, 0, 1 - s.wPct);
            yPct = clamp(s.yPct + dy, 0, 1 - s.hPct);
          } else if (zone === "TL") {
            xPct = clamp(s.xPct + dx, 0, s.xPct + s.wPct - MIN_PCT);
            yPct = clamp(s.yPct + dy, 0, s.yPct + s.hPct - MIN_PCT);
            wPct = s.wPct - (xPct - s.xPct);
            hPct = s.hPct - (yPct - s.yPct);
          } else if (zone === "TR") {
            wPct = clamp(s.wPct + dx, MIN_PCT, 1 - s.xPct);
            yPct = clamp(s.yPct + dy, 0, s.yPct + s.hPct - MIN_PCT);
            hPct = s.hPct - (yPct - s.yPct);
          } else if (zone === "BL") {
            xPct = clamp(s.xPct + dx, 0, s.xPct + s.wPct - MIN_PCT);
            wPct = s.wPct - (xPct - s.xPct);
            hPct = clamp(s.hPct + dy, MIN_PCT, 1 - s.yPct);
          } else {
            // BR
            wPct = clamp(s.wPct + dx, MIN_PCT, 1 - s.xPct);
            hPct = clamp(s.hPct + dy, MIN_PCT, 1 - s.yPct);
          }

          setBox({ xPct, yPct, wPct, hPct });
        },

        onPanResponderRelease: () => {
          if (activeZone.current) {
            setStatusMsg("تم تحديث التحديد");
            setTimeout(() => setStatusMsg(null), 1500);
          }
          activeZone.current = null;
        },

        onPanResponderTerminate: () => {
          activeZone.current = null;
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [containerWidth, containerHeight]
  );

  // ── Reset ─────────────────────────────────────────────────────────────────
  const handleReset = useCallback(() => {
    setBox(initialBox);
    setStatusMsg("تم إعادة التعيين");
    setTimeout(() => setStatusMsg(null), 1200);
  }, [initialBox]);

  // ── Capture ───────────────────────────────────────────────────────────────
  const handleCapture = useCallback(async () => {
    if (!compositorRef.current) return;
    setCapturing(true);
    setShowUI(false);

    await new Promise<void>((r) => setTimeout(r, 250));

    try {
      const uri = await captureRef(compositorRef, {
        format: "jpg",
        quality: 0.92,
        result: Platform.OS === "web" ? "data-uri" : "tmpfile",
      });

      let base64 = "";
      if (uri.startsWith("data:")) {
        base64 = uri.split(",")[1] ?? "";
      } else {
        base64 = await FileSystem.readAsStringAsync(uri, {
          encoding: "base64" as never,
        });
      }

      if (base64 && base64.length > 100) {
        setStatusMsg("تم توليد المعاينة بنجاح ✓");
        setTimeout(() => setStatusMsg(null), 2000);
        onCapture(base64);
      } else {
        setStatusMsg("فشل التقاط المعاينة — حاول مجددًا");
        setTimeout(() => setStatusMsg(null), 3000);
      }
    } catch (err) {
      console.error("GarageCompositor capture error:", err);
      setStatusMsg("خطأ أثناء التوليد — حاول مجددًا");
      setTimeout(() => setStatusMsg(null), 3000);
    } finally {
      setCapturing(false);
      setShowUI(true);
    }
  }, [onCapture]);

  // ── Pixel coords ──────────────────────────────────────────────────────────
  const bx = box.xPct * containerWidth;
  const by = box.yPct * containerHeight;
  const bw = box.wPct * containerWidth;
  const bh = box.hPct * containerHeight;

  const headerH = Math.max(8, bh * 0.055);
  const jambW   = Math.max(5, bw * 0.038);
  const shadowH = Math.max(6, bh * 0.035);

  return (
    <View style={{ gap: 10 }}>

      {/* ── Compositor ── */}
      <View
        ref={compositorRef}
        style={{
          width: containerWidth,
          height: containerHeight,
          borderRadius: 14,
          overflow: "hidden",
          backgroundColor: "#0A0A0A",
        }}
        {...panResponder.panHandlers}
      >
        {/* House photo */}
        <Image
          source={{ uri: propertyUri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          pointerEvents="none"
        />

        {/* Recessed wall shadow around opening */}
        <View
          style={{
            position: "absolute",
            left: bx - 4, top: by - 4,
            width: bw + 8, height: bh + 8,
            backgroundColor: "rgba(0,0,0,0.22)",
            borderRadius: 2,
          }}
          pointerEvents="none"
        />

        {/* Dark garage interior */}
        <View
          style={{
            position: "absolute",
            left: bx + jambW, top: by + headerH,
            width: bw - jambW * 2, height: bh - headerH,
            backgroundColor: "#0D0D0D",
          }}
          pointerEvents="none"
        />

        {/* ── Door panel — clipped exactly to selection box ── */}
        <View
          style={{
            position: "absolute",
            left: bx, top: by,
            width: bw, height: bh,
            overflow: "hidden",
            elevation: 8,
          }}
          pointerEvents="none"
        >
          <DoorContent
            doorKey={doorKey}
            color={color}
            windowStyle={windowStyle}
            width={bw}
            height={bh}
          />
          {/* Green debug border — hidden during capture */}
          {showUI && (
            <View
              style={{
                position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
                borderWidth: 3, borderColor: "#00FF88",
              }}
              pointerEvents="none"
            />
          )}
        </View>

        {/* Jamb & header shadows */}
        <LinearGradient
          colors={["rgba(0,0,0,0.50)", "rgba(0,0,0,0.0)"]}
          style={{ position: "absolute", left: bx, top: by, width: bw, height: headerH * 1.5 }}
          pointerEvents="none"
        />
        <LinearGradient
          colors={["rgba(0,0,0,0.32)", "transparent"]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          style={{ position: "absolute", left: bx, top: by, width: jambW * 1.6, height: bh }}
          pointerEvents="none"
        />
        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.28)"]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          style={{ position: "absolute", left: bx + bw - jambW * 1.6, top: by, width: jambW * 1.6, height: bh }}
          pointerEvents="none"
        />

        {/* Driveway shadow */}
        <View
          style={{
            position: "absolute",
            left: bx + bw * 0.06, top: by + bh,
            width: bw * 0.88, height: shadowH,
            backgroundColor: "rgba(0,0,0,0.32)",
            borderRadius: shadowH / 2,
          }}
          pointerEvents="none"
        />

        {/* ── Overlay handles (hidden during capture) ── */}
        {showUI && (
          <>
            {/* Dashed selection outline */}
            <View
              style={{
                position: "absolute",
                left: bx, top: by, width: bw, height: bh,
                borderWidth: 2, borderColor: "rgba(255,215,0,0.85)",
                borderStyle: "dashed",
              }}
              pointerEvents="none"
            />

            {/* Corner handles — visible dots only; touch is handled by the parent PanResponder */}
            {([ ["TL", bx, by], ["TR", bx + bw, by], ["BL", bx, by + bh], ["BR", bx + bw, by + bh] ] as [string,number,number][]).map(([, cx, cy]) => (
              <View
                key={`${cx}-${cy}`}
                style={[
                  st.handle,
                  {
                    left: cx - HANDLE_VIS / 2,
                    top:  cy - HANDLE_VIS / 2,
                  },
                ]}
                pointerEvents="none"
              />
            ))}
          </>
        )}
      </View>

      {/* ── Hint ── */}
      {showUI && (
        <Text style={[st.hint, { color: colors.mutedForeground }]}>
          اسحب النقاط الصفراء لتحديد فتحة الكراج • اسحب الوسط لتحريك الإطار
        </Text>
      )}

      {/* ── Debug coords + status ── */}
      {showUI && (
        <Text style={[st.debugLabel, { color: colors.mutedForeground }]}>
          {statusMsg
            ? statusMsg
            : `x:${(box.xPct*100).toFixed(0)}% y:${(box.yPct*100).toFixed(0)}% w:${(box.wPct*100).toFixed(0)}% h:${(box.hPct*100).toFixed(0)}%`}
        </Text>
      )}

      {/* ── Buttons ── */}
      <View style={st.btnRow}>
        <TouchableOpacity
          style={[st.resetBtn, { borderColor: colors.border }]}
          onPress={handleReset}
          disabled={capturing}
          activeOpacity={0.8}
        >
          <Ionicons name="refresh" size={16} color={colors.copper} />
          <Text style={[st.resetBtnText, { color: colors.copper }]}>إعادة تعيين</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[st.captureBtn, { backgroundColor: colors.copper, opacity: capturing ? 0.7 : 1 }]}
          onPress={handleCapture}
          disabled={capturing}
          activeOpacity={0.85}
        >
          {capturing ? (
            <>
              <ActivityIndicator color="#fff" size="small" />
              <Text style={st.captureBtnText}>جارٍ التوليد...</Text>
            </>
          ) : (
            <>
              <Ionicons name="camera" size={20} color="#fff" style={{ marginLeft: 8 }} />
              <Text style={st.captureBtnText}>توليد المعاينة</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const st = StyleSheet.create({
  handle: {
    position: "absolute",
    width:  HANDLE_VIS,
    height: HANDLE_VIS,
    borderRadius: HANDLE_VIS / 2,
    backgroundColor: "#FFD700",
    borderWidth: 2.5,
    borderColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 8,
    zIndex: 40,
  },
  hint: {
    fontSize: 12,
    textAlign: "center",
    writingDirection: "rtl",
    marginTop: -4,
  },
  debugLabel: {
    fontSize: 10,
    textAlign: "center",
    fontFamily: "monospace",
    opacity: 0.7,
    marginTop: -4,
  },
  btnRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: 10,
  },
  resetBtn: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  resetBtnText: {
    fontSize: 14,
    fontWeight: "600",
    writingDirection: "rtl",
  },
  captureBtn: {
    flex: 1,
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
  captureBtnText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
    writingDirection: "rtl",
  },
});
