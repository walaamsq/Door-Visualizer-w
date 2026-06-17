/**
 * GarageCompositor
 *
 * Architecture (fixes all touch issues):
 * ┌─────────────────────────────────┐
 * │ Outer wrapper (same size)        │
 * │  ├─ compositorRef View           │ ← visual only, pointerEvents="none"
 * │  │   ├─ Background Image         │   gets captured with captureRef
 * │  │   └─ DoorContent overlay      │
 * │  └─ Interactive overlay          │ ← all touches handled here
 * │      ├─ dashed outline           │   NEVER captured
 * │      ├─ center move zone         │
 * │      └─ 4 corner handles         │
 * └─────────────────────────────────┘
 *
 * By separating visual from interactive, each PanResponder operates
 * in isolation with no competition. Works on iOS, Android, and Web.
 */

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

// ── Public types ──────────────────────────────────────────────────────────────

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

// ── Colour palette ────────────────────────────────────────────────────────────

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
const cs = (c: string): CS => PALETTE[c] ?? FALLBACK_CS;

// ── Door renderers ────────────────────────────────────────────────────────────

function GlassPane({ w, h, fc }: { w: number; h: number; fc: string }) {
  return (
    <View style={{ width: w, height: h, borderRadius: 1, borderWidth: 1, borderColor: fc, overflow: "hidden" }}>
      <LinearGradient colors={["#C2D8E8AA","#88AABCEE","#B0CCDACC"]} locations={[0,0.5,1]} style={StyleSheet.absoluteFill} />
      <View style={{ position:"absolute", top:3, left:4, width:w*0.3, height:h*0.28, backgroundColor:"rgba(255,255,255,0.42)", borderRadius:1, transform:[{skewY:"-8deg"}] }} />
    </View>
  );
}

function DoorContent({ doorKey, color, windowStyle, width: w, height: h }: { doorKey:string; color:string; windowStyle:string; width:number; height:number }) {
  const c = cs(color);
  const hasWin = windowStyle !== "صلب بدون نوافذ" && windowStyle !== "بدون نوافذ" && windowStyle !== "solid";

  if (doorKey === "panorama") {
    const cols = 3;
    const cw = (w - (cols-1)*4) / cols;
    return (
      <View style={{ width:w, height:h, flexDirection:"row", gap:4, overflow:"hidden" }}>
        {Array.from({length:cols}).map((_,i) => (
          <View key={i} style={{ width:cw, height:h, borderRadius:1, overflow:"hidden", borderWidth:1.5, borderColor:c.frame }}>
            <LinearGradient colors={["#C0D4E4CC","#7A9CB4EE","#ACC4D4CC"]} locations={[0,0.5,1]} style={StyleSheet.absoluteFill} />
            <LinearGradient colors={[c.lighter,c.base]} style={{ position:"absolute", bottom:0, left:0, right:0, height:14 }} />
            <View style={{ position:"absolute", top:10, left:8, width:cw*0.25, height:"35%", backgroundColor:"rgba(255,255,255,0.38)", borderRadius:2, transform:[{skewY:"-10deg"}] }} />
          </View>
        ))}
      </View>
    );
  }

  if (doorKey === "roll") {
    const slats = Math.max(8, Math.round(h/18));
    const sh = h / slats;
    return (
      <View style={{ width:w, height:h, overflow:"hidden" }}>
        {Array.from({length:slats}).map((_,i) => (
          <LinearGradient key={i} colors={[c.lighter,c.base,c.dark]} locations={[0,0.4,1]} style={{ width:w, height:sh, borderBottomWidth:1, borderBottomColor:c.darker }}>
            <View style={{ position:"absolute", top:0, left:0, right:0, height:1.5, backgroundColor:c.highlight, opacity:0.6 }} />
          </LinearGradient>
        ))}
      </View>
    );
  }

  if (doorKey === "sliding") {
    const hw = w/2 - 3;
    return (
      <View style={{ width:w, height:h, flexDirection:"row", gap:6, overflow:"hidden" }}>
        {[0,1].map((i) => (
          <LinearGradient key={i} colors={[c.lighter,c.base,c.dark]} locations={[0,0.4,1]} style={{ width:hw, height:h, borderWidth:1, borderColor:c.frame, borderRadius:1 }}>
            <View style={{ position:"absolute", left:"48%", top:8, bottom:8, width:1, backgroundColor:c.darker, opacity:0.4 }} />
            <View style={{ position:"absolute", top:0, left:0, right:0, height:2, backgroundColor:c.highlight, opacity:0.6 }} />
            {hasWin && (
              <View style={{ position:"absolute", top:"18%", left:10, right:10, height:"38%", borderRadius:2, overflow:"hidden", borderWidth:1, borderColor:c.frame }}>
                <LinearGradient colors={["#C0D4E4CC","#7A9CB4EE"]} style={StyleSheet.absoluteFill} />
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
    <View style={{ width:w, height:h, overflow:"hidden" }}>
      {Array.from({length:panels}).map((_,i) => (
        <LinearGradient key={i} colors={[c.lighter,c.base,c.dark]} locations={[0,0.35,1]} style={{ width:w, height:ph, borderBottomWidth:i<panels-1?1.5:0, borderBottomColor:c.darker }}>
          <View style={{ position:"absolute", top:0, left:0, right:0, height:2, backgroundColor:c.highlight, opacity:0.7 }} />
          <View style={{ position:"absolute", top:ph*0.42, left:10, right:10, height:1, backgroundColor:c.darker, opacity:0.35 }} />
          {i === 0 && hasWin && (
            <View style={{ position:"absolute", bottom:7, left:0, right:0, flexDirection:"row", paddingHorizontal:w*0.08, gap:4 }}>
              {[0,1,2,3].map((j) => <GlassPane key={j} w={(w*0.84)/4-4} h={ph*0.58} fc={c.frame} />)}
            </View>
          )}
        </LinearGradient>
      ))}
    </View>
  );
}

// ── Constants ─────────────────────────────────────────────────────────────────

const HIT     = 44;   // touch target size
const DOT     = 20;   // visible handle dot
const MIN_PCT = 0.08;
const clamp   = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

type Corner = "TL" | "TR" | "BL" | "BR";

// ── Web canvas composite fallback ─────────────────────────────────────────────

async function webCanvasCapture(
  propertyUri: string,
  box: Box,
  color: string,
  cW: number,
  cH: number
): Promise<string> {
  const c = cs(color);
  return new Promise<string>((resolve) => {
    if (typeof document === "undefined") { resolve(""); return; }
    const canvas = document.createElement("canvas");
    canvas.width  = cW;
    canvas.height = cH;
    const ctx = canvas.getContext("2d");
    if (!ctx) { resolve(""); return; }

    const bx = box.xPct * cW;
    const by = box.yPct * cH;
    const bw = box.wPct * cW;
    const bh = box.hPct * cH;

    const draw = () => {
      // Dark recess shadow
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(bx-4, by-4, bw+8, bh+8);

      // Dark interior
      ctx.fillStyle = "#0D0D0D";
      ctx.fillRect(bx+4, by+6, bw-8, bh-6);

      // 4 sectional panels
      const panCount = 4;
      const ph = bh / panCount;
      for (let i = 0; i < panCount; i++) {
        const py = by + i * ph;
        const grad = ctx.createLinearGradient(0, py, 0, py + ph);
        grad.addColorStop(0,    c.lighter);
        grad.addColorStop(0.35, c.base);
        grad.addColorStop(1,    c.dark);
        ctx.fillStyle = grad;
        ctx.fillRect(bx, py, bw, ph);
        if (i < panCount - 1) {
          ctx.fillStyle = c.darker;
          ctx.fillRect(bx, py + ph - 1, bw, 2);
        }
        ctx.fillStyle = c.highlight;
        ctx.globalAlpha = 0.7;
        ctx.fillRect(bx, py, bw, 2);
        ctx.globalAlpha = 1;
      }

      // Header gradient
      const hg = ctx.createLinearGradient(0, by, 0, by + bh * 0.09);
      hg.addColorStop(0, "rgba(0,0,0,0.55)");
      hg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = hg;
      ctx.fillRect(bx, by, bw, bh * 0.09);

      // Left jamb
      const jg = ctx.createLinearGradient(bx, 0, bx + bw*0.06, 0);
      jg.addColorStop(0, "rgba(0,0,0,0.32)");
      jg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = jg;
      ctx.fillRect(bx, by, bw*0.06, bh);

      resolve(canvas.toDataURL("image/jpeg", 0.92).split(",")[1] ?? "");
    };

    const img = document.createElement("img") as HTMLImageElement;
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const ia = img.naturalWidth / img.naturalHeight;
      const ca = cW / cH;
      let sx=0, sy=0, sw=img.naturalWidth, sh=img.naturalHeight;
      if (ia > ca) { sw = sh*ca; sx = (img.naturalWidth-sw)/2; }
      else          { sh = sw/ca; sy = (img.naturalHeight-sh)/2; }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cW, cH);
      draw();
    };
    img.onerror = () => {
      ctx.fillStyle = "#1a1a1a";
      ctx.fillRect(0, 0, cW, cH);
      draw();
    };
    img.src = propertyUri;
  });
}

// ── Main component ────────────────────────────────────────────────────────────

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
  const cH = Math.round(containerWidth * 0.72);     // containerHeight

  const [box,       setBox]       = useState<Box>(initialBox);
  const [confirmed, setConfirmed] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [status,    setStatus]    = useState<string | null>(null);

  // Always-current box ref for PanResponder closures
  const boxRef = useRef(box);
  boxRef.current = box;

  // PanResponder start-box snapshot for each gesture
  const startBox = useRef<Box>(initialBox);

  // ── Individual PanResponder per corner ──────────────────────────────────

  function makeCornerPan(corner: Corner) {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder:  () => true,
      onPanResponderGrant: () => {
        startBox.current = { ...boxRef.current };
        setConfirmed(false);
        flashStatus("اسحب لتغيير حجم الفتحة");
      },
      onPanResponderMove: (_, g) => {
        const s  = startBox.current;
        const dx = g.dx / containerWidth;
        const dy = g.dy / cH;
        let { xPct, yPct, wPct, hPct } = s;

        if (corner === "TL") {
          xPct = clamp(s.xPct + dx, 0, s.xPct + s.wPct - MIN_PCT);
          yPct = clamp(s.yPct + dy, 0, s.yPct + s.hPct - MIN_PCT);
          wPct = s.wPct - (xPct - s.xPct);
          hPct = s.hPct - (yPct - s.yPct);
        } else if (corner === "TR") {
          wPct = clamp(s.wPct + dx, MIN_PCT, 1 - s.xPct);
          yPct = clamp(s.yPct + dy, 0, s.yPct + s.hPct - MIN_PCT);
          hPct = s.hPct - (yPct - s.yPct);
        } else if (corner === "BL") {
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
        flashStatus("تم تحديث التحديد ✓");
      },
    });
  }

  // ── Move (center drag) ─────────────────────────────────────────────────

  const movePan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder:  () => true,
    onPanResponderGrant: () => {
      startBox.current = { ...boxRef.current };
      setConfirmed(false);
    },
    onPanResponderMove: (_, g) => {
      const s  = startBox.current;
      const dx = g.dx / containerWidth;
      const dy = g.dy / cH;
      setBox({
        ...s,
        xPct: clamp(s.xPct + dx, 0, 1 - s.wPct),
        yPct: clamp(s.yPct + dy, 0, 1 - s.hPct),
      });
    },
    onPanResponderRelease: () => {
      flashStatus("تم تحديث الموضع ✓");
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [containerWidth, cH]);

  // Corner pans (stable refs — values captured at creation are just defaults;
  // actual box is always read from boxRef)
  const tlPan = useRef(makeCornerPan("TL")).current;
  const trPan = useRef(makeCornerPan("TR")).current;
  const blPan = useRef(makeCornerPan("BL")).current;
  const brPan = useRef(makeCornerPan("BR")).current;

  // ── Helpers ────────────────────────────────────────────────────────────

  const flashStatus = (msg: string) => {
    setStatus(msg);
    setTimeout(() => setStatus(null), 1800);
  };

  const handleReset = useCallback(() => {
    setBox(initialBox);
    setConfirmed(false);
    flashStatus("تم إعادة ضبط التحديد");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBox]);

  const handleConfirm = useCallback(() => {
    setConfirmed(true);
    flashStatus("تم اعتماد التحديد ✓");
  }, []);

  // ── Capture ────────────────────────────────────────────────────────────

  const handleCapture = useCallback(async () => {
    setCapturing(true);
    await new Promise<void>((r) => setTimeout(r, 150));

    try {
      let base64 = "";

      if (Platform.OS !== "web" && compositorRef.current) {
        // Native: captureRef is reliable
        const uri = await captureRef(compositorRef, { format: "jpg", quality: 0.92 });
        base64 = await FileSystem.readAsStringAsync(uri, { encoding: "base64" as never });
      } else {
        // Web: try captureRef (data-uri), fall back to Canvas composite
        try {
          if (compositorRef.current) {
            const uri = await captureRef(compositorRef, { format: "jpg", quality: 0.92, result: "data-uri" });
            base64 = uri.startsWith("data:") ? (uri.split(",")[1] ?? "") : uri;
          }
        } catch { /* fall through to canvas */ }

        if (!base64 || base64.length < 100) {
          base64 = await webCanvasCapture(propertyUri, boxRef.current, color, containerWidth, cH);
        }
      }

      if (base64 && base64.length > 100) {
        onCapture(base64);
        setStatus("تم توليد المعاينة بنجاح ✓");
        setTimeout(() => setStatus(null), 2500);
      } else {
        // Absolute last resort: blank canvas door-only
        const fallback = await webCanvasCapture("", boxRef.current, color, containerWidth, cH);
        if (fallback) onCapture(fallback);
        setStatus("تم توليد المعاينة (وضع احتياطي)");
        setTimeout(() => setStatus(null), 2500);
      }
    } catch (err) {
      console.error("Capture error:", err);
      // Still try canvas fallback
      try {
        const fb = await webCanvasCapture(propertyUri, boxRef.current, color, containerWidth, cH);
        if (fb) { onCapture(fb); setStatus("تم توليد المعاينة (وضع احتياطي)"); }
        else setStatus("فشل التوليد — حاول مجددًا");
      } catch { setStatus("فشل التوليد — حاول مجددًا"); }
      setTimeout(() => setStatus(null), 3000);
    } finally {
      setCapturing(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onCapture, propertyUri, color, containerWidth, cH]);

  // ── Pixel coords ───────────────────────────────────────────────────────

  const bx = box.xPct * containerWidth;
  const by = box.yPct * cH;
  const bw = box.wPct * containerWidth;
  const bh = box.hPct * cH;

  const jambW   = Math.max(5, bw * 0.038);
  const headerH = Math.max(8, bh * 0.055);
  const shadowH = Math.max(6, bh * 0.035);

  return (
    <View style={{ gap: 8 }}>

      {/* ────────────────── Canvas area ────────────────── */}
      <View style={{ width: containerWidth, height: cH }}>

        {/* ① Compositor: pure visuals, captured cleanly */}
        <View
          ref={compositorRef}
          style={{ position: "absolute", width: containerWidth, height: cH, borderRadius: 14, overflow: "hidden", backgroundColor: "#0A0A0A" }}
          pointerEvents="none"
        >
          <Image source={{ uri: propertyUri }} style={StyleSheet.absoluteFill} contentFit="cover" />

          {/* Recessed shadow */}
          <View style={{ position:"absolute", left:bx-4, top:by-4, width:bw+8, height:bh+8, backgroundColor:"rgba(0,0,0,0.22)", borderRadius:2 }} />

          {/* Dark interior */}
          <View style={{ position:"absolute", left:bx+jambW, top:by+headerH, width:bw-jambW*2, height:bh-headerH, backgroundColor:"#0D0D0D" }} />

          {/* Door panel */}
          <View style={{ position:"absolute", left:bx, top:by, width:bw, height:bh, overflow:"hidden" }}>
            <DoorContent doorKey={doorKey} color={color} windowStyle={windowStyle} width={bw} height={bh} />
          </View>

          {/* Header shadow */}
          <LinearGradient colors={["rgba(0,0,0,0.50)","rgba(0,0,0,0)"]} style={{ position:"absolute", left:bx, top:by, width:bw, height:headerH*1.5 }} pointerEvents="none" />
          {/* Left jamb */}
          <LinearGradient colors={["rgba(0,0,0,0.32)","transparent"]} start={{x:0,y:0}} end={{x:1,y:0}} style={{ position:"absolute", left:bx, top:by, width:jambW*1.6, height:bh }} pointerEvents="none" />
          {/* Right jamb */}
          <LinearGradient colors={["transparent","rgba(0,0,0,0.28)"]} start={{x:0,y:0}} end={{x:1,y:0}} style={{ position:"absolute", left:bx+bw-jambW*1.6, top:by, width:jambW*1.6, height:bh }} pointerEvents="none" />
          {/* Driveway shadow */}
          <View style={{ position:"absolute", left:bx+bw*0.06, top:by+bh, width:bw*0.88, height:shadowH, backgroundColor:"rgba(0,0,0,0.32)", borderRadius:shadowH/2 }} pointerEvents="none" />
        </View>

        {/* ② Interactive overlay: handles & selection UI — NOT captured */}
        <View style={{ position:"absolute", width:containerWidth, height:cH }} pointerEvents="box-none">

          {/* Dashed selection outline */}
          <View
            style={{ position:"absolute", left:bx, top:by, width:bw, height:bh, borderWidth:2, borderColor: confirmed ? "rgba(0,255,80,0.9)" : "rgba(255,215,0,0.9)", borderStyle:"dashed" }}
            pointerEvents="none"
          />

          {/* Green debug border (always on during edit) */}
          <View
            style={{ position:"absolute", left:bx, top:by, width:bw, height:bh, borderWidth:2.5, borderColor:"#00FF88" }}
            pointerEvents="none"
          />

          {/* Center move zone (avoid corners by HIT margin) */}
          <View
            style={{ position:"absolute", left:bx+HIT, top:by+HIT, width:Math.max(0,bw-HIT*2), height:Math.max(0,bh-HIT*2) }}
            {...movePan.panHandlers}
          />

          {/* Corner handles: large invisible hit area + small visible dot */}
          {([ ["TL",bx,by,tlPan], ["TR",bx+bw,by,trPan], ["BL",bx,by+bh,blPan], ["BR",bx+bw,by+bh,brPan] ] as [string,number,number,typeof tlPan][]).map(([key,cx,cy,pan]) => (
            <View
              key={key}
              style={{ position:"absolute", left:cx-HIT/2, top:cy-HIT/2, width:HIT, height:HIT, alignItems:"center", justifyContent:"center" }}
              {...pan.panHandlers}
            >
              <View style={st.handle} />
            </View>
          ))}
        </View>
      </View>

      {/* ────────────────── Status / hint ────────────────── */}
      <Text style={[st.hint, { color: colors.mutedForeground }]}>
        {status ?? "اسحب الزوايا الصفراء لتحديد فتحة الكراج بدقة"}
      </Text>

      {/* Coord debug strip */}
      <Text style={[st.coords, { color: colors.mutedForeground }]}>
        {`x:${(box.xPct*100).toFixed(0)}%  y:${(box.yPct*100).toFixed(0)}%  w:${(box.wPct*100).toFixed(0)}%  h:${(box.hPct*100).toFixed(0)}%`}
      </Text>

      {/* ────────────────── Action row ────────────────── */}
      <View style={st.btnRow}>
        {/* Reset */}
        <TouchableOpacity style={[st.ghostBtn, { borderColor: colors.border }]} onPress={handleReset} activeOpacity={0.8} disabled={capturing}>
          <Ionicons name="refresh" size={15} color={colors.copper} />
          <Text style={[st.ghostTxt, { color: colors.copper }]}>إعادة ضبط التحديد</Text>
        </TouchableOpacity>

        {/* Confirm */}
        <TouchableOpacity
          style={[st.confirmBtn, { backgroundColor: confirmed ? "#22c55e" : colors.border }]}
          onPress={handleConfirm} activeOpacity={0.8} disabled={capturing}
        >
          <Ionicons name="checkmark-circle" size={15} color={confirmed ? "#fff" : colors.foreground} />
          <Text style={[st.confirmTxt, { color: confirmed ? "#fff" : colors.foreground }]}>
            {confirmed ? "تم الاعتماد" : "اعتماد التحديد"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Generate button */}
      <TouchableOpacity
        style={[st.generateBtn, { backgroundColor: colors.copper, opacity: capturing ? 0.75 : 1 }]}
        onPress={handleCapture}
        disabled={capturing}
        activeOpacity={0.85}
      >
        {capturing ? (
          <>
            <ActivityIndicator color="#fff" size="small" />
            <Text style={st.generateTxt}>جارٍ توليد المعاينة...</Text>
          </>
        ) : (
          <>
            <Ionicons name="camera" size={20} color="#fff" style={{ marginLeft: 8 }} />
            <Text style={st.generateTxt}>توليد المعاينة</Text>
          </>
        )}
      </TouchableOpacity>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const st = StyleSheet.create({
  handle: {
    width: DOT, height: DOT,
    borderRadius: DOT / 2,
    backgroundColor: "#FFD700",
    borderWidth: 2.5,
    borderColor: "#fff",
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 8,
  },
  hint: {
    fontSize: 12,
    textAlign: "center",
    writingDirection: "rtl",
  },
  coords: {
    fontSize: 10,
    textAlign: "center",
    fontFamily: "monospace",
    opacity: 0.65,
    marginTop: -4,
  },
  btnRow: {
    flexDirection: "row-reverse",
    gap: 8,
  },
  ghostBtn: {
    flex: 1,
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  ghostTxt: {
    fontSize: 13,
    fontWeight: "600",
    writingDirection: "rtl",
  },
  confirmBtn: {
    flex: 1,
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingVertical: 13,
    borderRadius: 12,
  },
  confirmTxt: {
    fontSize: 13,
    fontWeight: "600",
    writingDirection: "rtl",
  },
  generateBtn: {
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
  generateTxt: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
    writingDirection: "rtl",
  },
});
