import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORIES } from '../categories';
import { useTheme } from '../theme';
import TabIcon from './TabIcon';

export const TABS = [
  { id: 'dashboard', label: 'Dashboard', tab: 'Home', icon: 'dashboard', colorKey: 'accent' },
  ...CATEGORIES.map((c) => ({ id: c.id, label: c.label, tab: c.tab, icon: c.icon, colorKey: c.colorKey })),
];

/** True while the on-screen keyboard is open. */
export function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return visible;
}

/** Bottom navigation: Home plus one tab per asset class, all one tap away. */
export default function BottomTabBar({ tab, onChange }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  // Typing in a search box or price field: give the space back.
  if (keyboard) return null;
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { backgroundColor: t.surface, borderColor: t.line, paddingBottom: insets.bottom + 4 }]}
    >
      {TABS.map((x) => {
        const active = x.id === tab;
        const color = t[x.colorKey];
        return (
          <Pressable
            key={x.id}
            onPress={() => onChange(x.id)}
            accessibilityRole="tab"
            accessibilityLabel={x.label}
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.item, { opacity: pressed ? 0.6 : 1 }]}
          >
            <View style={[styles.pill, { backgroundColor: active ? `${color}26` : 'transparent' }]}>
              <TabIcon name={x.icon} color={active ? color : t.muted} size={22} />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.label, { color: active ? t.text : t.muted, fontWeight: active ? '700' : '500' }]}
            >
              {x.tab}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 6, paddingHorizontal: 2 },
  item: { flex: 1, alignItems: 'center', minWidth: 0 },
  pill: { width: 44, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  label: { fontSize: 10, maxWidth: '100%', paddingHorizontal: 1 },
});
