import React from "react";
import { View, StyleSheet, Image } from "react-native";

interface Props {
  propertyUri: string;
  doorKey: string;
  color: string;
  windowStyle: string;
  width: number;
  height: number;
  containerWidth: number;
}

const COLOR_MAP: Record<string, string> = {
  أبيض: "#F0EEE8",
  بيج: "#D4B896",
  رمادي: "#8E9196",
  أسود: "#2A2A2A",
  بني: "#6B4226",
  ذهبي: "#C9A84C",
  فضي: "#B8C4CC",
  أزرق: "#1A4A7A",
};

const PANEL_COLOR: Record<string, string> = {
  أبيض: "#E8E4DC",
  بيج: "#C4A880",
  رمادي: "#787E84",
  أسود: "#1A1A1A",
  بني: "#5A3220",
  ذهبي: "#B8943C",
  فضي: "#A4B0B8",
  أزرق: "#153D68",
};

function SectionalDoor({ color, windowStyle, w, h }: { color: string; windowStyle: string; w: number; h: number }) {
  const base = COLOR_MAP[color] ?? "#D0CFC8";
  const panel = PANEL_COLOR[color] ?? "#B8B7B0";
  const panels = 4;
  const panelH = h / panels;
  const hasWindow = windowStyle !== "بدون نوافذ";

  return (
    <View style={[styles.door, { width: w, height: h, backgroundColor: base, borderColor: panel }]}>
      {Array.from({ length: panels }).map((_, i) => (
        <View key={i} style={[styles.sectionalPanel, { height: panelH, borderBottomColor: panel, borderBottomWidth: i < panels - 1 ? 2 : 0 }]}>
          {hasWindow && i === 0 && (
            <View style={styles.windowRow}>
              {Array.from({ length: 3 }).map((_, j) => (
                <View key={j} style={[styles.windowPane, { backgroundColor: "#ADC8D8AA", borderColor: panel }]} />
              ))}
            </View>
          )}
          {/* Panel ribs */}
          <View style={[styles.rib, { backgroundColor: panel, top: panelH * 0.35 }]} />
          <View style={[styles.rib, { backgroundColor: panel, top: panelH * 0.65 }]} />
        </View>
      ))}
      <DoorLabel color={base} panel={panel} />
    </View>
  );
}

function PanoramicDoor({ color, w, h }: { color: string; w: number; h: number }) {
  const base = COLOR_MAP[color] ?? "#D0CFC8";
  const panel = PANEL_COLOR[color] ?? "#B8B7B0";
  const cols = 3;

  return (
    <View style={[styles.door, { width: w, height: h, backgroundColor: base, borderColor: panel, flexDirection: "row" }]}>
      {Array.from({ length: cols }).map((_, i) => (
        <View key={i} style={[styles.panoramicCol, { borderRightColor: panel, borderRightWidth: i < cols - 1 ? 2 : 0 }]}>
          <View style={[styles.glassPane, { backgroundColor: "#C8DCE8CC", borderColor: "#FFFFFF44" }]} />
        </View>
      ))}
      <DoorLabel color={base} panel={panel} />
    </View>
  );
}

function RollDoor({ color, w, h }: { color: string; w: number; h: number }) {
  const base = COLOR_MAP[color] ?? "#D0CFC8";
  const panel = PANEL_COLOR[color] ?? "#B8B7B0";
  const slats = 12;
  const slatH = h / slats;

  return (
    <View style={[styles.door, { width: w, height: h, backgroundColor: base, borderColor: panel }]}>
      {Array.from({ length: slats }).map((_, i) => (
        <View key={i} style={[styles.slat, { height: slatH, borderBottomColor: panel, borderBottomWidth: 1 }]}>
          <View style={[styles.slatHighlight, { backgroundColor: "#FFFFFF18" }]} />
        </View>
      ))}
      <DoorLabel color={base} panel={panel} />
    </View>
  );
}

function SlidingDoor({ color, windowStyle, w, h }: { color: string; windowStyle: string; w: number; h: number }) {
  const base = COLOR_MAP[color] ?? "#D0CFC8";
  const panel = PANEL_COLOR[color] ?? "#B8B7B0";
  const hasWindow = windowStyle !== "بدون نوافذ";

  return (
    <View style={[styles.door, { width: w, height: h, backgroundColor: base, borderColor: panel, flexDirection: "row" }]}>
      <View style={[styles.slidingHalf, { borderRightColor: panel, borderRightWidth: 2 }]}>
        {hasWindow && <View style={[styles.slidingWindow, { backgroundColor: "#ADC8D8AA", borderColor: panel }]} />}
        <View style={[styles.rib, { backgroundColor: panel, top: "60%" }]} />
      </View>
      <View style={styles.slidingHalf}>
        {hasWindow && <View style={[styles.slidingWindow, { backgroundColor: "#ADC8D8AA", borderColor: panel }]} />}
        <View style={[styles.rib, { backgroundColor: panel, top: "60%" }]} />
      </View>
      <DoorLabel color={base} panel={panel} />
    </View>
  );
}

function DoorLabel({ color, panel }: { color: string; panel: string }) {
  return (
    <View style={[styles.trackLeft, { backgroundColor: panel }]} />
  );
}

export default function DoorVisualizer({ propertyUri, doorKey, color, windowStyle, width, height, containerWidth }: Props) {
  const imgH = containerWidth * 0.7;
  const doorW = containerWidth * 0.42;
  const doorH = doorW * (height / width);

  const DoorComponent = (() => {
    switch (doorKey) {
      case "panorama": return <PanoramicDoor color={color} w={doorW} h={doorH} />;
      case "roll": return <RollDoor color={color} w={doorW} h={doorH} />;
      case "sliding": return <SlidingDoor color={color} windowStyle={windowStyle} w={doorW} h={doorH} />;
      default: return <SectionalDoor color={color} windowStyle={windowStyle} w={doorW} h={doorH} />;
    }
  })();

  return (
    <View style={[styles.container, { width: containerWidth, height: imgH }]}>
      {/* Property photo */}
      <Image source={{ uri: propertyUri }} style={[StyleSheet.absoluteFill, { resizeMode: "cover" }]} />
      {/* Dark overlay to ground the door */}
      <View style={[StyleSheet.absoluteFill, styles.overlay]} />
      {/* Door placed in lower center */}
      <View style={[styles.doorContainer, { bottom: imgH * 0.06 }]}>
        {DoorComponent}
        {/* Ground shadow */}
        <View style={[styles.shadow, { width: doorW * 0.9, backgroundColor: "#00000055" }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderRadius: 16, overflow: "hidden", position: "relative" },
  overlay: { backgroundColor: "#00000020" },
  doorContainer: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  door: { borderWidth: 2, borderRadius: 2, overflow: "hidden", position: "relative" },
  sectionalPanel: { width: "100%", position: "relative" },
  rib: { position: "absolute", left: 8, right: 8, height: 1.5, borderRadius: 1 },
  windowRow: { flexDirection: "row", justifyContent: "space-evenly", paddingHorizontal: 12, paddingTop: 8, gap: 4 },
  windowPane: { flex: 1, height: 20, borderRadius: 2, borderWidth: 1 },
  panoramicCol: { flex: 1, height: "100%", padding: 4 },
  glassPane: { flex: 1, borderRadius: 2, borderWidth: 1 },
  slat: { width: "100%", position: "relative" },
  slatHighlight: { position: "absolute", top: 0, left: 0, right: 0, height: "40%" },
  slidingHalf: { flex: 1, height: "100%", position: "relative", padding: 8 },
  slidingWindow: { height: "40%", borderRadius: 2, borderWidth: 1, marginTop: 8 },
  trackLeft: { position: "absolute", top: 0, bottom: 0, left: 0, width: 4 },
  shadow: { height: 8, borderRadius: 4, marginTop: 4, alignSelf: "center", opacity: 0.6 },
});
