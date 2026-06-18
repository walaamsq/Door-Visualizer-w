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
// Photo-pixel samplers — read actual photograph pixels for scene-adaptive
// compositing. All functions return safe fallbacks on tainted-canvas error.
// ─────────────────────────────────────────────────────────────────────────────

type RGB = { r: number; g: number; b: number; valid: boolean };

function sampleRegion(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): RGB {
  const fb: RGB = { r: 150, g: 140, b: 125, valid: false };
  if (w < 1 || h < 1) return fb;
  try {
    const data = ctx.getImageData(Math.max(0, x), Math.max(0, y), w, h).data;
    let r = 0, g = 0, b = 0, count = 0;
    for (let i = 0; i < data.length; i += 16) { r += data[i]; g += data[i+1]; b += data[i+2]; count++; }
    if (!count) return fb;
    return { r: r/count, g: g/count, b: b/count, valid: true };
  } catch { return fb; }
}

// Sky: top 15% of the frame
function sampleSky(ctx: CanvasRenderingContext2D, cW: number, cH: number): RGB {
  return sampleRegion(ctx, 0, 0, cW, Math.max(1, Math.round(cH * 0.15)));
}
// Ground/driveway: bottom 10% of the frame
function sampleGround(ctx: CanvasRenderingContext2D, cW: number, cH: number): RGB {
  return sampleRegion(ctx, 0, Math.round(cH * 0.90), cW, Math.max(1, Math.round(cH * 0.10)));
}
// Wall immediately adjacent to opening edge
function sampleWallEdge(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, bw: number, bh: number,
  cW: number, _cH: number,
  side: "left" | "right" | "top",
): RGB {
  const strip = 8; // px to sample from
  if (side === "left")  return sampleRegion(ctx, Math.max(0, bx - strip * 2), by, strip, bh);
  if (side === "right") return sampleRegion(ctx, Math.min(cW - strip, bx + bw + strip), by, strip, bh);
  return sampleRegion(ctx, bx, Math.max(0, by - strip * 2), bw, strip);
}

// Scene wall stats around opening
function sampleScene(
  ctx: CanvasRenderingContext2D,
  bx: number, by: number, bw: number, bh: number,
  cW: number, cH: number,
): { brightness: number; warmth: number; rAvg: number; gAvg: number; bAvg: number } {
  const fallback = { brightness: 0.55, warmth: 0.05, rAvg: 150, gAvg: 140, bAvg: 125 };
  try {
    const strips: { x: number; y: number; w: number; h: number }[] = [
      { x: Math.max(0, bx), y: Math.max(0, by - Math.round(bh * 0.25)),
        w: Math.round(bw), h: Math.min(Math.round(bh * 0.22), by) },
      { x: Math.max(0, bx - Math.round(bw * 0.18)), y: Math.round(by),
        w: Math.min(Math.round(bw * 0.15), bx), h: Math.round(bh) },
      { x: Math.round(bx + bw), y: Math.round(by),
        w: Math.min(Math.round(bw * 0.15), cW - Math.round(bx + bw)), h: Math.round(bh) },
    ].filter(s => s.w > 4 && s.h > 4);
    let r = 0, g = 0, b = 0, count = 0;
    for (const s of strips) {
      const data = ctx.getImageData(s.x, s.y, s.w, s.h).data;
      for (let i = 0; i < data.length; i += 16) { r += data[i]; g += data[i+1]; b += data[i+2]; count++; }
    }
    if (count === 0) return fallback;
    r /= count; g /= count; b /= count;
    const brightness = Math.min(1, (r * 0.299 + g * 0.587 + b * 0.114) / 255);
    const warmth = (r - b) / 255;
    return { brightness, warmth, rAvg: r, gAvg: g, bAvg: b };
  } catch { return fallback; }
}

// Adds camera-sensor noise to the door area so it matches photo grain
function addGrain(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, intensity: number): void {
  try {
    const id = ctx.getImageData(x, y, w, h);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * intensity * 255;
      d[i]   = Math.max(0, Math.min(255, d[i]   + n));
      d[i+1] = Math.max(0, Math.min(255, d[i+1] + n));
      d[i+2] = Math.max(0, Math.min(255, d[i+2] + n));
    }
    ctx.putImageData(id, x, y);
  } catch { /* tainted canvas — skip */ }
}

// Reduces color saturation of door area (0 = no change, 1 = full gray)
// Removes the "pure clean color" look of CGI renders
function desaturateDoor(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, factor: number): void {
  try {
    const id = ctx.getImageData(x, y, w, h);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = d[i] * 0.299 + d[i+1] * 0.587 + d[i+2] * 0.114;
      d[i]   = Math.round(d[i]   * (1 - factor) + lum * factor);
      d[i+1] = Math.round(d[i+1] * (1 - factor) + lum * factor);
      d[i+2] = Math.round(d[i+2] * (1 - factor) + lum * factor);
    }
    ctx.putImageData(id, x, y);
  } catch { /* tainted canvas — skip */ }
}

// ─────────────────────────────────────────────────────────────────────────────
// Web canvas capture — photorealistic compositing with scene-adaptive lighting
//
// Drawing order (bottom → top):
//   1  Background photo (original)
//   2  Recessed void behind door
//   3  DOOR FACE — clipped exactly to opening
//   4  Scene-adaptive tint overlay (matches door brightness to surrounding wall)
//   5  Lintel shadow — SHARP header shadow from wall above (strong, realistic)
//   6  Side jamb shadows — recessed wall reveals (strong, crisp)
//   7  Bottom threshold shadow
//   8  Door frame border strips (aluminum/steel jamb, top, threshold)
//   9  Frame inner bevel highlights
//  10  Ground cast shadow (below door, on floor/driveway)
//  11  Outer wall vignette (darkens area immediately outside opening)
//  12  Edge feather (micro-blur at boundary)
// ─────────────────────────────────────────────────────────────────────────────

export async function webCanvasCapture(
  uri: string, box: Box, doorKey: string, color: string, windowStyle: string,
  cW: number, cH: number,
): Promise<string> {
  const c = cs(color);
  const hasWin = !["صلب بدون نوافذ", "بدون نوافذ", "solid"].includes(windowStyle);

  return new Promise<string>(resolve => {
    if (typeof document === "undefined") { resolve(""); return; }
    const canvas = document.createElement("canvas");
    canvas.width = cW; canvas.height = cH;
    const ctx = canvas.getContext("2d");
    if (!ctx) { resolve(""); return; }

    const bx = Math.round(box.xPct * cW);
    const by = Math.round(box.yPct * cH);
    const bw = Math.round(box.wPct * cW);
    const bh = Math.round(box.hPct * cH);

    // Frame / shadow geometry
    const fW  = Math.max(10, Math.round(bw * 0.042)); // frame strip width
    const lH  = Math.max(16, Math.round(bh * 0.075)); // lintel shadow height
    const gsH = Math.max(18, Math.round(bh * 0.12));  // ground shadow height

    const draw = () => {
      // ── 0. Sample the actual photo FIRST (before any drawing) ─────────────
      // All light/color matching is derived from these real pixel values.
      const sky    = sampleSky(ctx, cW, cH);
      const ground = sampleGround(ctx, cW, cH);
      const scene  = sampleScene(ctx, bx, by, bw, bh, cW, cH);
      const wallL  = sampleWallEdge(ctx, bx, by, bw, bh, cW, cH, "left");
      const wallR  = sampleWallEdge(ctx, bx, by, bw, bh, cW, cH, "right");
      const wallT  = sampleWallEdge(ctx, bx, by, bw, bh, cW, cH, "top");

      // Glass colours derived from actual sky — panorama/windows reflect real sky
      const glassTop = `rgba(${Math.round(sky.r*0.86)},${Math.round(sky.g*0.88)},${Math.round(sky.b*0.94)},0.88)`;
      const glassMid = `rgba(${Math.round(sky.r*0.68)},${Math.round(sky.g*0.70)},${Math.round(sky.b*0.78)},0.93)`;
      const glassBot = `rgba(${Math.round(ground.r*0.72)},${Math.round(ground.g*0.68)},${Math.round(ground.b*0.62)},0.60)`;
      // Glare brightness adapts to sky (bright sky → bright glare)
      const glareAlpha = Math.min(0.65, 0.25 + scene.brightness * 0.45);

      // ── 1. Photo already on canvas ────────────────────────────────────────

      // ── 2. Recessed void (dark background behind door) ───────────────────
      ctx.fillStyle = "#050505";
      ctx.fillRect(bx, by, bw, bh);

      // ── 3. DOOR FACE — clipped exactly to opening ─────────────────────────
      ctx.save();
      ctx.beginPath();
      ctx.rect(bx, by, bw, bh);
      ctx.clip();

      if (doorKey === "sectional" || !doorKey) {
        const panels = 4;
        const pH = bh / panels;
        for (let i = 0; i < panels; i++) {
          const py = by + i * pH;
          const pg = ctx.createLinearGradient(0, py, 0, py + pH);
          pg.addColorStop(0, c.s1); pg.addColorStop(0.06, c.s2);
          pg.addColorStop(0.45, c.s3); pg.addColorStop(0.84, c.s4);
          pg.addColorStop(1, c.s5);
          ctx.fillStyle = pg; ctx.fillRect(bx, py, bw, pH);
          // Specular top (reduced — real paint is more matte)
          ctx.fillStyle = c.s0; ctx.globalAlpha = 0.55;
          ctx.fillRect(bx, py, bw, 2); ctx.globalAlpha = 1;
          // Mid-panel groove
          ctx.fillStyle = c.s6; ctx.globalAlpha = 0.50;
          ctx.fillRect(bx + bw * 0.04, py + pH * 0.52, bw * 0.92, 1.5);
          ctx.globalAlpha = 1;
          // Inter-panel gap shadow
          if (i < panels - 1) {
            const gapG = ctx.createLinearGradient(0, py + pH - 3, 0, py + pH + 3);
            gapG.addColorStop(0, c.s6); gapG.addColorStop(1, "transparent");
            ctx.fillStyle = gapG; ctx.fillRect(bx, py + pH - 3, bw, 6);
          }
          // Side bevel AO per panel (light)
          const aoSL = ctx.createLinearGradient(bx, 0, bx + bw * 0.03, 0);
          aoSL.addColorStop(0, "rgba(0,0,0,0.18)"); aoSL.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = aoSL; ctx.fillRect(bx, py, bw * 0.03, pH);
          const aoSR = ctx.createLinearGradient(bx + bw * 0.97, 0, bx + bw, 0);
          aoSR.addColorStop(0, "rgba(0,0,0,0)"); aoSR.addColorStop(1, "rgba(0,0,0,0.18)");
          ctx.fillStyle = aoSR; ctx.fillRect(bx + bw * 0.97, py, bw * 0.03, pH);
        }
        // Windows — sky-adaptive glass color
        if (hasWin) {
          const pH0 = bh / panels;
          const winY = by + pH0 * 0.14;
          const winH = pH0 * 0.60;
          const n = 4; const pad = bw * 0.07; const gap = 4;
          const winW = (bw - pad * 2 - gap * (n - 1)) / n;
          for (let j = 0; j < n; j++) {
            const wx = bx + pad + j * (winW + gap);
            const gG = ctx.createLinearGradient(0, winY, 0, winY + winH);
            gG.addColorStop(0, glassTop); gG.addColorStop(0.55, glassMid); gG.addColorStop(1, glassBot);
            ctx.fillStyle = gG; ctx.fillRect(wx, winY, winW, winH);
            ctx.strokeStyle = c.fr; ctx.lineWidth = 1.5;
            ctx.strokeRect(wx + 0.75, winY + 0.75, winW - 1.5, winH - 1.5);
            ctx.fillStyle = `rgba(255,255,255,${glareAlpha.toFixed(2)})`;
            ctx.fillRect(wx + 3, winY + 2, winW * 0.28, winH * 0.35);
          }
        }
        // Handle
        ctx.fillStyle = c.s5;
        ctx.fillRect(bx + bw * 0.37, by + bh * 0.86, bw * 0.26, 7);
        ctx.fillStyle = c.s2; ctx.globalAlpha = 0.5;
        ctx.fillRect(bx + bw * 0.37 + 4, by + bh * 0.86 + 1, bw * 0.26 - 8, 2);
        ctx.globalAlpha = 1;

      } else if (doorKey === "panorama") {
        // Panorama: full-glass sections — glass reflects ACTUAL sky color
        const sects = 3; const gap = 5;
        const sW = (bw - gap * (sects - 1)) / sects;
        for (let i = 0; i < sects; i++) {
          const sx = bx + i * (sW + gap);
          // Aluminum frame
          ctx.fillStyle = c.fr; ctx.fillRect(sx, by, sW, bh);
          // Glass (sky-sampled)
          const glH = bh * 0.91;
          const glG = ctx.createLinearGradient(0, by, 0, by + glH);
          glG.addColorStop(0, glassTop); glG.addColorStop(0.45, glassMid); glG.addColorStop(1, glassBot);
          ctx.fillStyle = glG; ctx.fillRect(sx + 2.5, by + 2.5, sW - 5, glH - 2.5);
          // Primary glare (diagonal — matches sun direction roughly)
          ctx.fillStyle = `rgba(255,255,255,${glareAlpha.toFixed(2)})`;
          ctx.fillRect(sx + 8, by + 10, sW * 0.22, glH * 0.38);
          // Secondary glare
          ctx.fillStyle = `rgba(255,255,255,${(glareAlpha * 0.5).toFixed(2)})`;
          ctx.fillRect(sx + sW * 0.52, by + 22, sW * 0.12, glH * 0.20);
          // Top specular line
          ctx.fillStyle = `rgba(255,255,255,${(glareAlpha * 0.9).toFixed(2)})`;
          ctx.fillRect(sx + 2.5, by + 2.5, sW - 5, 3);
          // Ground reflection in lower glass (tinted warm/ground color)
          const grG = ctx.createLinearGradient(0, by + glH * 0.62, 0, by + glH);
          grG.addColorStop(0, "rgba(0,0,0,0)"); grG.addColorStop(1, glassBot);
          ctx.fillStyle = grG; ctx.fillRect(sx + 2.5, by + glH * 0.62, sW - 5, glH * 0.38);
          // Bottom aluminum rail
          const rG = ctx.createLinearGradient(0, by + glH, 0, by + bh);
          rG.addColorStop(0, c.s1); rG.addColorStop(0.55, c.s3); rG.addColorStop(1, c.s4);
          ctx.fillStyle = rG; ctx.fillRect(sx, by + glH, sW, bh - glH);
        }

      } else if (doorKey === "roll") {
        const slats = Math.max(12, Math.round(bh / 12));
        const sH = bh / slats;
        for (let i = 0; i < slats; i++) {
          const sy = by + i * sH;
          const sG = ctx.createLinearGradient(0, sy, 0, sy + sH);
          sG.addColorStop(0, c.s0); sG.addColorStop(0.04, c.s1);
          sG.addColorStop(0.22, c.s2); sG.addColorStop(0.56, c.s3);
          sG.addColorStop(0.88, c.s4); sG.addColorStop(1, c.s5);
          ctx.fillStyle = sG; ctx.fillRect(bx, sy, bw, sH);
          ctx.fillStyle = c.s6; ctx.fillRect(bx, sy + sH - 2, bw, 2);
          ctx.fillStyle = c.s0; ctx.globalAlpha = 0.50; // reduced specular
          ctx.fillRect(bx, sy, bw, 1.5); ctx.globalAlpha = 1;
        }
        const barH = Math.max(8, bh * 0.04);
        const bG = ctx.createLinearGradient(0, by + bh - barH, 0, by + bh);
        bG.addColorStop(0, c.s2); bG.addColorStop(0.5, c.s3); bG.addColorStop(1, c.s4);
        ctx.fillStyle = bG; ctx.fillRect(bx, by + bh - barH, bw, barH);

      } else if (doorKey === "sliding") {
        const hW = bw / 2 - 3.5;
        for (let p = 0; p < 2; p++) {
          const px = bx + p * (hW + 7);
          const pG = ctx.createLinearGradient(0, by, 0, by + bh);
          pG.addColorStop(0, c.s1); pG.addColorStop(0.15, c.s2);
          pG.addColorStop(0.55, c.s3); pG.addColorStop(1, c.s4);
          ctx.fillStyle = pG; ctx.fillRect(px, by, hW, bh);
          ctx.strokeStyle = c.fr; ctx.lineWidth = 2;
          ctx.strokeRect(px + 1, by + 1, hW - 2, bh - 2);
          const rails = 6; const rH = (bh - 20) / rails;
          for (let r = 0; r < rails; r++) {
            ctx.fillStyle = c.s5; ctx.globalAlpha = 0.45;
            ctx.fillRect(px, by + 10 + r * rH, hW, 1.5); ctx.globalAlpha = 1;
          }
          for (const xf of [0.25, 0.5, 0.75]) {
            ctx.fillStyle = c.s4; ctx.globalAlpha = 0.50;
            ctx.fillRect(px + hW * xf - 1.5, by + 10, 3, bh - 20); ctx.globalAlpha = 1;
          }
          if (hasWin) {
            const wY = by + bh * 0.20; const wH = bh * 0.38;
            const gG = ctx.createLinearGradient(0, wY, 0, wY + wH);
            gG.addColorStop(0, glassTop); gG.addColorStop(1, glassMid);
            ctx.fillStyle = gG; ctx.fillRect(px + 8, wY, hW - 16, wH);
            ctx.strokeStyle = c.fr; ctx.lineWidth = 1.5;
            ctx.strokeRect(px + 8, wY, hW - 16, wH);
            ctx.fillStyle = `rgba(255,255,255,${(glareAlpha * 0.75).toFixed(2)})`;
            ctx.fillRect(px + 14, wY + 4, hW * 0.24, wH * 0.35);
          }
        }
      }

      ctx.restore(); // end door clip

      // ── 4. Pixel-level post-processing — runs on drawn door pixels ────────
      // Desaturate 15%: removes the "pure clean render color" CGI look
      desaturateDoor(ctx, bx, by, bw, bh, 0.15);
      // Scene-match brightness: bring door luminance close to surrounding wall
      const brightnessCorr = Math.max(-0.32, Math.min(0.10, scene.brightness - 0.58));
      if (brightnessCorr < -0.04) {
        // Darker scene: apply getImageData brightness reduction for pixel accuracy
        try {
          const id = ctx.getImageData(bx, by, bw, bh);
          const d = id.data; const factor = 1 + brightnessCorr * 1.4;
          for (let i = 0; i < d.length; i += 4) {
            d[i]   = Math.max(0, Math.round(d[i]   * factor));
            d[i+1] = Math.max(0, Math.round(d[i+1] * factor));
            d[i+2] = Math.max(0, Math.round(d[i+2] * factor));
          }
          ctx.putImageData(id, bx, by);
        } catch { /* tainted canvas */ }
      }
      // Color temperature tint via overlay (lighter touch than before)
      if (Math.abs(scene.warmth) > 0.06) {
        const alpha = Math.min(Math.abs(scene.warmth) * 0.40, 0.10);
        if (scene.warmth > 0) {
          ctx.fillStyle = `rgba(${Math.round(scene.rAvg * 0.8)},${Math.round(scene.gAvg * 0.3)},0,${alpha.toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(0,${Math.round(scene.gAvg * 0.2)},${Math.round(scene.bAvg * 0.8)},${alpha.toFixed(3)})`;
        }
        ctx.fillRect(bx, by, bw, bh);
      }
      // Add photo-realistic grain (matches camera sensor noise)
      addGrain(ctx, bx, by, bw, bh, 0.038);

      // ── 5. Wall-color edge blending — dissolves hard clip into wall ────────
      // The very edge pixels of the door blend with the adjacent wall color.
      // This removes the visible seam / hard rectangle cut.
      const blendW = Math.max(5, Math.round(bw * 0.022));
      const blendH = Math.max(4, Math.round(bh * 0.018));
      if (wallL.valid) {
        const lB = ctx.createLinearGradient(bx, 0, bx + blendW, 0);
        lB.addColorStop(0, `rgba(${Math.round(wallL.r)},${Math.round(wallL.g)},${Math.round(wallL.b)},0.70)`);
        lB.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = lB; ctx.fillRect(bx, by, blendW, bh);
      }
      if (wallR.valid) {
        const rB = ctx.createLinearGradient(bx + bw - blendW, 0, bx + bw, 0);
        rB.addColorStop(0, "rgba(0,0,0,0)");
        rB.addColorStop(1, `rgba(${Math.round(wallR.r)},${Math.round(wallR.g)},${Math.round(wallR.b)},0.70)`);
        ctx.fillStyle = rB; ctx.fillRect(bx + bw - blendW, by, blendW, bh);
      }
      if (wallT.valid) {
        const tB = ctx.createLinearGradient(0, by, 0, by + blendH);
        tB.addColorStop(0, `rgba(${Math.round(wallT.r)},${Math.round(wallT.g)},${Math.round(wallT.b)},0.55)`);
        tB.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = tB; ctx.fillRect(bx, by, bw, blendH);
      }

      // ── 6. Lintel shadow (calibrated — not over-aggressive) ───────────────
      const lintelDark = ctx.createLinearGradient(0, by, 0, by + lH * 2.4);
      lintelDark.addColorStop(0,    "rgba(0,0,0,0.72)");
      lintelDark.addColorStop(0.15, "rgba(0,0,0,0.55)");
      lintelDark.addColorStop(0.45, "rgba(0,0,0,0.28)");
      lintelDark.addColorStop(0.80, "rgba(0,0,0,0.08)");
      lintelDark.addColorStop(1,    "rgba(0,0,0,0)");
      ctx.fillStyle = lintelDark;
      ctx.fillRect(bx, by, bw, lH * 2.4);

      // ── 7. Side jamb shadows ──────────────────────────────────────────────
      const jDepth = Math.max(fW * 2, bw * 0.08);
      const jaoL = ctx.createLinearGradient(bx, 0, bx + jDepth, 0);
      jaoL.addColorStop(0, "rgba(0,0,0,0.65)"); jaoL.addColorStop(0.30, "rgba(0,0,0,0.40)");
      jaoL.addColorStop(0.70, "rgba(0,0,0,0.14)"); jaoL.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = jaoL;
      ctx.fillRect(bx, by + lH * 0.4, jDepth, bh - lH * 0.4);

      const jaoR = ctx.createLinearGradient(bx + bw - jDepth, 0, bx + bw, 0);
      jaoR.addColorStop(0, "rgba(0,0,0,0)"); jaoR.addColorStop(0.30, "rgba(0,0,0,0.14)");
      jaoR.addColorStop(0.70, "rgba(0,0,0,0.40)"); jaoR.addColorStop(1, "rgba(0,0,0,0.65)");
      ctx.fillStyle = jaoR;
      ctx.fillRect(bx + bw - jDepth, by + lH * 0.4, jDepth, bh - lH * 0.4);

      // Bottom AO
      const aoBot = ctx.createLinearGradient(0, by + bh * 0.75, 0, by + bh);
      aoBot.addColorStop(0, "rgba(0,0,0,0)"); aoBot.addColorStop(1, "rgba(0,0,0,0.25)");
      ctx.fillStyle = aoBot; ctx.fillRect(bx, by + bh * 0.75, bw, bh * 0.25);

      // ── 8. Door frame border strips ───────────────────────────────────────
      const lfG = ctx.createLinearGradient(bx, 0, bx + fW, 0);
      lfG.addColorStop(0, "rgba(20,18,15,0.85)"); lfG.addColorStop(0.45, "rgba(50,45,40,0.60)");
      lfG.addColorStop(0.85, "rgba(70,65,60,0.28)"); lfG.addColorStop(1, "rgba(70,65,60,0)");
      ctx.fillStyle = lfG; ctx.fillRect(bx, by, fW, bh);

      const rfG = ctx.createLinearGradient(bx + bw - fW, 0, bx + bw, 0);
      rfG.addColorStop(0, "rgba(70,65,60,0)"); rfG.addColorStop(0.15, "rgba(70,65,60,0.28)");
      rfG.addColorStop(0.55, "rgba(50,45,40,0.60)"); rfG.addColorStop(1, "rgba(20,18,15,0.85)");
      ctx.fillStyle = rfG; ctx.fillRect(bx + bw - fW, by, fW, bh);

      // ── 9. Frame bevel highlights ─────────────────────────────────────────
      ctx.fillStyle = "rgba(255,255,255,0.12)"; ctx.fillRect(bx, by, 2, bh);
      ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(bx + bw - 2, by, 2, bh);
      ctx.fillStyle = "rgba(255,255,255,0.10)"; ctx.fillRect(bx, by, bw, 2);

      // ── 10. Ground cast shadow ─────────────────────────────────────────────
      ctx.save();
      const gsG = ctx.createLinearGradient(0, by + bh, 0, by + bh + gsH);
      gsG.addColorStop(0, "rgba(0,0,0,0.55)"); gsG.addColorStop(0.22, "rgba(0,0,0,0.32)");
      gsG.addColorStop(0.58, "rgba(0,0,0,0.14)"); gsG.addColorStop(1, "rgba(0,0,0,0)");
      const spread = bw * 0.05;
      ctx.fillStyle = gsG; ctx.fillRect(bx - spread, by + bh, bw + spread * 2, gsH);
      ctx.restore();

      // ── 11. Outer wall vignette ───────────────────────────────────────────
      const vW = bw * 0.05; const vH = bh * 0.05;
      const tlV = ctx.createRadialGradient(bx, by, 0, bx, by, vW * 1.6);
      tlV.addColorStop(0, "rgba(0,0,0,0.32)"); tlV.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = tlV; ctx.fillRect(bx - vW, by - vH, vW * 2, vH * 2);
      const trV = ctx.createRadialGradient(bx + bw, by, 0, bx + bw, by, vW * 1.6);
      trV.addColorStop(0, "rgba(0,0,0,0.32)"); trV.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = trV; ctx.fillRect(bx + bw - vW, by - vH, vW * 2, vH * 2);

      // ── 12. Micro edge feather ────────────────────────────────────────────
      const ef = 3;
      const lFe = ctx.createLinearGradient(bx - ef, 0, bx + ef, 0);
      lFe.addColorStop(0, "rgba(0,0,0,0)"); lFe.addColorStop(1, "rgba(0,0,0,0.10)");
      ctx.fillStyle = lFe; ctx.fillRect(bx - ef, by, ef * 2, bh);
      const rFe = ctx.createLinearGradient(bx + bw - ef, 0, bx + bw + ef, 0);
      rFe.addColorStop(0, "rgba(0,0,0,0.10)"); rFe.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = rFe; ctx.fillRect(bx + bw - ef, by, ef * 2, bh);
      const tFe = ctx.createLinearGradient(0, by - ef, 0, by + ef);
      tFe.addColorStop(0, "rgba(0,0,0,0)"); tFe.addColorStop(1, "rgba(0,0,0,0.08)");
      ctx.fillStyle = tFe; ctx.fillRect(bx, by - ef, bw, ef * 2);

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

const HIT  = 64;   // touch target size (larger = easier to grab)
const DOT  = 28;   // visible handle dot
const EDOT = 22;   // edge handle dot
const MIN  = 0.06;
// Sensitivity damping — reduce gesture dx/dy to make handles less jittery
const DAMP = 0.72;
// Snap zone — within this fraction of an edge, snap to it
const SNAP = 0.03;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
type HT = "TL"|"TR"|"BL"|"BR"|"T"|"B"|"L"|"R"|"MOVE";

// Apply edge snapping: if a coordinate is close to 0 or 1, snap it
function snap(v: number, max: number): number {
  if (v < SNAP) return 0;
  if (v > max - SNAP) return max;
  return v;
}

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

  // Zoom state: false = normal, true = 2× zoomed in
  const [zoomed, setZoomed] = useState(false);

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

  const flash = (msg: string) => { setStatus(msg); setTimeout(() => setStatus(null), 2200); };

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

  // ── Gesture math with damping + snapping ──────────────────────────────────
  function computeBox(type: HT, s: Box, rawDx: number, rawDy: number): Box {
    const dx = rawDx * DAMP;
    const dy = rawDy * DAMP;
    const rx = dx / containerWidth, ry = dy / cH;
    let { xPct, yPct, wPct, hPct } = s;

    switch (type) {
      case "TL":
        xPct = clamp(s.xPct + rx, 0, s.xPct + s.wPct - MIN);
        yPct = clamp(s.yPct + ry, 0, s.yPct + s.hPct - MIN);
        wPct = s.wPct - (xPct - s.xPct);
        hPct = s.hPct - (yPct - s.yPct);
        xPct = snap(xPct, 1 - wPct); yPct = snap(yPct, 1 - hPct);
        break;
      case "TR":
        wPct = clamp(s.wPct + rx, MIN, 1 - s.xPct);
        yPct = clamp(s.yPct + ry, 0, s.yPct + s.hPct - MIN);
        hPct = s.hPct - (yPct - s.yPct);
        if (s.xPct + wPct > 1 - SNAP) wPct = 1 - s.xPct;
        yPct = snap(yPct, 1 - hPct);
        break;
      case "BL":
        xPct = clamp(s.xPct + rx, 0, s.xPct + s.wPct - MIN);
        wPct = s.wPct - (xPct - s.xPct);
        hPct = clamp(s.hPct + ry, MIN, 1 - s.yPct);
        xPct = snap(xPct, 1 - wPct);
        if (s.yPct + hPct > 1 - SNAP) hPct = 1 - s.yPct;
        break;
      case "BR":
        wPct = clamp(s.wPct + rx, MIN, 1 - s.xPct);
        hPct = clamp(s.hPct + ry, MIN, 1 - s.yPct);
        if (s.xPct + wPct > 1 - SNAP) wPct = 1 - s.xPct;
        if (s.yPct + hPct > 1 - SNAP) hPct = 1 - s.yPct;
        break;
      case "T":
        yPct = clamp(s.yPct + ry, 0, s.yPct + s.hPct - MIN);
        hPct = s.hPct - (yPct - s.yPct);
        yPct = snap(yPct, 1 - hPct);
        break;
      case "B":
        hPct = clamp(s.hPct + ry, MIN, 1 - s.yPct);
        if (s.yPct + hPct > 1 - SNAP) hPct = 1 - s.yPct;
        break;
      case "L":
        xPct = clamp(s.xPct + rx, 0, s.xPct + s.wPct - MIN);
        wPct = s.wPct - (xPct - s.xPct);
        xPct = snap(xPct, 1 - wPct);
        break;
      case "R":
        wPct = clamp(s.wPct + rx, MIN, 1 - s.xPct);
        if (s.xPct + wPct > 1 - SNAP) wPct = 1 - s.xPct;
        break;
      case "MOVE":
        xPct = clamp(s.xPct + rx, 0, 1 - s.wPct);
        yPct = clamp(s.yPct + ry, 0, 1 - s.hPct);
        // Snap to edges when near boundary
        if (xPct < SNAP) xPct = 0;
        if (xPct > 1 - s.wPct - SNAP) xPct = 1 - s.wPct;
        if (yPct < SNAP) yPct = 0;
        if (yPct > 1 - s.hPct - SNAP) yPct = 1 - s.hPct;
        break;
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
        const uri = await captureRef(compositorRef, { format:"jpg", quality:0.96 });
        b64 = await FileSystem.readAsStringAsync(uri, { encoding:"base64" as never });
      } else {
        try {
          if (compositorRef.current) {
            const uri = await captureRef(compositorRef, { format:"jpg", quality:0.96, result:"data-uri" });
            b64 = uri.startsWith("data:") ? uri.split(",")[1] ?? "" : uri;
          }
        } catch { /* fall through */ }
        if (!b64 || b64.length < 200)
          b64 = await webCanvasCapture(propertyUri, boxRef.current, doorKey, color, windowStyle, containerWidth, cH);
      }
      if (b64 && b64.length > 200) { onCapture(b64); flash("جارٍ توليد الصورة بالذكاء الاصطناعي…"); }
      else {
        const fb = await webCanvasCapture(propertyUri, boxRef.current, doorKey, color, windowStyle, containerWidth, cH);
        if (fb) { onCapture(fb); flash("جارٍ توليد الصورة…"); }
      }
    } catch (err) {
      console.warn("Capture error:", err);
      try {
        const fb = await webCanvasCapture(propertyUri, boxRef.current, doorKey, color, windowStyle, containerWidth, cH);
        if (fb) onCapture(fb);
      } catch {}
      flash("جارٍ التوليد");
    } finally { setCap(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onCapture, propertyUri, doorKey, color, windowStyle, containerWidth, cH]);

  // ── Derived compositor coords ──────────────────────────────────────────────
  const bx   = box.xPct * containerWidth;
  const by   = box.yPct * cH;
  const bw   = box.wPct * containerWidth;
  const bh   = box.hPct * cH;
  const jW   = Math.max(8, bw * 0.038);
  const hH   = Math.max(14, bh * 0.07);
  const aoW  = Math.max(12, bw * 0.10);
  const shadH = Math.max(8, bh * 0.06);

  // Real-time measurement: scale based on actual real-world dimensions provided
  const baseWPct = initialBox.wPct > 0.05 ? initialBox.wPct : 0.60;
  const baseHPct = initialBox.hPct > 0.05 ? initialBox.hPct : 0.46;
  const refW = realWidthM ?? 3.0;
  const refH = realHeightM ?? 2.1;
  const dispW = ((box.wPct / baseWPct) * refW).toFixed(2);
  const dispH = ((box.hPct / baseHPct) * refH).toFixed(2);

  // Animated center coords
  const aCx = Animated.add(aBx, Animated.multiply(aBw, 0.5));
  const aCy = Animated.add(aBy, Animated.multiply(aBh, 0.5));

  // Zoom scale: apply to the canvas container via transform
  const scale = zoomed ? 1.85 : 1;
  const canvasH = cH;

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
      <View style={[
        st.canvasWrap,
        { width: containerWidth, height: canvasH, overflow: zoomed ? "visible" : "hidden" },
      ]}>
        <View style={{
          width: containerWidth, height: canvasH,
          transform: [{ scale }],
          transformOrigin: `${(box.xPct + box.wPct / 2) * 100}% ${(box.yPct + box.hPct / 2) * 100}%`,
        }}>

          {/* ① Compositor — captured, no touch */}
          <View
            ref={compositorRef}
            style={{ position:"absolute", width:containerWidth, height:canvasH, backgroundColor:"#111" }}
            pointerEvents="none"
          >
            {/* 1. Background photo */}
            <Image source={{ uri: propertyUri }} style={StyleSheet.absoluteFill} contentFit="cover" />

            {/* 2. Interior void — dark recess behind door */}
            <View style={{ position:"absolute", left:bx, top:by, width:bw, height:bh,
              backgroundColor:"#040404" }} pointerEvents="none" />

            {/* 3. DOOR FACE — exact colour + door type, clipped to opening */}
            <View style={{ position:"absolute", left:bx, top:by, width:bw, height:bh, overflow:"hidden" }}
              pointerEvents="none">
              <DoorContent doorKey={doorKey} color={color} windowStyle={windowStyle} width={bw} height={bh} />
            </View>

            {/* 4. Scene-adaptive brightness overlay — dims door to match typical outdoor scene */}
            <View style={{ position:"absolute", left:bx, top:by, width:bw, height:bh,
              backgroundColor:"rgba(0,0,0,0.18)" }} pointerEvents="none" />

            {/* 5. Lintel shadow — SHARP strong header from wall above, proves depth */}
            <LinearGradient
              colors={["rgba(0,0,0,0.90)","rgba(0,0,0,0.70)","rgba(0,0,0,0.38)","rgba(0,0,0,0.12)","rgba(0,0,0,0)"]}
              locations={[0, 0.12, 0.40, 0.72, 1]}
              style={{ position:"absolute", left:bx, top:by, width:bw, height:hH*3.5 }}
              pointerEvents="none"
            />

            {/* 6a. Left jamb shadow — strong inset reveal */}
            <LinearGradient
              colors={["rgba(0,0,0,0.85)","rgba(0,0,0,0.55)","rgba(0,0,0,0.20)","rgba(0,0,0,0)"]}
              locations={[0,0.25,0.65,1]}
              start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", left:bx, top:by+hH, width:aoW*2.2, height:bh-hH }}
              pointerEvents="none"
            />

            {/* 6b. Right jamb shadow */}
            <LinearGradient
              colors={["rgba(0,0,0,0)","rgba(0,0,0,0.20)","rgba(0,0,0,0.55)","rgba(0,0,0,0.85)"]}
              locations={[0,0.35,0.75,1]}
              start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", left:bx+bw-aoW*2.2, top:by+hH, width:aoW*2.2, height:bh-hH }}
              pointerEvents="none"
            />

            {/* 6c. Bottom AO */}
            <LinearGradient
              colors={["rgba(0,0,0,0)","rgba(0,0,0,0.32)"]}
              style={{ position:"absolute", left:bx, top:by+bh*0.70, width:bw, height:bh*0.30 }}
              pointerEvents="none"
            />

            {/* 7. Bottom threshold shadow strip */}
            <LinearGradient
              colors={["rgba(0,0,0,0)","rgba(0,0,0,0.60)"]}
              style={{ position:"absolute", left:bx, top:by+bh-jW, width:bw, height:jW }}
              pointerEvents="none"
            />

            {/* 8. Door frame strips — aluminum/steel jamb borders */}
            {/* Left jamb */}
            <LinearGradient colors={["rgba(25,20,15,0.92)","rgba(55,50,45,0.65)","rgba(75,70,65,0.30)","rgba(75,70,65,0)"]}
              locations={[0,0.35,0.75,1]}
              start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", left:bx, top:by, width:jW*2.5, height:bh }}
              pointerEvents="none" />
            {/* Right jamb */}
            <LinearGradient colors={["rgba(75,70,65,0)","rgba(75,70,65,0.30)","rgba(55,50,45,0.65)","rgba(25,20,15,0.92)"]}
              locations={[0,0.25,0.65,1]}
              start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", left:bx+bw-jW*2.5, top:by, width:jW*2.5, height:bh }}
              pointerEvents="none" />

            {/* 9. Frame bevel highlights */}
            {/* Left edge bright line (light catches the left face of jamb) */}
            <View style={{ position:"absolute", left:bx, top:by, width:2, height:bh,
              backgroundColor:"rgba(255,255,255,0.14)" }} pointerEvents="none" />
            {/* Right edge dark line (in shadow) */}
            <View style={{ position:"absolute", left:bx+bw-2, top:by, width:2, height:bh,
              backgroundColor:"rgba(0,0,0,0.22)" }} pointerEvents="none" />
            {/* Top header bright line */}
            <View style={{ position:"absolute", left:bx, top:by, width:bw, height:2,
              backgroundColor:"rgba(255,255,255,0.12)" }} pointerEvents="none" />

            {/* 10. Ground cast shadow — below door on floor/driveway */}
            <LinearGradient
              colors={["rgba(0,0,0,0.68)","rgba(0,0,0,0.42)","rgba(0,0,0,0.18)","rgba(0,0,0,0)"]}
              locations={[0,0.20,0.55,1]}
              style={{ position:"absolute", left:bx-bw*0.06, top:by+bh-2, width:bw*1.12,
                height:shadH*3, borderRadius:shadH }}
              pointerEvents="none"
            />

            {/* 11. Outer wall vignette — darkens wall immediately beside opening */}
            <LinearGradient colors={["rgba(0,0,0,0.30)","rgba(0,0,0,0)"]}
              start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", left:bx-jW*4, top:by, width:jW*4, height:bh }}
              pointerEvents="none" />
            <LinearGradient colors={["rgba(0,0,0,0)","rgba(0,0,0,0.30)"]}
              start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", left:bx+bw, top:by, width:jW*4, height:bh }}
              pointerEvents="none" />
            <LinearGradient colors={["rgba(0,0,0,0.25)","rgba(0,0,0,0)"]}
              style={{ position:"absolute", left:bx-jW*2, top:by-jW*3, width:bw+jW*4, height:jW*3 }}
              pointerEvents="none" />

            {/* 12. Micro edge feather — soften the boundary line */}
            <LinearGradient colors={["rgba(0,0,0,0.14)","rgba(0,0,0,0)"]}
              start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", left:bx-3, top:by, width:6, height:bh }}
              pointerEvents="none" />
            <LinearGradient colors={["rgba(0,0,0,0)","rgba(0,0,0,0.14)"]}
              start={{x:0,y:0}} end={{x:1,y:0}}
              style={{ position:"absolute", left:bx+bw-3, top:by, width:6, height:bh }}
              pointerEvents="none" />
            <LinearGradient colors={["rgba(0,0,0,0.10)","rgba(0,0,0,0)"]}
              style={{ position:"absolute", left:bx, top:by-3, width:bw, height:6 }}
              pointerEvents="none" />
          </View>

          {/* ② Overlay — 60fps, Animated values, no re-renders */}
          <View style={{ position:"absolute", width:containerWidth, height:canvasH }} pointerEvents="box-none">

            {/* Selection border */}
            <Animated.View style={{
              position:"absolute", left:aBx, top:aBy, width:aBw, height:aBh,
              borderWidth:2, borderColor:"rgba(255,215,0,0.85)", borderStyle:"dashed",
            }} pointerEvents="none" />

            {/* Width measurement badge — above the frame */}
            <Animated.View style={{
              position:"absolute",
              left: aBx,
              top: Animated.subtract(aBy, 28),
              width: aBw,
              alignItems:"center",
            }} pointerEvents="none">
              <View style={st.measureBadge}>
                <Text style={st.measureTxt}>{dispW} م</Text>
              </View>
            </Animated.View>

            {/* Height measurement badge — left of frame */}
            <Animated.View style={{
              position:"absolute",
              left: Animated.subtract(aBx, 52),
              top: aBy,
              height: aBh,
              justifyContent:"center",
            }} pointerEvents="none">
              <View style={st.measureBadgeV}>
                <Text style={st.measureTxt}>{dispH} م</Text>
              </View>
            </Animated.View>

            {/* Center drag zone */}
            <Animated.View style={{
              position:"absolute",
              left:Animated.add(aBx, HIT * 0.6),
              top: Animated.add(aBy, HIT * 0.6),
              width:Animated.subtract(aBw, HIT * 1.2),
              height:Animated.subtract(aBh, HIT * 1.2),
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
      </View>

      {/* ── Status / instruction hint ─────────────────────────────────────────── */}
      <Text style={[st.hint, { color: colors.mutedForeground }]}>
        {status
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
          style={[st.smallBtn, { borderColor: zoomed ? colors.copper : colors.border }]}
          onPress={() => setZoomed(z => !z)}
          disabled={capturing}
          activeOpacity={0.8}
        >
          <Ionicons name={zoomed ? "contract" : "expand"} size={14} color={colors.copper} />
          <Text style={[st.smallBtnTxt, { color:colors.copper }]}>{zoomed ? "تصغير" : "تكبير"}</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        style={[st.generateBtn, { backgroundColor:colors.copper, opacity:capturing?0.75:1 }]}
        onPress={handleCapture} disabled={capturing} activeOpacity={0.85}
      >
        {capturing
          ? <><ActivityIndicator color="#fff" size="small" /><Text style={st.generateTxt}>جارٍ التوليد…</Text></>
          : <><Ionicons name="sparkles" size={18} color="#fff" /><Text style={st.generateTxt}>توليد بالذكاء الاصطناعي</Text></>}
      </TouchableOpacity>
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Styles
// ─────────────────────────────────────────────────────────────────────────────

const st = StyleSheet.create({
  canvasWrap: {
    borderRadius: 16,
    shadowColor:"#000", shadowOpacity:0.30, shadowRadius:14,
    shadowOffset:{width:0,height:5}, elevation:9,
  },
  cornerDot: {
    width:DOT, height:DOT, borderRadius:DOT/2,
    backgroundColor:"#FFD700", borderWidth:3, borderColor:"#fff",
    shadowColor:"#000", shadowOpacity:0.70, shadowRadius:8,
    shadowOffset:{width:0,height:2}, elevation:12,
  },
  edgeDot: {
    width:EDOT, height:EDOT, borderRadius:EDOT/2,
    backgroundColor:"rgba(255,215,0,0.92)", borderWidth:2.5, borderColor:"#fff",
    shadowColor:"#000", shadowOpacity:0.55, shadowRadius:5,
    shadowOffset:{width:0,height:1}, elevation:9,
  },
  measureBadge: {
    backgroundColor:"rgba(0,0,0,0.78)", borderRadius:8,
    paddingHorizontal:9, paddingVertical:4,
  },
  measureBadgeV: {
    backgroundColor:"rgba(0,0,0,0.78)", borderRadius:8,
    paddingHorizontal:6, paddingVertical:5,
    transform:[{rotate:"-90deg"}],
  },
  measureTxt: { color:"#FFD700", fontSize:12, fontWeight:"700" },
  hint: { fontSize:12, textAlign:"center", writingDirection:"rtl", minHeight:18 },
  btnRow: { flexDirection:"row-reverse", gap:8, alignItems:"center" },
  smallBtn: {
    flex:1, flexDirection:"row-reverse", alignItems:"center", justifyContent:"center",
    gap:5, paddingVertical:12, borderRadius:12, borderWidth:1.5,
  },
  smallBtnTxt: { fontSize:11, fontWeight:"600", writingDirection:"rtl" },
  generateBtn: {
    flexDirection:"row-reverse", alignItems:"center", justifyContent:"center",
    gap:8, paddingVertical:18, borderRadius:14,
    shadowColor:"#A67C52", shadowOffset:{width:0,height:4},
    shadowOpacity:0.32, shadowRadius:8, elevation:7,
  },
  generateTxt: { color:"#fff", fontSize:16, fontWeight:"700", writingDirection:"rtl" },
});
