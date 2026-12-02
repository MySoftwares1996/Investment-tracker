import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Calc from '../calc';
import { CATEGORIES } from '../categories';
import { useTheme, toneColor } from '../theme';
import { useStore, valuate } from '../store';
import { fmtDate, isoDate, money, signed, today } from '../format';
import { Badge, Button } from './ui';

const DEFAULTS = {
  stocks: { exchange: 'NSE' },
  metals: { metal: 'Gold', purity: '22K (916)', form: 'Jewellery' },
  epf: { rate: '8.25', status: 'Active', asOn: today() },
  others: { type: 'PPF' },
};

function toDraft(cat, item) {
  const d = {};
  cat.fields.forEach((f) => {
    const v = item[f.key];
    if (v !== undefined && v !== null) d[f.key] = String(v);
  });
  return d;
}

function fromDraft(cat, draft) {
  const data = {};
  cat.fields.forEach((f) => {
    const v = (draft[f.key] || '').trim();
    if (v !== '') data[f.key] = f.type === 'number' ? Calc.num(v) : v;
  });
  return data;
}

function SelectPicker({ visible, title, options, value, onPick, onClose, allowEmpty }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const data = allowEmpty ? ['', ...options] : options;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + 8 }]} onPress={() => {}}>
          <Text style={[styles.sheetTitle, { color: t.text, borderColor: t.line }]}>{title}</Text>
          <FlatList
            data={data}
            keyExtractor={(o) => o || '__none'}
            renderItem={({ item: o }) => (
              <Pressable onPress={() => onPick(o)} style={({ pressed }) => [styles.option, { borderColor: t.line, backgroundColor: pressed ? t.surface2 : 'transparent' }]}>
                <Text style={{ color: o ? t.text : t.muted, fontSize: 16, flex: 1 }}>{o || '— None —'}</Text>
                {o === value ? <Text style={{ color: t.accent, fontSize: 16, fontWeight: '700' }}>✓</Text> : null}
              </Pressable>
            )}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Field({ f, value, onChange, onOpenSelect }) {
  const t = useTheme();
  const inputStyle = [styles.input, { color: t.text, borderColor: t.line, backgroundColor: t.surface }];
  let control;
  if (f.type === 'select') {
    control = (
      <Pressable onPress={() => onOpenSelect(f)} style={[inputStyle, styles.selectBox]} accessibilityRole="button" accessibilityLabel={f.label}>
        <Text style={{ color: value ? t.text : t.muted, fontSize: 16, flex: 1 }} numberOfLines={1}>{value || 'Select…'}</Text>
        <Text style={{ color: t.muted }}>▾</Text>
      </Pressable>
    );
  } else if (f.type === 'date') {
    const open = () => {
      const current = Calc.toDate(value) || new Date();
      if (Platform.OS === 'android') {
        DateTimePickerAndroid.open({
          value: current,
          mode: 'date',
          onValueChange: (_e, date) => { if (date) onChange(isoDate(date)); },
        });
      }
    };
    control = Platform.OS === 'android' ? (
      <View style={styles.dateRow}>
        <Pressable onPress={open} style={[inputStyle, styles.selectBox, { flex: 1 }]} accessibilityRole="button" accessibilityLabel={f.label}>
          <Text style={{ color: value ? t.text : t.muted, fontSize: 16, flex: 1 }}>{value ? fmtDate(value) : 'Pick a date'}</Text>
          <Text style={{ color: t.muted }}>📅</Text>
        </Pressable>
        {value ? <Pressable onPress={() => onChange('')} style={styles.clearBtn} accessibilityLabel={`Clear ${f.label}`}><Text style={{ color: t.muted, fontSize: 18 }}>✕</Text></Pressable> : null}
      </View>
    ) : (
      <TextInput style={inputStyle} value={value || ''} onChangeText={onChange} placeholder="YYYY-MM-DD" placeholderTextColor={t.muted} />
    );
  } else {
    control = (
      <TextInput
        style={[inputStyle, f.type === 'textarea' && { minHeight: 72, textAlignVertical: 'top' }]}
        value={value || ''}
        onChangeText={onChange}
        keyboardType={f.type === 'number' ? 'decimal-pad' : 'default'}
        autoCapitalize={f.type === 'number' ? 'none' : 'sentences'}
        multiline={f.type === 'textarea'}
        placeholder={f.placeholder || ''}
        placeholderTextColor={t.muted}
        accessibilityLabel={f.label}
      />
    );
  }
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: t.text }]}>{f.label}{f.required ? <Text style={{ color: t.neg }}> *</Text> : null}</Text>
      {control}
      {f.hint ? <Text style={{ color: t.muted, fontSize: 12, marginTop: 3 }}>{f.hint}</Text> : null}
    </View>
  );
}

/**
 * Add / edit form for a holding.
 * target: { catId, id?, prefill? } or null when closed.
 */
export default function HoldingForm({ target, onClose }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { state, saveItem, deleteItem } = useStore();
  const cat = target ? CATEGORIES.find((c) => c.id === target.catId) : null;
  const [draft, setDraft] = useState({});
  const [picker, setPicker] = useState(null);

  useEffect(() => {
    if (!target || !cat) return;
    const existing = target.id ? state.holdings[cat.id].find((x) => x.id === target.id) : null;
    setDraft(toDraft(cat, existing || target.prefill || DEFAULTS[cat.id] || {}));
    // Only reset when a new target opens, not on every state change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const preview = useMemo(() => (cat ? valuate(state, cat.id, fromDraft(cat, draft)) : null), [cat, draft, state]);

  if (!target || !cat) return null;

  const set = (key, v) => setDraft((d) => ({ ...d, [key]: v }));

  const save = () => {
    const missing = cat.fields.filter((f) => f.required && !(draft[f.key] || '').trim());
    if (missing.length) {
      Alert.alert('Missing details', 'Please fill in: ' + missing.map((f) => f.label).join(', '));
      return;
    }
    const bad = cat.fields.filter((f) => f.type === 'number' && (draft[f.key] || '').trim() && !Calc.has(draft[f.key]));
    if (bad.length) {
      Alert.alert('Check numbers', 'These need to be numbers: ' + bad.map((f) => f.label).join(', '));
      return;
    }
    saveItem(cat.id, fromDraft(cat, draft), target.id);
    onClose();
  };

  const remove = () => {
    const name = draft[cat.titleKey] || cat.singular;
    Alert.alert('Delete holding', `Delete "${name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { deleteItem(cat.id, target.id); onClose(); } },
    ]);
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.head, { paddingTop: insets.top + 10, borderColor: t.line, backgroundColor: t.surface }]}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}><Text style={{ color: t.muted, fontSize: 20 }}>✕</Text></Pressable>
          <Text style={[styles.title, { color: t.text }]} numberOfLines={1}>{target.id ? 'Edit' : 'Add'} {cat.singular}</Text>
          <Pressable onPress={save} accessibilityRole="button" accessibilityLabel="Save" hitSlop={10}><Text style={{ color: t.accent, fontSize: 16, fontWeight: '700' }}>Save</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
          {cat.fields.map((f) => (
            <Field key={f.key} f={f} value={draft[f.key]} onChange={(v) => set(f.key, v)} onOpenSelect={setPicker} />
          ))}
        </ScrollView>
        {preview ? (
          <View style={[styles.preview, { backgroundColor: t.surface2, borderColor: t.line }]}>
            <Text style={{ color: t.text, fontSize: 13 }}>
              Invested <Text style={{ fontWeight: '700' }}>{money(preview.invested)}</Text>  ·  Current <Text style={{ fontWeight: '700' }}>{money(preview.current)}</Text>
              {'  ·  '}<Text style={{ color: toneColor(t, preview.gain), fontWeight: '700' }}>{signed(preview.gain)}</Text>
            </Text>
            {preview.estimated ? <Badge label="est." /> : null}
          </View>
        ) : null}
        <View style={[styles.foot, { paddingBottom: insets.bottom + 12, borderColor: t.line, backgroundColor: t.surface }]}>
          {target.id ? <Button title="Delete" variant="danger" onPress={remove} /> : null}
          <View style={{ flex: 1 }} />
          <Button title="Cancel" onPress={onClose} style={{ marginRight: 8 }} />
          <Button title="Save" variant="primary" onPress={save} style={{ minWidth: 96 }} />
        </View>
      </KeyboardAvoidingView>
      <SelectPicker
        visible={!!picker}
        title={picker ? picker.label : ''}
        options={picker ? picker.options : []}
        value={picker ? draft[picker.key] : ''}
        allowEmpty={picker && !picker.required}
        onClose={() => setPicker(null)}
        onPick={(o) => { set(picker.key, o); setPicker(null); }}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: 1 },
  title: { fontSize: 18, fontWeight: '700', flex: 1, textAlign: 'center', marginHorizontal: 12, textTransform: 'capitalize' },
  field: { marginBottom: 14 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 46 },
  selectBox: { flexDirection: 'row', alignItems: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center' },
  clearBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  preview: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, flexWrap: 'wrap' },
  foot: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1 },
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, maxHeight: '75%' },
  sheetTitle: { fontSize: 16, fontWeight: '700', padding: 16, borderBottomWidth: 1 },
  option: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
