import React, { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { useColors } from "@/hooks/useColors";

interface LoadingOverlayProps {
  visible: boolean;
  message?: string;
  subMessage?: string;
}

export function LoadingOverlay({
  visible,
  message = "جاري المعالجة...",
  subMessage,
}: LoadingOverlayProps) {
  const colors = useColors();
  const pulseAnim = useRef(new Animated.Value(0.3)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
      ])
    );

    const rotate = Animated.loop(
      Animated.timing(rotateAnim, { toValue: 1, duration: 2000, useNativeDriver: true })
    );

    pulse.start();
    rotate.start();

    return () => {
      pulse.stop();
      rotate.stop();
    };
  }, [visible]);

  if (!visible) return null;

  const spin = rotateAnim.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });

  return (
    <View style={[styles.overlay, { backgroundColor: "rgba(27,27,27,0.92)" }]}>
      <View style={styles.content}>
        <Animated.View
          style={[
            styles.spinner,
            { borderTopColor: colors.copper, transform: [{ rotate: spin }] },
          ]}
        />
        <Animated.Text
          style={[styles.message, { color: colors.cream, opacity: pulseAnim }]}
        >
          {message}
        </Animated.Text>
        {subMessage ? (
          <Text style={[styles.subMessage, { color: colors.mutedForeground }]}>
            {subMessage}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 999,
  },
  content: {
    alignItems: "center",
    gap: 20,
  },
  spinner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 3,
    borderColor: "rgba(167,124,82,0.3)",
  },
  message: {
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
    writingDirection: "rtl",
  },
  subMessage: {
    fontSize: 13,
    textAlign: "center",
    maxWidth: 240,
    writingDirection: "rtl",
  },
});
