import React from "react";
import { StyleSheet, StyleProp, View, ViewStyle } from "react-native";
import { useColors } from "@/hooks/useColors";

interface PremiumCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  dark?: boolean;
}

export function PremiumCard({ children, style, dark = false }: PremiumCardProps) {
  const colors = useColors();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: dark ? colors.cardDark : colors.card,
          borderColor: dark ? "#333" : colors.border,
          shadowColor: colors.dark,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
});
