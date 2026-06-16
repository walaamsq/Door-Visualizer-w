import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Dimensions,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors } from "@/hooks/useColors";
import { useApp } from "@/context/AppContext";

const { width, height } = Dimensions.get("window");

export default function WelcomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { resetFlow } = useApp();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const btnAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(fadeAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(slideAnim, { toValue: 0, duration: 900, useNativeDriver: true }),
        Animated.spring(scaleAnim, { toValue: 1, friction: 8, useNativeDriver: true }),
      ]),
      Animated.timing(btnAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]).start();
  }, []);

  const handleStart = () => {
    resetFlow();
    router.push("/upload");
  };

  return (
    <View style={styles.container}>
      {/* Background hero image */}
      <Image
        source={require("../../assets/images/hero_door.png")}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
      />

      {/* Dark gradient overlay */}
      <LinearGradient
        colors={["rgba(27,27,27,0.3)", "rgba(27,27,27,0.85)", "#1B1B1B"]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Content */}
      <View
        style={[
          styles.content,
          { paddingBottom: insets.bottom + 40, paddingTop: insets.top + 20 },
        ]}
      >
        {/* Logo area */}
        <Animated.View
          style={[styles.logoArea, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}
        >
          <View style={[styles.badge, { borderColor: colors.copper }]}>
            <Text style={[styles.badgeText, { color: colors.copper }]}>
              مصنع البراك للأبواب الأوتوماتيكية
            </Text>
          </View>
        </Animated.View>

        {/* Main content at bottom */}
        <View style={styles.bottomContent}>
          <Animated.View
            style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}
          >
            {/* App name */}
            <Text style={[styles.appName, { color: colors.copper }]}>InSite</Text>

            {/* Main tagline */}
            <Text style={[styles.tagline, { color: "#FFFFFF" }]}>
              عاين بابك{"\n"}قبل تركيبه
            </Text>

            <Text style={[styles.subtitle, { color: colors.cream }]}>
              شاهد كيف سيبدو باب البراك الأوتوماتيكي{"\n"}على منزلك قبل اتخاذ قرار الشراء
            </Text>

            {/* Feature pills */}
            <View style={styles.pills}>
              {["تحليل ذكي بالذكاء الاصطناعي", "تصور واقعي", "توصيات احترافية"].map(
                (f) => (
                  <View
                    key={f}
                    style={[styles.pill, { backgroundColor: "rgba(167,124,82,0.2)", borderColor: colors.copper }]}
                  >
                    <Text style={[styles.pillText, { color: colors.cream }]}>{f}</Text>
                  </View>
                )
              )}
            </View>
          </Animated.View>

          {/* CTA Button */}
          <Animated.View style={{ opacity: btnAnim, marginTop: 32 }}>
            <TouchableOpacity
              style={[styles.ctaBtn, { backgroundColor: colors.copper }]}
              onPress={handleStart}
              activeOpacity={0.85}
            >
              <Text style={styles.ctaBtnText}>ابدأ الآن</Text>
            </TouchableOpacity>

            <Text style={[styles.disclaimer, { color: colors.mutedForeground }]}>
              مجاني تماماً — لا تسجيل مطلوب
            </Text>
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#1B1B1B",
  },
  content: {
    flex: 1,
    paddingHorizontal: 28,
    justifyContent: "space-between",
  },
  logoArea: {
    alignItems: "flex-end",
  },
  badge: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: "600",
    textAlign: "right",
    writingDirection: "rtl",
  },
  bottomContent: {
    gap: 0,
  },
  appName: {
    fontSize: 42,
    fontWeight: "800",
    textAlign: "right",
    letterSpacing: 2,
    marginBottom: 8,
  },
  tagline: {
    fontSize: 38,
    fontWeight: "700",
    textAlign: "right",
    lineHeight: 50,
    marginBottom: 16,
    writingDirection: "rtl",
  },
  subtitle: {
    fontSize: 15,
    textAlign: "right",
    lineHeight: 24,
    writingDirection: "rtl",
    marginBottom: 24,
  },
  pills: {
    flexDirection: "row-reverse",
    flexWrap: "wrap",
    gap: 8,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  pillText: {
    fontSize: 11,
    fontWeight: "500",
  },
  ctaBtn: {
    paddingVertical: 18,
    borderRadius: 16,
    alignItems: "center",
  },
  ctaBtnText: {
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  disclaimer: {
    textAlign: "center",
    fontSize: 12,
    marginTop: 12,
  },
});
