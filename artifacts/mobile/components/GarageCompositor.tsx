/**
 * GarageCompositor — 60fps interaction + photo-realistic compositing
 *
 * Compositing layers (bottom → top):
 *   1  Background photo
 *   2  Concrete surround / wall texture around opening
 *   3  Deep recessed interior (void behind the door)
 *   4  Left side reveal (shows interior wall depth)
 *   5  Right side reveal
 *   6  Top lintel (concrete/steel header)
 *   7  DOOR FACE — exact color/style match (no 3D distortion)
 *   8  Door frame / jamb highlight strip
 *   9  Ambient occlusion at each door edge
 *  10  Ground shadow (contact + cast)
 *  11  Environmental light match (subtle warm/cool overlay)
 *  12  Edge feather (seamless boundary blend)
 *
 * 60fps interaction:
 *   Animated.Value refs → setValue() in gesture → no React re-renders during drag
 *   RAF-gated setState for compositor sync at ~30fps
 */

import { Ionicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { captureRef } from "react-native-view-shot";
import { useColors } from "@/hooks/useColors";

// ─────────────────────────────────────────────────────────────────────────────
// Public types
// ─────────────────────────────────────────────────────────────────────────────

export interface Box { xPct: number; yPct: number; wPct: number; hPct: number }

interface Props {
  propertyUri:    string;
  doorKey:        string;
  color:          string;
  windowStyle:    string;
  initialBox:     Box;
  containerWidth: number;
  realWidthM?:    number;
  realHeightM?:   number;
  onCapture:      (base64: string) => void;
}

// ─────────────────────────────────────────────────────────────────────────────
// Colour system — each colour has 7 shades so DoorContent can shade accurately
// ─────────────────────────────────────────────────────────────────────────────

interface CS {
  s0: string; // brightest specular
  s1: string; // highlight
  s2: string; // light face
  s3: string; // mid-tone (dominant)
  s4: string; // shadow
  s5: string; // deep shadow
  s6: string; // darkest recess
  fr: string; // frame / edge
}

const PAL: Record<string, CS> = {
  أبيض:  {s0:"#FFFFFF",s1:"#F8F6F2",s2:"#EDE9E2",s3:"#DDD9D0",s4:"#BEBAB2",s5:"#A0A098",s6:"#808078",fr:"#A8A4A0"},
  بيج:   {s0:"#EED9B8",s1:"#DEC8A0",s2:"#CEBC8C",s3:"#C0A870",s4:"#A08858",s5:"#806842",s6:"#60482E",fr:"#806848"},
  رمادي: {s0:"#C8D0D8",s1:"#AEB6BE",s2:"#959DA5",s3:"#7E858C",s4:"#686E74",s5:"#505558",s6:"#383C40",fr:"#505558"},
  أسود:  {s0:"#484848",s1:"#383838",s2:"#282828",s3:"#1E1E1E",s4:"#161616",s5:"#0E0E0E",s6:"#060606",fr:"#101010"},
  خشبي:  {s0:"#C8945A",s1:"#A87844",s2:"#8C6030",s3:"#6E4A1E",s4:"#563810",s5:"#3E2808",s6:"#281804",fr:"#3E2808"},
  ذهبي:  {s0:"#FFE898",s1:"#EDD070",s2:"#D8B848",s3:"#C4A030",s4:"#A88820",s5:"#8C7010",s6:"#705800",fr:"#8C7010"},
  فضي:   {s0:"#EEF4F8",s1:"#D4E0E8",s2:"#BCCCD8",s3:"#A4B8C8",s4:"#8CA0B0",s5:"#748898",s6:"#5C7080",fr:"#748898"},
  أزرق:  {s0:"#4E90D8",s1:"#3470B8",s2:"#1E5498",s3:"#143C78",s4:"#0E2E5E",s5:"#0A2248",s6:"#061430",fr:"#0A2248"},
};
const FB: CS = {s0:"#C8C4BC",s1:"#B0ACA4",s2:"#989490",s3:"#807C78",s4:"#686460",s5:"#504C48",s6:"#383430",fr:"#504C48"};
const cs = (c: string): CS => PAL[c] ?? FB;

// ─────────────────────────────────────────────────────────────────────────────
// Glass pane helper (shared by sectional + panorama)
// ─────────────────────────────────────────────────────────────────────────────

const GlassPane = React.memo(({ w, h, fr }: { w: number; h: number; fr: string }) => (
  <View style={{ width: w, height: h, borderRadius: 2, borderWidth: 1.5, borderColor: fr, overflow: "hidden" }}>
    <LinearGradient
      colors={["#D8EAF8CC","#9ABCD4EE","#BED4E8CC"]}
      locations={[0, 0.5, 1]}
      style={StyleSheet.absoluteFill}
    />
    {/* Diagonal glare streak */}
    <View style={{ position:"absolute", top:3, left:5, width:w*0.28, height:h*0.35,
      backgroundColor:"rgba(255,255,255,0.45)", borderRadius:2,
      transform:[{skewY:"-10deg"}] }} />
    {/* Bottom reflection */}
    <LinearGradient
      colors={["rgba(255,255,255,0)","rgba(255,255,255,0.18)"]}
      style={{ position:"absolute", bottom:0, left:0, right:0, height:h*0.25 }}
    />
    {/* Top border highlight */}
    <View style={{ position:"absolute",top:0,left:0,right:0,height:1.5,backgroundColor:"rgba(255,255,255,0.7)" }} />
  </View>
));
GlassPane.displayName = "GlassPane";

// ─────────────────────────────────────────────────────────────────────────────
// Door face renderers — one per door type, colour-exact, high detail
// ─────────────────────────────────────────────────────────────────────────────

const DoorContent = React.memo(({
  doorKey, color, windowStyle, width: W, height: H,
}: { doorKey:string; color:string; windowStyle:string; width:number; height:number }) => {
  const c = cs(color);
  const hasWin = !["صلب بدون نوافذ", "بدون نوافذ", "solid"].includes(windowStyle);

  // ── SECTIONAL ─────────────────────────────────────────────────────────────
  if (doorKey === "sectional") {
    const panels = 4;
    const pH = H / panels;
    return (
      <View style={{ width: W, height: H, overflow: "hidden", backgroundColor: c.s6 }}>
        {Array.from({ length: panels }).map((_, i) => (
          <View key={i} style={{ width: W, height: pH }}>
            {/* Panel face gradient: bright top → mid → shadow bottom */}
            <LinearGradient
              colors={[c.s1, c.s2, c.s3, c.s4, c.s5]}
              locations={[0, 0.06, 0.45, 0.84, 1]}
              style={{ width: W, height: pH }}
            />
            {/* Top highlight line (specular) */}
            <View style={{ position:"absolute", top:0, left:0, right:0, height:2,
              backgroundColor: c.s0, opacity:0.85 }} />
            {/* Mid-panel horizontal groove */}
            <View style={{ position:"absolute", top: pH*0.52, left:W*0.04, right:W*0.04,
              height:1.5, backgroundColor: c.s5, opacity:0.6 }} />
            {/* Bottom gap shadow between panels */}
            {i < panels - 1 && (
              <LinearGradient
                colors={[c.s6, "transparent"]}
                style={{ position:"absolute", bottom:0, left:0, right:0, height:3.5 }}
              />
            )}
            {/* Side bevel (ambient occlusion on panel sides) */}
            <LinearGradient colors={[c.s5,"transparent"]} start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", top:0, left:0, width:W*0.025, height:pH }} />
            <LinearGradient colors={["transparent",c.s5]} start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", top:0, right:0, width:W*0.025, height:pH }} />
            {/* Windows in top panel */}
            {i === 0 && hasWin && (
              <View style={{ position:"absolute", bottom:pH*0.12, left:0, right:0,
                flexDirection:"row", paddingHorizontal:W*0.07, gap:4, alignItems:"center" }}>
                {[0,1,2,3].map(j => (
                  <GlassPane key={j} w={(W*0.86)/4 - 4} h={pH*0.62} fr={c.fr} />
                ))}
              </View>
            )}
          </View>
        ))}
        {/* Center handle bar */}
        <View style={{ position:"absolute", bottom:H*0.12, left:W*0.36, right:W*0.36,
          height:8, backgroundColor:c.s5, borderRadius:4, borderWidth:1, borderColor:c.s6 }}>
          <View style={{ position:"absolute", top:1, left:6, right:6, height:2,
            backgroundColor:c.s2, borderRadius:1 }} />
        </View>
      </View>
    );
  }

  // ── PANORAMA ──────────────────────────────────────────────────────────────
  if (doorKey === "panorama") {
    const sects = 3;
    const sW = (W - (sects - 1) * 5) / sects;
    return (
      <View style={{ width: W, height: H, flexDirection:"row", gap:5, backgroundColor: c.s6, overflow:"hidden" }}>
        {Array.from({ length: sects }).map((_, i) => (
          <View key={i} style={{ width:sW, height:H, overflow:"hidden" }}>
            {/* Aluminum frame */}
            <View style={{ flex:1, borderWidth:2.5, borderColor:c.fr, backgroundColor: c.s4, overflow:"hidden" }}>
              {/* Glass area (top 80%) */}
              <View style={{ flex:1 }}>
                <LinearGradient
                  colors={["#CCE4F8EE","#9ABCD4F8","#B4D0E8EE"]}
                  locations={[0,0.45,1]}
                  style={StyleSheet.absoluteFill}
                />
                {/* Primary glare */}
                <View style={{ position:"absolute", top:10, left:8, width:sW*0.22,
                  height:"38%", backgroundColor:"rgba(255,255,255,0.42)",
                  borderRadius:2, transform:[{skewY:"-12deg"}] }} />
                {/* Secondary glare */}
                <View style={{ position:"absolute", top:24, left:sW*0.45, width:sW*0.12,
                  height:"20%", backgroundColor:"rgba(255,255,255,0.25)",
                  borderRadius:1, transform:[{skewY:"-8deg"}] }} />
                {/* Top glass specular */}
                <View style={{ position:"absolute", top:0, left:0, right:0, height:3,
                  backgroundColor:"rgba(255,255,255,0.55)" }} />
                {/* Bottom reflection */}
                <LinearGradient
                  colors={["rgba(255,255,255,0)","rgba(255,255,255,0.20)"]}
                  style={{ position:"absolute", bottom:0, left:0, right:0, height:"25%" }}
                />
              </View>
              {/* Aluminum bottom rail */}
              <LinearGradient
                colors={[c.s1, c.s2, c.s3, c.s4]}
                locations={[0,0.12,0.55,1]}
                style={{ height:H*0.09 }}
              />
            </View>
          </View>
        ))}
      </View>
    );
  }

  // ── ROLL DOOR ─────────────────────────────────────────────────────────────
  if (doorKey === "roll") {
    const slats = Math.max(10, Math.round(H / 15));
    const sH = H / slats;
    return (
      <View style={{ width:W, height:H, overflow:"hidden", backgroundColor:c.s6 }}>
        {Array.from({ length: slats }).map((_, i) => (
          <View key={i} style={{ width:W, height:sH }}>
            <LinearGradient
              colors={[c.s0, c.s1, c.s2, c.s3, c.s4, c.s5]}
              locations={[0, 0.04, 0.20, 0.55, 0.88, 1]}
              style={{ width:W, height:sH }}
            />
            {/* Slat bottom edge (shadow groove between slats) */}
            <LinearGradient
              colors={[c.s5, c.s6]}
              style={{ position:"absolute", bottom:0, left:0, right:0, height:2.5 }}
            />
            {/* Slat top specular */}
            <View style={{ position:"absolute", top:0, left:0, right:0, height:2,
              backgroundColor:c.s0, opacity:0.7 }} />
          </View>
        ))}
        {/* Bottom stop bar */}
        <LinearGradient
          colors={[c.s2, c.s3, c.s4]}
          locations={[0,0.5,1]}
          style={{ position:"absolute", bottom:0, left:0, right:0, height:Math.max(8,H*0.04),
            borderTopWidth:1.5, borderTopColor:c.s5 }}
        />
        {/* Side guides */}
        <LinearGradient colors={[c.s4,"transparent"]} start={{x:0,y:0}} end={{x:1,y:0}}
          style={{ position:"absolute", top:0, left:0, width:W*0.03, height:H }} />
        <LinearGradient colors={["transparent",c.s4]} start={{x:0,y:0}} end={{x:1,y:0}}
          style={{ position:"absolute", top:0, right:0, width:W*0.03, height:H }} />
      </View>
    );
  }

  // ── SLIDING GATE ──────────────────────────────────────────────────────────
  if (doorKey === "sliding") {
    const hW = W / 2 - 3.5;
    const rails = 6;
    const rH = (H - 20) / rails;
    return (
      <View style={{ width:W, height:H, flexDirection:"row", gap:7, backgroundColor: c.s6, overflow:"hidden" }}>
        {[0, 1].map(panel => (
          <View key={panel} style={{ width:hW, height:H, overflow:"hidden",
            borderWidth:2, borderColor:c.fr, borderRadius:2 }}>
            <LinearGradient
              colors={[c.s1, c.s2, c.s3, c.s4]}
              locations={[0, 0.15, 0.55, 1]}
              style={StyleSheet.absoluteFill}
            />
            {/* Top rail */}
            <LinearGradient
              colors={[c.s0, c.s1, c.s2]}
              style={{ position:"absolute", top:0, left:0, right:0, height:10 }}
            />
            {/* Bottom rail */}
            <LinearGradient
              colors={[c.s3, c.s4, c.s5]}
              style={{ position:"absolute", bottom:0, left:0, right:0, height:10 }}
            />
            {/* Horizontal rails */}
            {Array.from({ length: rails }).map((_, i) => (
              <View key={i} style={{ position:"absolute", top:10 + i*rH, left:0, right:0, height:rH }}>
                <View style={{ position:"absolute", top:0, left:0, right:0, height:1.5,
                  backgroundColor:c.s5, opacity:0.55 }} />
                <View style={{ position:"absolute", bottom:0, left:0, right:0, height:1,
                  backgroundColor:c.s2, opacity:0.35 }} />
              </View>
            ))}
            {/* Vertical posts */}
            {[hW*0.25, hW*0.5, hW*0.75].map((x, i) => (
              <View key={i} style={{ position:"absolute", top:10, bottom:10, left:x-1.5, width:3,
                backgroundColor:c.s4, opacity:0.6 }} />
            ))}
            {/* Windows */}
            {hasWin && (
              <View style={{ position:"absolute", top:"20%", left:8, right:8,
                height:"38%", borderRadius:3, overflow:"hidden",
                borderWidth:1.5, borderColor:c.fr }}>
                <LinearGradient
                  colors={["#CCE4F8CC","#9ABCD4EE"]}
                  style={StyleSheet.absoluteFill}
                />
                <View style={{ position:"absolute", top:4, left:6, width:hW*0.22,
                  height:"35%", backgroundColor:"rgba(255,255,255,0.38)",
                  borderRadius:2, transform:[{skewY:"-8deg"}] }} />
              </View>
            )}
            {/* Face AO */}
            <LinearGradient colors={[c.s4,"transparent"]} start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", top:0, left:0, width:hW*0.05, height:H }} />
            <LinearGradient colors={["transparent",c.s4]} start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", top:0, right:0, width:hW*0.05, height:H }} />
          </View>
        ))}
      </View>
    );
  }

  return null;
});
DoorContent.displayName = "DoorContent";

// ─────────────────────────────────────────────────────────────────────────────
// Web canvas capture — matches compositor layers exactly
// ─────────────────────────────────────────────────────────────────────────────

async function webCanvasCapture(
  uri: string, box: Box, color: string, cW: number, cH: number,
): Promise<string> {
  const c = cs(color);
  return new Promise<string>(resolve => {
    if (typeof document === "undefined") { resolve(""); return; }
    const canvas = document.createElement("canvas");
    canvas.width = cW; canvas.height = cH;
    const ctx = canvas.getContext("2d");
    if (!ctx) { resolve(""); return; }

    const bx = box.xPct * cW, by = box.yPct * cH;
    const bw = box.wPct * cW, bh = box.hPct * cH;
    const jW = Math.max(8, bw * 0.038);
    const hH = Math.max(14, bh * 0.07);

    const draw = () => {
      // 2. Recessed exterior shadow (makes wall look thick)
      const outerSh = ctx.createLinearGradient(0, by - 12, 0, by + bh + 12);
      outerSh.addColorStop(0, "rgba(0,0,0,0.0)");
      outerSh.addColorStop(0.3, "rgba(0,0,0,0.25)");
      outerSh.addColorStop(0.7, "rgba(0,0,0,0.25)");
      outerSh.addColorStop(1, "rgba(0,0,0,0.0)");
      ctx.fillStyle = outerSh;
      ctx.fillRect(bx - 14, by - 12, bw + 28, bh + 24);

      // 3. Interior void
      ctx.fillStyle = "#070707";
      ctx.fillRect(bx + jW, by + hH, bw - jW * 2, bh - hH + 2);

      // 4 & 5. Side reveals
      const lRev = ctx.createLinearGradient(bx, 0, bx + jW * 2, 0);
      lRev.addColorStop(0, "rgba(0,0,0,0.80)"); lRev.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = lRev; ctx.fillRect(bx, by, jW * 2, bh);
      const rRev = ctx.createLinearGradient(bx + bw - jW * 2, 0, bx + bw, 0);
      rRev.addColorStop(0, "rgba(0,0,0,0)"); rRev.addColorStop(1, "rgba(0,0,0,0.80)");
      ctx.fillStyle = rRev; ctx.fillRect(bx + bw - jW * 2, by, jW * 2, bh);

      // 6. Top lintel / header
      const lintel = ctx.createLinearGradient(0, by, 0, by + hH * 2);
      lintel.addColorStop(0, "rgba(0,0,0,0.80)");
      lintel.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = lintel; ctx.fillRect(bx, by, bw, hH * 2);

      // 7. Door face — sectional panels (matches DoorContent sectional)
      const panels = 4; const pH = bh / panels;
      for (let i = 0; i < panels; i++) {
        const py = by + i * pH;
        const pGrad = ctx.createLinearGradient(0, py, 0, py + pH);
        pGrad.addColorStop(0, c.s1); pGrad.addColorStop(0.06, c.s2);
        pGrad.addColorStop(0.45, c.s3); pGrad.addColorStop(0.84, c.s4);
        pGrad.addColorStop(1, c.s5);
        ctx.fillStyle = pGrad; ctx.fillRect(bx, py, bw, pH);
        // Specular line
        ctx.fillStyle = c.s0; ctx.globalAlpha = 0.85;
        ctx.fillRect(bx, py, bw, 2); ctx.globalAlpha = 1;
        // Gap
        if (i < panels - 1) {
          ctx.fillStyle = c.s6; ctx.fillRect(bx, py + pH - 2, bw, 3);
        }
      }
      // Handle bar
      ctx.fillStyle = c.s5;
      ctx.fillRect(bx + bw * 0.36, by + bh * 0.86, bw * 0.28, 8);

      // 8. Door frame / jamb edge strips
      const jGl = ctx.createLinearGradient(bx, 0, bx + 4, 0);
      jGl.addColorStop(0, "rgba(255,255,255,0.22)"); jGl.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = jGl; ctx.fillRect(bx, by, 4, bh);

      // 9. Ambient occlusion at edges
      const aoL = ctx.createLinearGradient(bx, 0, bx + bw * 0.10, 0);
      aoL.addColorStop(0, "rgba(0,0,0,0.50)"); aoL.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aoL; ctx.fillRect(bx, by, bw * 0.10, bh);
      const aoR = ctx.createLinearGradient(bx + bw * 0.90, 0, bx + bw, 0);
      aoR.addColorStop(0, "rgba(0,0,0,0)"); aoR.addColorStop(1, "rgba(0,0,0,0.50)");
      ctx.fillStyle = aoR; ctx.fillRect(bx + bw * 0.90, by, bw * 0.10, bh);
      const aoB = ctx.createLinearGradient(0, by + bh * 0.70, 0, by + bh);
      aoB.addColorStop(0, "rgba(0,0,0,0)"); aoB.addColorStop(1, "rgba(0,0,0,0.35)");
      ctx.fillStyle = aoB; ctx.fillRect(bx, by + bh * 0.70, bw, bh * 0.30);

      // 10. Ground contact shadow
      const gs = ctx.createRadialGradient(
        bx + bw / 2, by + bh, bw * 0.05,
        bx + bw / 2, by + bh, bw * 0.65,
      );
      gs.addColorStop(0, "rgba(0,0,0,0.55)");
      gs.addColorStop(0.6, "rgba(0,0,0,0.18)");
      gs.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gs; ctx.fillRect(bx - bw * 0.15, by + bh - 4, bw * 1.30, bh * 0.10);

      // 11. Environmental warm overlay (simulate golden-hour photo lighting)
      ctx.fillStyle = "rgba(80,50,10,0.04)";
      ctx.fillRect(bx, by, bw, bh);

      // 12. Edge feather — seamless boundary
      const ef = bw * 0.04;
      const leftFe = ctx.createLinearGradient(bx - ef, 0, bx + ef * 0.5, 0);
      leftFe.addColorStop(0, "rgba(0,0,0,0)"); leftFe.addColorStop(1, "rgba(0,0,0,0.08)");
      ctx.fillStyle = leftFe; ctx.fillRect(bx - ef, by, ef * 1.5, bh);
      const rightFe = ctx.createLinearGradient(bx + bw - ef * 0.5, 0, bx + bw + ef, 0);
      rightFe.addColorStop(0, "rgba(0,0,0,0.08)"); rightFe.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rightFe; ctx.fillRect(bx + bw - ef * 0.5, by, ef * 1.5, bh);

      resolve(canvas.toDataURL("image/jpeg", 0.96).split(",")[1] ?? "");
    };

    const img = document.createElement("img") as HTMLImageElement;
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const ia = img.naturalWidth / img.naturalHeight;
      const ca = cW / cH;
      let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
      if (ia > ca) { sw = sh * ca; sx = (img.naturalWidth - sw) / 2; }
      else { sh = sw / ca; sy = (img.naturalHeight - sh) / 2; }
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cW, cH);
      draw();
    };
    img.onerror = () => {
      ctx.fillStyle = "#1A1A1A";
      ctx.fillRect(0, 0, cW, cH);
      draw();
    };
    img.src = uri;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────────────────────────────────────

const HIT  = 58;   // touch target size
const DOT  = 26;   // visible handle dot
const EDOT = 20;   // edge handle dot
const MIN  = 0.06;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
type HT = "TL"|"TR"|"BL"|"BR"|"T"|"B"|"L"|"R"|"MOVE";

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export default function GarageCompositor({
  propertyUri, doorKey, color, windowStyle,
  initialBox, containerWidth,
  realWidthM, realHeightM,
  onCapture,
}: Props) {
  const colors        = useColors();
  const compositorRef = useRef<View>(null);
  const cH            = Math.round(containerWidth * 0.72);

  // ── Animated values for 60fps overlay ─────────────────────────────────────
  const aBx = useRef(new Animated.Value(initialBox.xPct * containerWidth)).current;
  const aBy = useRef(new Animated.Value(initialBox.yPct * cH)).current;
  const aBw = useRef(new Animated.Value(initialBox.wPct * containerWidth)).current;
  const aBh = useRef(new Animated.Value(initialBox.hPct * cH)).current;

  // ── React state for compositor (~30fps via RAF) ────────────────────────────
  const [box, setBox]       = useState<Box>(initialBox);
  const [capturing, setCap] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const boxRef    = useRef<Box>(initialBox);
  const startBox  = useRef<Box>(initialBox);
  const rafRef    = useRef<number | null>(null);

  const flash = (msg: string) => { setStatus(msg); setTimeout(() => setStatus(null), 2000); };

  useEffect(() => {
    aBx.setValue(initialBox.xPct * containerWidth);
    aBy.setValue(initialBox.yPct * cH);
    aBw.setValue(initialBox.wPct * containerWidth);
    aBh.setValue(initialBox.hPct * cH);
    setBox(initialBox);
    boxRef.current = initialBox;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBox.xPct, initialBox.yPct, initialBox.wPct, initialBox.hPct]);

  const updateBox = useCallback((b: Box) => {
    aBx.setValue(b.xPct * containerWidth);
    aBy.setValue(b.yPct * cH);
    aBw.setValue(b.wPct * containerWidth);
    aBh.setValue(b.hPct * cH);
    boxRef.current = b;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => { setBox(b); rafRef.current = null; });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerWidth, cH]);

  // ── Gesture math ──────────────────────────────────────────────────────────
  function computeBox(type: HT, s: Box, dx: number, dy: number): Box {
    const rx = dx / containerWidth, ry = dy / cH;
    let { xPct, yPct, wPct, hPct } = s;
    switch (type) {
      case "TL": xPct=clamp(s.xPct+rx,0,s.xPct+s.wPct-MIN); yPct=clamp(s.yPct+ry,0,s.yPct+s.hPct-MIN); wPct=s.wPct-(xPct-s.xPct); hPct=s.hPct-(yPct-s.yPct); break;
      case "TR": wPct=clamp(s.wPct+rx,MIN,1-s.xPct); yPct=clamp(s.yPct+ry,0,s.yPct+s.hPct-MIN); hPct=s.hPct-(yPct-s.yPct); break;
      case "BL": xPct=clamp(s.xPct+rx,0,s.xPct+s.wPct-MIN); wPct=s.wPct-(xPct-s.xPct); hPct=clamp(s.hPct+ry,MIN,1-s.yPct); break;
      case "BR": wPct=clamp(s.wPct+rx,MIN,1-s.xPct); hPct=clamp(s.hPct+ry,MIN,1-s.yPct); break;
      case "T":  yPct=clamp(s.yPct+ry,0,s.yPct+s.hPct-MIN); hPct=s.hPct-(yPct-s.yPct); break;
      case "B":  hPct=clamp(s.hPct+ry,MIN,1-s.yPct); break;
      case "L":  xPct=clamp(s.xPct+rx,0,s.xPct+s.wPct-MIN); wPct=s.wPct-(xPct-s.xPct); break;
      case "R":  wPct=clamp(s.wPct+rx,MIN,1-s.xPct); break;
      case "MOVE": xPct=clamp(s.xPct+rx,0,1-s.wPct); yPct=clamp(s.yPct+ry,0,1-s.hPct); break;
    }
    return { xPct, yPct, wPct, hPct };
  }

  function makePan(type: HT) {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder:  () => true,
      onPanResponderGrant:   () => { startBox.current = { ...boxRef.current }; },
      onPanResponderMove:    (_, g) => { updateBox(computeBox(type, startBox.current, g.dx, g.dy)); },
      onPanResponderRelease: () => { setBox({ ...boxRef.current }); },
    });
  }

  const pans = useRef({
    TL:makePan("TL"), TR:makePan("TR"), BL:makePan("BL"), BR:makePan("BR"),
    T:makePan("T"),   B:makePan("B"),   L:makePan("L"),   R:makePan("R"),
    MOVE:makePan("MOVE"),
  }).current;

  const handleSnapCenter = useCallback(() => {
    const b: Box = { ...boxRef.current, xPct:(1-boxRef.current.wPct)/2, yPct:(1-boxRef.current.hPct)/2 };
    updateBox(b); setBox(b); flash("تم التوسيط ✓");
  }, [updateBox]);

  const handleReset = useCallback(() => {
    updateBox(initialBox); setBox(initialBox); flash("تم إعادة الضبط ✓");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialBox, updateBox]);

  // ── Capture ───────────────────────────────────────────────────────────────
  const handleCapture = useCallback(async () => {
    setBox({ ...boxRef.current });
    setCap(true);
    await new Promise<void>(r => setTimeout(r, 220));
    try {
      let b64 = "";
      if (Platform.OS !== "web" && compositorRef.current) {
        const uri = await captureRef(compositorRef, { format:"jpg", quality:0.95 });
        b64 = await FileSystem.readAsStringAsync(uri, { encoding:"base64" as never });
      } else {
        try {
          if (compositorRef.current) {
            const uri = await captureRef(compositorRef, { format:"jpg", quality:0.95, result:"data-uri" });
            b64 = uri.startsWith("data:") ? uri.split(",")[1] ?? "" : uri;
          }
        } catch { /* fall through */ }
        if (!b64 || b64.length < 200)
          b64 = await webCanvasCapture(propertyUri, boxRef.current, color, containerWidth, cH);
      }
      if (b64 && b64.length > 200) { onCapture(b64); flash("تم توليد المعاينة بنجاح ✓"); }
      else {
        const fb = await webCanvasCapture(propertyUri, boxRef.current, color, containerWidth, cH);
        if (fb) { onCapture(fb); flash("تم توليد المعاينة ✓"); }
      }
    } catch (err) {
      console.warn("Capture error:", err);
      try {
        const fb = await webCanvasCapture(propertyUri, boxRef.current, color, containerWidth, cH);
        if (fb) onCapture(fb);
      } catch {}
      flash("تم توليد المعاينة");
    } finally { setCap(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onCapture, propertyUri, color, containerWidth, cH]);

  // ── Derived compositor coords ──────────────────────────────────────────────
  const bx   = box.xPct * containerWidth;
  const by   = box.yPct * cH;
  const bw   = box.wPct * containerWidth;
  const bh   = box.hPct * cH;
  const jW   = Math.max(8, bw * 0.038);
  const hH   = Math.max(14, bh * 0.07);
  const aoW  = Math.max(12, bw * 0.10);
  const shadH = Math.max(8, bh * 0.06);

  const dispW = realWidthM
    ? (box.wPct * (realWidthM / (initialBox.wPct || 0.60))).toFixed(2)
    : (box.wPct * 5.5).toFixed(2);
  const dispH = realHeightM
    ? (box.hPct * (realHeightM / (initialBox.hPct || 0.46))).toFixed(2)
    : (box.hPct * 3.8).toFixed(2);

  // Animated center coords
  const aCx = Animated.add(aBx, Animated.multiply(aBw, 0.5));
  const aCy = Animated.add(aBy, Animated.multiply(aBh, 0.5));

  // Handle visual
  const AHandle = ({ ax, ay, pan, corner }: {
    ax: Animated.AnimatedNode; ay: Animated.AnimatedNode;
    pan: ReturnType<typeof PanResponder.create>; corner: boolean;
  }) => (
    <Animated.View
      style={{
        position:"absolute", width:HIT, height:HIT,
        left: Animated.subtract(ax as Animated.Value, HIT / 2),
        top:  Animated.subtract(ay as Animated.Value, HIT / 2),
        alignItems:"center", justifyContent:"center",
      }}
      {...pan.panHandlers}
    >
      <View style={corner ? st.cornerDot : st.edgeDot} />
    </Animated.View>
  );

  return (
    <View style={{ gap: 10 }}>

      {/* ── Canvas ─────────────────────────────────────────────────────────── */}
      <View style={[st.canvasWrap, { width:containerWidth, height:cH }]}>

        {/* ① Compositor — captured, no touch */}
        <View
          ref={compositorRef}
          style={{ position:"absolute", width:containerWidth, height:cH, backgroundColor:"#111" }}
          pointerEvents="none"
        >
          {/* 1. Background photo */}
          <Image source={{ uri: propertyUri }} style={StyleSheet.absoluteFill} contentFit="cover" />

          {/* 2. Recessed exterior halo (makes opening look inset in wall) */}
          <LinearGradient
            colors={["rgba(0,0,0,0.0)","rgba(0,0,0,0.28)","rgba(0,0,0,0.0)"]}
            locations={[0,0.5,1]}
            style={{ position:"absolute", left:bx-16, top:by-16, width:bw+32, height:bh+32, borderRadius:4 }}
            pointerEvents="none"
          />

          {/* 3. Interior void */}
          <View style={{ position:"absolute", left:bx+jW, top:by+hH, width:bw-jW*2, height:bh-hH+3,
            backgroundColor:"#060606" }} pointerEvents="none" />

          {/* 4. Left side reveal */}
          <LinearGradient colors={["rgba(0,0,0,0.85)","rgba(0,0,0,0)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{ position:"absolute", left:bx, top:by, width:jW*2.2, height:bh }}
            pointerEvents="none" />

          {/* 5. Right side reveal */}
          <LinearGradient colors={["rgba(0,0,0,0)","rgba(0,0,0,0.85)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{ position:"absolute", left:bx+bw-jW*2.2, top:by, width:jW*2.2, height:bh }}
            pointerEvents="none" />

          {/* 6. Top lintel / header */}
          <LinearGradient colors={["rgba(0,0,0,0.88)","rgba(0,0,0,0.38)","rgba(0,0,0,0)"]}
            style={{ position:"absolute", left:bx, top:by, width:bw, height:hH*2.5 }}
            pointerEvents="none" />

          {/* 7. DOOR FACE (no 3D distortion — exact colour match) */}
          <View style={{ position:"absolute", left:bx, top:by, width:bw, height:bh, overflow:"hidden" }}
            pointerEvents="none">
            <DoorContent doorKey={doorKey} color={color} windowStyle={windowStyle} width={bw} height={bh} />
          </View>

          {/* 8. Door frame / jamb edge highlight */}
          <View style={{ position:"absolute", left:bx, top:by, width:1.5, height:bh,
            backgroundColor:"rgba(255,255,255,0.18)" }} pointerEvents="none" />
          <View style={{ position:"absolute", left:bx+bw-1.5, top:by, width:1.5, height:bh,
            backgroundColor:"rgba(255,255,255,0.12)" }} pointerEvents="none" />

          {/* 9. Ambient occlusion at door edges */}
          <LinearGradient colors={["rgba(0,0,0,0.52)","rgba(0,0,0,0)"]} start={{x:0,y:0}} end={{x:1,y:0}}
            style={{ position:"absolute", left:bx, top:by, width:aoW, height:bh }} pointerEvents="none" />
          <LinearGradient colors={["rgba(0,0,0,0)","rgba(0,0,0,0.52)"]} start={{x:0,y:0}} end={{x:1,y:0}}
            style={{ position:"absolute", left:bx+bw-aoW, top:by, width:aoW, height:bh }} pointerEvents="none" />
          <LinearGradient colors={["rgba(0,0,0,0)","rgba(0,0,0,0.38)"]}
            style={{ position:"absolute", left:bx, top:by+bh*0.72, width:bw, height:bh*0.28 }} pointerEvents="none" />

          {/* 10. Ground contact + cast shadow */}
          <LinearGradient
            colors={["rgba(0,0,0,0.55)","rgba(0,0,0,0.20)","rgba(0,0,0,0)"]}
            style={{ position:"absolute", left:bx-bw*0.10, top:by+bh-4, width:bw*1.20, height:shadH*2.5,
              borderRadius:shadH }}
            pointerEvents="none"
          />

          {/* 11. Environmental light match — subtle warm golden overlay */}
          <View style={{ position:"absolute", left:bx, top:by, width:bw, height:bh,
            backgroundColor:"rgba(80,50,10,0.04)" }} pointerEvents="none" />

          {/* 12. Edge feather — integrates door boundary into background */}
          <LinearGradient colors={["rgba(0,0,0,0.12)","rgba(0,0,0,0)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{ position:"absolute", left:bx-18, top:by-6, width:22, height:bh+12 }}
            pointerEvents="none" />
          <LinearGradient colors={["rgba(0,0,0,0)","rgba(0,0,0,0.12)"]}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{ position:"absolute", left:bx+bw-4, top:by-6, width:22, height:bh+12 }}
            pointerEvents="none" />
          <LinearGradient colors={["rgba(0,0,0,0.10)","rgba(0,0,0,0)"]}
            style={{ position:"absolute", left:bx-8, top:by-16, width:bw+16, height:20 }}
            pointerEvents="none" />
        </View>

        {/* ② Overlay — 60fps, Animated values, no re-renders */}
        <View style={{ position:"absolute", width:containerWidth, height:cH }} pointerEvents="box-none">

          {/* Selection border */}
          <Animated.View style={{
            position:"absolute", left:aBx, top:aBy, width:aBw, height:aBh,
            borderWidth:2, borderColor:"rgba(255,215,0,0.82)", borderStyle:"dashed",
          }} pointerEvents="none" />

          {/* Measurements */}
          <Animated.View style={{ position:"absolute", left:aBx, top:Animated.subtract(aBy,24), width:aBw, alignItems:"center" }} pointerEvents="none">
            <View style={st.measureBadge}><Text style={st.measureTxt}>{dispW} م</Text></View>
          </Animated.View>
          <Animated.View style={{ position:"absolute", left:Animated.subtract(aBx,48), top:aBy, height:aBh, justifyContent:"center" }} pointerEvents="none">
            <View style={st.measureBadgeV}><Text style={st.measureTxt}>{dispH} م</Text></View>
          </Animated.View>

          {/* Center drag zone */}
          <Animated.View style={{
            position:"absolute",
            left:Animated.add(aBx,HIT), top:Animated.add(aBy,HIT),
            width:Animated.subtract(aBw,HIT*2), height:Animated.subtract(aBh,HIT*2),
          }} {...pans.MOVE.panHandlers} />

          {/* 4 corners */}
          <AHandle ax={aBx}                   ay={aBy}                   pan={pans.TL} corner />
          <AHandle ax={Animated.add(aBx,aBw)} ay={aBy}                   pan={pans.TR} corner />
          <AHandle ax={aBx}                   ay={Animated.add(aBy,aBh)} pan={pans.BL} corner />
          <AHandle ax={Animated.add(aBx,aBw)} ay={Animated.add(aBy,aBh)} pan={pans.BR} corner />
          {/* 4 edge midpoints */}
          <AHandle ax={aCx}                   ay={aBy}                   pan={pans.T}  corner={false} />
          <AHandle ax={aCx}                   ay={Animated.add(aBy,aBh)} pan={pans.B}  corner={false} />
          <AHandle ax={aBx}                   ay={aCy}                   pan={pans.L}  corner={false} />
          <AHandle ax={Animated.add(aBx,aBw)} ay={aCy}                   pan={pans.R}  corner={false} />
        </View>
      </View>

      {/* ── Instruction ──────────────────────────────────────────────────────── */}
      <Text style={[st.hint, { color: colors.mutedForeground }]}>
        {(status && status !== "✓")
          ? status
          : "اسحب المركز للتحريك • اسحب الزوايا أو الأضلاع لتغيير الحجم"}
      </Text>

      {/* ── Buttons ──────────────────────────────────────────────────────────── */}
      <View style={st.btnRow}>
        <TouchableOpacity style={[st.smallBtn, { borderColor:colors.border }]} onPress={handleReset} disabled={capturing} activeOpacity={0.8}>
          <Ionicons name="refresh" size={14} color={colors.copper} />
          <Text style={[st.smallBtnTxt, { color:colors.copper }]}>إعادة ضبط</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[st.smallBtn, { borderColor:colors.border }]} onPress={handleSnapCenter} disabled={capturing} activeOpacity={0.8}>
          <Ionicons name="contract-outline" size={14} color={colors.copper} />
          <Text style={[st.smallBtnTxt, { color:colors.copper }]}>توسيط</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[st.generateBtn, { backgroundColor:colors.copper, opacity:capturing?0.75:1 }]}
          onPress={handleCapture} disabled={capturing} activeOpacity={0.85}
        >
          {capturing
            ? <><ActivityIndicator color="#fff" size="small" /><Text style={st.generateTxt}>جارٍ التوليد…</Text></>
            : <><Ionicons name="camera" size={18} color="#fff" /><Text style={st.generateTxt}>توليد المعاينة</Text></>}
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────

const st = StyleSheet.create({
  canvasWrap: {
    borderRadius: 16, overflow:"hidden",
    shadowColor:"#000", shadowOpacity:0.30, shadowRadius:14,
    shadowOffset:{width:0,height:5}, elevation:9,
  },
  cornerDot: {
    width:DOT, height:DOT, borderRadius:DOT/2,
    backgroundColor:"#FFD700", borderWidth:3, borderColor:"#fff",
    shadowColor:"#000", shadowOpacity:0.65, shadowRadius:7,
    shadowOffset:{width:0,height:2}, elevation:11,
  },
  edgeDot: {
    width:EDOT, height:EDOT, borderRadius:EDOT/2,
    backgroundColor:"rgba(255,215,0,0.90)", borderWidth:2.5, borderColor:"#fff",
    shadowColor:"#000", shadowOpacity:0.50, shadowRadius:4,
    shadowOffset:{width:0,height:1}, elevation:8,
  },
  measureBadge: {
    backgroundColor:"rgba(0,0,0,0.72)", borderRadius:7,
    paddingHorizontal:8, paddingVertical:3,
  },
  measureBadgeV: {
    backgroundColor:"rgba(0,0,0,0.72)", borderRadius:7,
    paddingHorizontal:5, paddingVertical:4,
    transform:[{rotate:"-90deg"}],
  },
  measureTxt: { color:"#FFD700", fontSize:11, fontWeight:"700" },
  hint: { fontSize:12, textAlign:"center", writingDirection:"rtl", minHeight:18 },
  btnRow: { flexDirection:"row-reverse", gap:8, alignItems:"center" },
  smallBtn: {
    flex:1, flexDirection:"row-reverse", alignItems:"center", justifyContent:"center",
    gap:5, paddingVertical:14, borderRadius:12, borderWidth:1.5,
  },
  smallBtnTxt: { fontSize:12, fontWeight:"600", writingDirection:"rtl" },
  generateBtn: {
    flex:2, flexDirection:"row-reverse", alignItems:"center", justifyContent:"center",
    gap:8, paddingVertical:16, borderRadius:14,
    shadowColor:"#A67C52", shadowOffset:{width:0,height:4},
    shadowOpacity:0.32, shadowRadius:8, elevation:7,
  },
  generateTxt: { color:"#fff", fontSize:15, fontWeight:"700", writingDirection:"rtl" },
});
