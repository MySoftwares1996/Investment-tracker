import { useEffect, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import TabIcon from './TabIcon';

/** The five bottom tabs. Property, EPFO and other investments live under More. */
export const TABS = [
  { id: 'home', label: 'Home', icon: 'dashboard' },
  { id: 'stocks', label: 'Stocks', icon: 'stocks' },
  { id: 'funds', label: 'Funds', icon: 'funds' },
  { id: 'gold', label: 'Gold', icon: 'gold' },
  { id: 'more', label: 'More', icon: 'others' },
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

export default function BottomTabBar({ tab, onChange }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardVisible();
  if (keyboard) return null;
  return (
    <View accessibilityRole="tablist" style={[styles.bar, { backgroundColor: t.bar, borderColor: t.line, paddingBottom: insets.bottom + 2 }]}>
      {TABS.map((x) => {
        const active = x.id === tab;
        const color = active ? t.accent : t.muted;
        return (
          <Pressable
            key={x.id}
            onPress={() => onChange(x.id)}
            accessibilityRole="tab"
            accessibilityLabel={x.label}
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.item, { opacity: pressed ? 0.5 : 1 }]}
          >
            <TabIcon name={x.icon} color={color} size={25} />
            <Text style={{ color, fontSize: 10.5, fontWeight: active ? '700' : '500', marginTop: 2 }}>{x.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 7 },
  item: { flex: 1, alignItems: 'center', minWidth: 0 },
});
