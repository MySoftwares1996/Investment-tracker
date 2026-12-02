import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORIES } from '../categories';
import { useTheme } from '../theme';
import TabIcon from './TabIcon';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The one "+" chooser: add any kind of holding, or import stocks from a screenshot. */
export default function AddMenu({ visible, currentCat, onClose, onAdd, onImport }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  // The tab you are on comes first.
  const cats = [...CATEGORIES].sort((a, b) => (b.id === currentCat) - (a.id === currentCat));
  const Row = ({ icon, color, title, hint, onPress, label }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label || title}
      onPress={() => { onClose(); setTimeout(onPress, 250); }}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? t.surface2 : 'transparent', borderColor: t.line }]}
    >
      <View style={[styles.icon, { backgroundColor: `${color}26` }]}><TabIcon name={icon} color={color} size={22} /></View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{title}</Text>
        {hint ? <Text style={{ color: t.muted, fontSize: 12, marginTop: 1 }}>{hint}</Text> : null}
      </View>
    </Pressable>
  );
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + 8 }]} onPress={() => {}}>
          <View style={[styles.grabber, { backgroundColor: t.line }]} />
          <Text style={[styles.title, { color: t.text }]}>Add</Text>
          {cats.map((c) => (
            <Row key={c.id} icon={c.icon} color={t[c.colorKey]} title={c.id === 'others' ? 'Other investment' : cap(c.singular)} label={`Add ${c.singular}`}
              hint={c.id === currentCat ? 'Current tab' : c.id === 'others' ? 'PPF, NPS, FD, RD, bonds, crypto, cash…' : undefined} onPress={() => onAdd(c.id)} />
          ))}
          <Row icon="stocks" color={t.accent} title="Import stocks from screenshot"
            hint="Read a broker's Holding details page on this phone" onPress={onImport} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingTop: 8 },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 6 },
  title: { fontSize: 18, fontWeight: '800', paddingHorizontal: 20, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 14 },
});
