import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../theme';

export function Card({ style, children }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }, style]}>{children}</View>;
}

export function H3({ children, style }) {
  const t = useTheme();
  return <Text style={[styles.h3, { color: t.text }, style]}>{children}</Text>;
}

export function Muted({ children, style, numberOfLines }) {
  const t = useTheme();
  return <Text numberOfLines={numberOfLines} style={[{ color: t.muted, fontSize: 13 }, style]}>{children}</Text>;
}

export function Dot({ color, size = 9 }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, marginRight: 8 }} />;
}

export function Button({ title, onPress, variant = 'default', style, disabled, accessibilityLabel }) {
  const t = useTheme();
  const v = {
    primary: { bg: t.accent, border: t.accent, fg: t.accentInk },
    danger: { bg: 'transparent', border: t.neg, fg: t.neg },
    ghost: { bg: 'transparent', border: 'transparent', fg: t.text },
    default: { bg: t.surface, border: t.line, fg: t.text },
  }[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      style={({ pressed }) => [styles.btn, { backgroundColor: v.bg, borderColor: v.border, opacity: disabled ? 0.5 : pressed ? 0.75 : 1 }, style]}
    >
      <Text style={[styles.btnText, { color: v.fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={[styles.chip, { borderColor: active ? t.accent : t.line, backgroundColor: active ? t.accentSoft : t.surface }]}
    >
      <Text style={{ color: active ? t.accent : t.muted, fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label }) {
  const t = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: t.accentSoft }]}>
      <Text style={{ color: t.accent, fontSize: 10, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function Kpi({ label, value, sub, valueColor, subColor, feature, style }) {
  const t = useTheme();
  const fg = feature ? t.accentInk : t.text;
  return (
    <View style={[styles.kpi, { backgroundColor: feature ? t.accent : t.surface, borderColor: feature ? t.accent : t.line }, style]}>
      <Text style={[styles.kpiLabel, { color: feature ? fg : t.muted, opacity: feature ? 0.85 : 1 }]}>{label}</Text>
      <Text style={[styles.kpiValue, { color: valueColor || fg }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {sub ? <Text style={{ color: subColor || (feature ? fg : t.muted), opacity: feature ? 0.85 : 1, fontSize: 12 }} numberOfLines={1}>{sub}</Text> : null}
    </View>
  );
}

/** Ring chart. parts: [{ label, value, color }] */
export function Donut({ parts, total, centerLabel, centerValue, size = 170 }) {
  const t = useTheme();
  const r = 70;
  const C = 2 * Math.PI * r;
  const visible = parts.filter((p) => p.value > 0);
  let offset = 0;
  return (
    <Svg width={size} height={size} viewBox="0 0 180 180" accessibilityLabel="Asset allocation chart">
      <G rotation={-90} origin="90, 90">
        {total > 0 ? visible.map((p) => {
          const len = (p.value / total) * C;
          const gap = visible.length > 1 ? Math.min(2, len / 2) : 0;
          const el = (
            <Circle key={p.label} r={r} cx={90} cy={90} fill="none" stroke={p.color} strokeWidth={26}
              strokeDasharray={`${Math.max(len - gap, 0)} ${C}`} strokeDashoffset={-offset} />
          );
          offset += len;
          return el;
        }) : <Circle r={r} cx={90} cy={90} fill="none" stroke={t.line} strokeWidth={26} />}
      </G>
      <SvgText x={90} y={84} textAnchor="middle" fill={t.muted} fontSize={11}>{centerLabel}</SvgText>
      <SvgText x={90} y={106} textAnchor="middle" fill={t.text} fontSize={17} fontWeight="700">{centerValue}</SvgText>
    </Svg>
  );
}

/** Bottom action bar docked above the system navigation. */
export function Dock({ children }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: insets.bottom + 10, backgroundColor: t.bg, borderTopWidth: 1, borderColor: t.line }}>
      {children}
    </View>
  );
}

export function Row({ children, style }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;
}

export const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 16, marginBottom: 12 },
  h3: { fontSize: 16, fontWeight: '700', marginBottom: 10 },
  btn: { borderWidth: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  btnText: { fontSize: 15, fontWeight: '600' },
  chip: { borderWidth: 1, borderRadius: 99, paddingVertical: 6, paddingHorizontal: 12, marginRight: 8 },
  badge: { borderRadius: 99, paddingHorizontal: 6, paddingVertical: 1, marginLeft: 6 },
  kpi: { borderWidth: 1, borderRadius: 14, padding: 14, flexGrow: 1, flexBasis: '45%', margin: 4, minWidth: 140 },
  kpiLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.5, textTransform: 'uppercase' },
  kpiValue: { fontSize: 22, fontWeight: '800', marginVertical: 2 },
});
