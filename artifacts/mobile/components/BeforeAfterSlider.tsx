import React, { useRef, useState } from "react";
import {
  Animated,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useColors } from "@/hooks/useColors";

interface BeforeAfterSliderProps {
  beforeUri: string;
  afterUri?: string;
  afterBase64?: string;
  width: number;
  height: number;
}

export function BeforeAfterSlider({
  beforeUri,
  afterUri,
  afterBase64,
  width,
  height,
}: BeforeAfterSliderProps) {
  const colors = useColors();
  const [sliderX, setSliderX] = useState(width / 2);
  const startXRef = useRef(width / 2);

  const afterSource = afterBase64
    ? { uri: `data:image/jpeg;base64,${afterBase64}` }
    : afterUri
    ? { uri: afterUri }
    : null;

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      startXRef.current = sliderX;
    },
    onPanResponderMove: (_, gesture) => {
      const newX = Math.max(4, Math.min(width - 4, startXRef.current + gesture.dx));
      setSliderX(newX);
    },
    onPanResponderRelease: (_, gesture) => {
      const newX = Math.max(4, Math.min(width - 4, startXRef.current + gesture.dx));
      setSliderX(newX);
    },
  });

  return (
    <View style={{ width, height, borderRadius: 16, overflow: "hidden" }}>
      {/* Before image - full */}
      <Image
        source={{ uri: beforeUri }}
        style={[StyleSheet.absoluteFill, { width, height }]}
        resizeMode="cover"
      />

      {/* After image - clipped */}
      {afterSource && (
        <View
          style={[
            StyleSheet.absoluteFill,
            { width: sliderX, overflow: "hidden" },
          ]}
        >
          <Image
            source={afterSource}
            style={{ width, height }}
            resizeMode="cover"
          />
        </View>
      )}

      {/* Divider line */}
      <View
        {...panResponder.panHandlers}
        style={[styles.divider, { left: sliderX - 20 }]}
      >
        <View style={[styles.line, { backgroundColor: colors.copper }]} />
        <View style={[styles.handle, { backgroundColor: colors.copper }]}>
          <Text style={styles.handleText}>⟺</Text>
        </View>
        <View style={[styles.line, { backgroundColor: colors.copper }]} />
      </View>

      {/* Labels */}
      <View style={styles.labelBefore}>
        <Text style={[styles.label, { backgroundColor: colors.dark }]}>قبل</Text>
      </View>
      {afterSource && (
        <View style={styles.labelAfter}>
          <Text style={[styles.label, { backgroundColor: colors.copper }]}>بعد</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  divider: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 40,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  line: {
    flex: 1,
    width: 2,
  },
  handle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 6,
  },
  handleText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "bold",
  },
  labelBefore: {
    position: "absolute",
    bottom: 12,
    right: 12,
  },
  labelAfter: {
    position: "absolute",
    bottom: 12,
    left: 12,
  },
  label: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: "hidden",
  },
});
