import React from "react";
import { View, StyleSheet, Image } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

interface Props {
  propertyUri: string;
  doorKey: string;
  color: string;
  windowStyle: string;
  width: number;
  height: number;
  containerWidth: number;
}

interface ColorSet {
  base: string;
  light: string;
  lighter: string;
  dark: string;
  darker: string;
  highlight: string;
  frame: string;
}

const COLORS: Record<string, ColorSet> = {
  أبيض:  { base:"#E8E4DC", light:"#F2EFE8", lighter:"#F8F7F4", dark:"#C8C4BC", darker:"#AEAAA2", highlight:"#FAFAF8", frame:"#B0ACA4" },
  بيج:   { base:"#C4A87A", light:"#D4BC90", lighter:"#DECCAA", dark:"#A89060", darker:"#8C7850", highlight:"#E2CEA6", frame:"#8C7850" },
  رمادي: { base:"#787E84", light:"#8C9298", lighter:"#A2A8AE", dark:"#606670", darker:"#4A5058", highlight:"#B0B8C0", frame:"#4A5058" },
  أسود:  { base:"#282828", light:"#343434", lighter:"#404040", dark:"#181818", darker:"#0C0C0C", highlight:"#4A4A4A", frame:"#121212" },
  بني:   { base:"#6B4226", light:"#7E5030", lighter:"#925E3A", dark:"#56341E", darker:"#3E2414", highlight:"#9A6A42", frame:"#3E2414" },
  ذهبي:  { base:"#C9A84C", light:"#DDB85E", lighter:"#ECC870", dark:"#B4943C", darker:"#9A7E2E", highlight:"#F0D880", frame:"#9A7E2E" },
  فضي:   { base:"#A8B4BC", light:"#BCC8D0", lighter:"#CCd8E0", dark:"#909CA4", darker:"#78848C", highlight:"#D4E0E8", frame:"#78848C" },
  أزرق:  { base:"#1E4A7E", light:"#265A96", lighter:"#2E6AAE", dark:"#163A66", darker:"#0E2A4E", highlight:"#3A7EC0", frame:"#0E2A4E" },
};

const DEFAULT_COLOR: ColorSet = { base:"#B0ACA4", light:"#C8C4BC", lighter:"#D8D4CC", dark:"#909088", darker:"#707068", highlight:"#D8D4CC", frame:"#707068" };

function getC(color: string): ColorSet {
  return COLORS[color] ?? DEFAULT_COLOR;
}

// ── Panel sub-components ──────────────────────────────────────────

function GlassPane({ w, h, frameColor }: { w: number; h: number; frameColor: string }) {
  return (
    <View style={{ width: w, height: h, borderRadius: 1, borderWidth: 1, borderColor: frameColor, overflow: "hidden" }}>
      <LinearGradient colors={["#C2D8E8AA", "#88AABCEE", "#B0CCDACC"]} locations={[0,0.5,1]} style={StyleSheet.absoluteFill} />
      {/* reflection streak */}
      <View style={{ position:"absolute", top:3, left:4, width:w*0.3, height:h*0.28, backgroundColor:"rgba(255,255,255,0.42)", borderRadius:1, transform:[{skewY:"-8deg"}] }} />
    </View>
  );
}

function SectionalDoor({ c, w, h, hasWindow }: { c: ColorSet; w: number; h: number; hasWindow: boolean }) {
  const panels = 4;
  const ph = h / panels;
  return (
    <View style={{ width:w, height:h, overflow:"hidden" }}>
      {Array.from({ length: panels }).map((_, i) => {
        const isTopPanel = i === 0;
        return (
          <LinearGradient
            key={i}
            colors={[c.lighter, c.base, c.dark] as const}
            locations={[0, 0.35, 1]}
            style={{ width:w, height:ph, borderBottomWidth: i < panels-1 ? 1.5 : 0, borderBottomColor: c.darker }}
          >
            {/* top edge highlight */}
            <View style={{ position:"absolute", top:0, left:0, right:0, height:2, backgroundColor:c.highlight, opacity:0.7 }} />
            {/* emboss groove */}
            <View style={{ position:"absolute", top:ph*0.42, left:10, right:10, height:1, backgroundColor:c.darker, opacity:0.35 }} />
            <View style={{ position:"absolute", top:ph*0.44, left:10, right:10, height:1, backgroundColor:c.highlight, opacity:0.35 }} />
            {/* Windows in top panel */}
            {isTopPanel && hasWindow && (
              <View style={{ position:"absolute", bottom:7, left:0, right:0, flexDirection:"row", paddingHorizontal:w*0.08, gap:5 }}>
                {[0,1,2,3].map(j => (
                  <GlassPane key={j} w={(w * 0.84 / 4) - 5} h={ph * 0.58} frameColor={c.frame} />
                ))}
              </View>
            )}
          </LinearGradient>
        );
      })}
    </View>
  );
}

function PanoramicDoor({ c, w, h }: { c: ColorSet; w: number; h: number }) {
  const cols = 3;
  const cw = (w - (cols - 1) * 6) / cols;
  return (
    <View style={{ width:w, height:h, flexDirection:"row", gap:6, overflow:"hidden" }}>
      {Array.from({ length: cols }).map((_, i) => (
        <View key={i} style={{ width:cw, height:h, borderRadius:1, overflow:"hidden", borderWidth:1.5, borderColor:c.frame }}>
          <LinearGradient colors={[c.lighter, c.base] as const} style={{ position:"absolute", left:0, right:0, top:0, height:8 }} />
          <LinearGradient colors={["#C0D4E4CC","#7A9CB4EE","#ACC4D4CC"] as const} locations={[0,0.5,1]} style={StyleSheet.absoluteFill} />
          {/* vertical mullion */}
          <View style={{ position:"absolute", left:"48%", top:0, bottom:0, width:2, backgroundColor:`${c.base}66` }} />
          {/* reflection */}
          <View style={{ position:"absolute", top:10, left:8, width:cw*0.25, height:"35%", backgroundColor:"rgba(255,255,255,0.38)", borderRadius:2, transform:[{skewY:"-10deg"}] }} />
          {/* frame bottom bar */}
          <LinearGradient colors={[c.lighter, c.base] as const} style={{ position:"absolute", bottom:0, left:0, right:0, height:10 }} />
        </View>
      ))}
    </View>
  );
}

function RollDoor({ c, w, h }: { c: ColorSet; w: number; h: number }) {
  const slats = 14;
  const sh = h / slats;
  return (
    <View style={{ width:w, height:h, overflow:"hidden" }}>
      {Array.from({ length: slats }).map((_, i) => (
        <LinearGradient
          key={i}
          colors={[c.lighter, c.base, c.dark] as const}
          locations={[0, 0.4, 1]}
          style={{ width:w, height:sh, borderBottomWidth:1, borderBottomColor:c.darker }}
        >
          <View style={{ position:"absolute", top:0, left:0, right:0, height:1.5, backgroundColor:c.highlight, opacity:0.6 }} />
        </LinearGradient>
      ))}
    </View>
  );
}

function SlidingDoor({ c, w, h, hasWindow }: { c: ColorSet; w: number; h: number; hasWindow: boolean }) {
  const halfW = w / 2 - 3;
  return (
    <View style={{ width:w, height:h, flexDirection:"row", gap:6, overflow:"hidden" }}>
      {[0,1].map(i => (
        <LinearGradient
          key={i}
          colors={[c.lighter, c.base, c.dark] as const}
          locations={[0, 0.4, 1]}
          style={{ width:halfW, height:h, borderWidth:1, borderColor:c.frame, borderRadius:1 }}
        >
          {/* vertical groove */}
          <View style={{ position:"absolute", left:"48%", top:8, bottom:8, width:1, backgroundColor:c.darker, opacity:0.4 }} />
          <View style={{ position:"absolute", left:"50%", top:8, bottom:8, width:1, backgroundColor:c.highlight, opacity:0.4 }} />
          {/* top edge */}
          <View style={{ position:"absolute", top:0, left:0, right:0, height:2, backgroundColor:c.highlight, opacity:0.6 }} />
          {/* window */}
          {hasWindow && (
            <View style={{ position:"absolute", top:"18%", left:10, right:10, height:"38%", borderRadius:2, overflow:"hidden", borderWidth:1, borderColor:c.frame }}>
              <LinearGradient colors={["#C0D4E4CC","#7A9CB4EE"] as const} style={StyleSheet.absoluteFill} />
              <View style={{ position:"absolute", top:4, left:6, width:"35%", height:"30%", backgroundColor:"rgba(255,255,255,0.4)", borderRadius:1, transform:[{skewY:"-8deg"}] }} />
            </View>
          )}
        </LinearGradient>
      ))}
    </View>
  );
}

// ── Frame: jambs, header, threshold ──────────────────────────────

function DoorFrame({ c, w, h, frameThick }: { c: ColorSet; w: number; h: number; frameThick: number }) {
  const ft = frameThick;
  return (
    <>
      {/* Header */}
      <LinearGradient colors={[c.light, c.dark] as const} style={{ position:"absolute", top:0, left:0, right:0, height:ft, zIndex:2 }} />
      {/* Left jamb */}
      <LinearGradient colors={[c.lighter, c.dark] as const} start={{x:0,y:0}} end={{x:1,y:0}} style={{ position:"absolute", top:0, left:0, width:ft, height:h, zIndex:2 }} />
      {/* Right jamb */}
      <LinearGradient colors={[c.dark, c.lighter] as const} start={{x:0,y:0}} end={{x:1,y:0}} style={{ position:"absolute", top:0, right:0, width:ft, height:h, zIndex:2 }} />
      {/* Threshold */}
      <LinearGradient colors={[c.light, c.dark] as const} style={{ position:"absolute", bottom:0, left:0, right:0, height:ft*0.7, zIndex:2 }} />
    </>
  );
}

// ── Main component ────────────────────────────────────────────────

export default function DoorVisualizer({ propertyUri, doorKey, color, windowStyle, width: dimW, height: dimH, containerWidth }: Props) {
  const c = getC(color);
  const hasWindow = windowStyle !== "بدون نوافذ";

  // Container dimensions
  const imgH = containerWidth * 0.72;

  // Door sizing: scale so the door fills ~68% of container width
  // and its height is proportional to the chosen dimensions
  const aspectRatio = dimH / dimW;          // real door aspect ratio
  const doorW = containerWidth * 0.66;
  const doorH = Math.min(doorW * aspectRatio, imgH * 0.62);
  const frameThick = doorW * 0.025;
  const totalW = doorW + frameThick * 2;
  const totalH = doorH + frameThick + frameThick * 0.7;

  const door = (() => {
    switch (doorKey) {
      case "panorama": return <PanoramicDoor c={c} w={doorW} h={doorH} />;
      case "roll":     return <RollDoor c={c} w={doorW} h={doorH} />;
      case "sliding":  return <SlidingDoor c={c} w={doorW} h={doorH} hasWindow={hasWindow} />;
      default:         return <SectionalDoor c={c} w={doorW} h={doorH} hasWindow={hasWindow} />;
    }
  })();

  return (
    <View style={[styles.container, { width: containerWidth, height: imgH, borderRadius: 16 }]}>
      {/* Property photo */}
      <Image source={{ uri: propertyUri }} style={[StyleSheet.absoluteFill, { borderRadius: 16 }]} resizeMode="cover" />

      {/* Subtle gradient at bottom to ground the door */}
      <LinearGradient
        colors={["transparent", "rgba(0,0,0,0.18)"]}
        style={{ position:"absolute", bottom:0, left:0, right:0, height:imgH*0.45 }}
      />

      {/* Door assembly: frame + door panel */}
      <View style={[styles.doorWrapper, { bottom: imgH * 0.04, width: totalW, height: totalH }]}>
        {/* Cast shadow */}
        <View style={[styles.castShadow, { width: doorW * 0.9, left: frameThick + doorW * 0.05 }]} />

        {/* Wall surround hint */}
        <LinearGradient
          colors={["rgba(0,0,0,0.10)", "transparent"]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          style={{ position:"absolute", top:0, left:0, width:frameThick*3, height:totalH, zIndex:1 }}
        />
        <LinearGradient
          colors={["transparent","rgba(0,0,0,0.10)"]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          style={{ position:"absolute", top:0, right:0, width:frameThick*3, height:totalH, zIndex:1 }}
        />

        {/* Door panel (inside frame) */}
        <View style={{ position:"absolute", top:frameThick, left:frameThick, width:doorW, height:doorH, zIndex:1 }}>
          {door}
        </View>

        {/* Frame on top of door */}
        <DoorFrame c={c} w={totalW} h={totalH} frameThick={frameThick} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow:"hidden", position:"relative" },
  doorWrapper: { position:"absolute", alignSelf:"center" },
  castShadow: {
    position:"absolute",
    bottom:-4,
    height:8,
    borderRadius:4,
    backgroundColor:"rgba(0,0,0,0.32)",
    alignSelf:"center",
  },
});
