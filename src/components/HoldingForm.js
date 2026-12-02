import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Calc from '../calc';
import { CATEGORIES } from '../categories';
import { useTheme, toneColor } from '../theme';
import { useStore, valuate } from '../store';
import { fmtDate, isoDate, money, number, signed, today } from '../format';
import { Badge, Button } from './ui';

const DEFAULTS = {
  stocks: { exchange: 'NSE' },
  metals: { metal: 'Gold', purity: '22K (916)', form: 'Jewellery' },
  epf: { rate: '8.25', status: 'Active', asOn: today() },
  others: { type: 'PPF' },
};

// ----------------------------------------------------------- draft <-> item --

function toDraft(cat, item) {
  const d = {};
  cat.fields.forEach((f) => {
    const v = item[f.key];
    if (f.type === 'lots') {
      d.lots = (Array.isArray(v) ? v : []).map((l) => ({
        qty: l.qty === undefined || l.qty === null ? '' : String(l.qty),
        price: l.price === undefined || l.price === null ? '' : String(l.price),
        date: l.date || '',
      }));
    } else if (v !== undefined && v !== null) d[f.key] = String(v);
  });
  return d;
}

/** Rows of the purchase list that are complete. */
function validLots(draft) {
  return (draft.lots || [])
    .map((l) => ({ qty: Calc.num(l.qty), price: Calc.num(l.price), date: (l.date || '').trim() }))
    .filter((l) => l.qty > 0 && l.price > 0);
}

/** Rows that were started but are missing a quantity or a price. */
function incompleteLots(draft) {
  return (draft.lots || []).filter((l) => {
    const started = (l.qty || '').trim() !== '' || (l.price || '').trim() !== '';
    return started && !(Calc.num(l.qty) > 0 && Calc.num(l.price) > 0);
  });
}

function fromDraft(cat, draft) {
  const data = {};
  cat.fields.forEach((f) => {
    if (f.type === 'lots') return;
    const v = (draft[f.key] || '').trim();
    if (v !== '') data[f.key] = f.type === 'number' ? Calc.num(v) : v;
  });
  if (cat.fields.some((f) => f.type === 'lots')) {
    const lots = validLots(draft);
    if (lots.length) {
      data.lots = lots.map((l) => (l.date ? l : { qty: l.qty, price: l.price }));
      // Quantity and average price always follow the purchase list.
      const t = Calc.lotTotals(lots);
      data.qty = t.qty;
      data.avgPrice = t.avgPrice;
      const dates = lots.map((l) => l.date).filter((d) => Calc.toDate(d)).sort();
      if (!data.buyDate && dates.length) data.buyDate = dates[0];
    }
  }
  return data;
}

// ------------------------------------------------------------------ pickers --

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

/** Native date picker on Android; a typed YYYY-MM-DD box elsewhere. */
function DatePickButton({ value, onChange, label, style }) {
  const t = useTheme();
  const box = [styles.input, { color: t.text, borderColor: t.line, backgroundColor: t.surface }];
  if (Platform.OS !== 'android') {
    return <TextInput style={[...box, style]} value={value || ''} onChangeText={onChange} placeholder="YYYY-MM-DD" placeholderTextColor={t.muted} accessibilityLabel={label} />;
  }
  const open = () => {
    DateTimePickerAndroid.open({
      value: Calc.toDate(value) || new Date(),
      mode: 'date',
      onValueChange: (_e, date) => { if (date) onChange(isoDate(date)); },
    });
  };
  return (
    <View style={[styles.dateRow, style]}>
      <Pressable onPress={open} style={[...box, styles.selectBox, { flex: 1 }]} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={{ color: value ? t.text : t.muted, fontSize: 16, flex: 1 }}>{value ? fmtDate(value) : 'Pick a date'}</Text>
        <Text style={{ color: t.muted }}>📅</Text>
      </Pressable>
      {value ? (
        <Pressable onPress={() => onChange('')} style={styles.clearBtn} accessibilityRole="button" accessibilityLabel={`Clear ${label}`}>
          <Text style={{ color: t.muted, fontSize: 18 }}>✕</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------- fields --

function Field({ f, value, onChange, onOpenSelect, locked }) {
  const t = useTheme();
  const inputStyle = [styles.input, { color: t.text, borderColor: t.line, backgroundColor: t.surface }];
  let control;
  if (locked !== undefined) {
    control = (
      <View style={[inputStyle, { backgroundColor: t.surface2 }]} accessibilityLabel={`${f.label}: ${locked}`}>
        <Text style={{ color: t.text, fontSize: 16 }}>{locked}</Text>
      </View>
    );
  } else if (f.type === 'select') {
    control = (
      <Pressable onPress={() => onOpenSelect(f)} style={[inputStyle, styles.selectBox]} accessibilityRole="button" accessibilityLabel={f.label}>
        <Text style={{ color: value ? t.text : t.muted, fontSize: 16, flex: 1 }} numberOfLines={1}>{value || 'Select…'}</Text>
        <Text style={{ color: t.muted }}>▾</Text>
      </Pressable>
    );
  } else if (f.type === 'date') {
    control = <DatePickButton value={value} onChange={onChange} label={f.label} />;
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
      <Text style={[styles.label, { color: t.text }]}>{f.label}{f.required && locked === undefined ? <Text style={{ color: t.neg }}> *</Text> : null}</Text>
      {control}
      {locked !== undefined ? <Text style={{ color: t.muted, fontSize: 12, marginTop: 3 }}>Worked out from the purchase history below</Text>
        : f.hint ? <Text style={{ color: t.muted, fontSize: 12, marginTop: 3 }}>{f.hint}</Text> : null}
    </View>
  );
}

function LotsEditor({ f, lots, onChange }) {
  const t = useTheme();
  const valid = validLots({ lots });
  const totals = Calc.lotTotals(valid);
  const update = (i, patch) => onChange(lots.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  const input = [styles.input, styles.lotInput, { color: t.text, borderColor: t.line, backgroundColor: t.surface }];
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: t.text }]}>{f.label}</Text>
      {lots.map((l, i) => (
        <View key={i} style={[styles.lot, { borderColor: t.line, backgroundColor: t.surface2 }]}>
          <View style={styles.lotTop}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.lotLabel}>Quantity</Text>
              <TextInput style={input} value={l.qty} onChangeText={(v) => update(i, { qty: v })} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={t.muted} accessibilityLabel={`Purchase ${i + 1} quantity`} />
            </View>
            <View style={{ flex: 1.3, marginRight: 8 }}>
              <Text style={styles.lotLabel}>Price per share (₹)</Text>
              <TextInput style={input} value={l.price} onChangeText={(v) => update(i, { price: v })} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={t.muted} accessibilityLabel={`Purchase ${i + 1} price`} />
            </View>
            <Pressable onPress={() => onChange(lots.filter((_, k) => k !== i))} accessibilityRole="button" accessibilityLabel={`Remove purchase ${i + 1}`} hitSlop={8} style={styles.lotRemove}>
              <Text style={{ color: t.neg, fontSize: 18 }}>✕</Text>
            </Pressable>
          </View>
          <Text style={[styles.lotLabel, { marginTop: 8 }]}>Date</Text>
          <DatePickButton value={l.date} onChange={(d) => update(i, { date: d })} label={`Purchase ${i + 1} date`} />
        </View>
      ))}
      <Button title="+ Add purchase" onPress={() => onChange([...lots, { qty: '', price: '', date: '' }])} style={{ marginTop: 2 }} />
      {valid.length ? (
        <Text style={{ color: t.text, fontSize: 13, marginTop: 8 }}>
          <Text style={{ fontWeight: '700' }}>{number(totals.qty)} shares</Text> · average {money(totals.avgPrice, true)} · cost {money(totals.qty * totals.avgPrice, true)}
        </Text>
      ) : null}
      {f.hint ? <Text style={{ color: t.muted, fontSize: 12, marginTop: 3 }}>{f.hint}</Text> : null}
    </View>
  );
}

/** Shown when the form was prefilled from a screenshot: what was checked and what to verify. */
function ImportBanner({ info }) {
  const t = useTheme();
  const [showRaw, setShowRaw] = useState(false);
  const failed = info.checks.filter((c) => !c.ok);
  const passed = info.checks.filter((c) => c.ok);
  const verified = info.confidence === 'verified';
  const color = verified ? t.pos : t.warn;
  const failedText = new Set(failed.map((c) => c.text));
  const notes = info.warnings.filter((w) => !failedText.has(w));
  const headline = verified
    ? `✓ All ${passed.length} accuracy checks passed`
    : failed.length
      ? `⚠ ${failed.length} of ${info.checks.length} accuracy checks failed. Compare with your screenshot`
      : '⚠ Too few figures to cross-check. Compare with your screenshot';
  return (
    <View style={[styles.banner, { borderColor: color, backgroundColor: t.surface }]}>
      <Text style={{ color: t.text, fontSize: 15, fontWeight: '700' }}>
        {info.updating ? 'Updating from screenshot' : 'Read from screenshot'}{info.total > 1 ? `  (${info.index} of ${info.total})` : ''}
      </Text>
      <Text style={{ color, fontWeight: '700', marginTop: 4 }}>{headline}</Text>
      {failed.map((c) => <Text key={c.id} style={{ color: t.warn, fontSize: 13, marginTop: 4 }}>⚠ {c.text}</Text>)}
      {notes.map((w, i) => <Text key={i} style={{ color: t.muted, fontSize: 13, marginTop: 4 }}>• {w}</Text>)}
      {passed.map((c) => <Text key={c.id} style={{ color: t.muted, fontSize: 12, marginTop: 3 }}>✓ {c.text}</Text>)}
      {info.rows && info.rows.length ? (
        <Pressable onPress={() => setShowRaw((v) => !v)} accessibilityRole="button" style={{ marginTop: 8 }}>
          <Text style={{ color: t.accent, fontSize: 12, fontWeight: '700' }}>{showRaw ? 'Hide' : 'Show'} text the phone read ▾</Text>
        </Pressable>
      ) : null}
      {showRaw ? (
        <View style={{ backgroundColor: t.surface2, borderRadius: 8, padding: 8, marginTop: 6 }}>
          {info.rows.map((r, i) => <Text key={i} selectable style={{ color: t.text, fontSize: 11, fontFamily: Platform.OS === 'android' ? 'monospace' : 'Menlo' }}>{r}</Text>)}
        </View>
      ) : null}
      <Text style={{ color: t.muted, fontSize: 12, marginTop: 8 }}>
        Review the values below, then tap Save.{info.total > 1 ? ' Cancel skips to the next screenshot.' : ''}
      </Text>
    </View>
  );
}

/**
 * Add / edit form for a holding.
 * target: { catId, id?, prefill?, import? } or null when closed.
 */
export default function HoldingForm({ target, onClose }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { state, saveItem, deleteItem } = useStore();
  const cat = target ? CATEGORIES.find((c) => c.id === target.catId) : null;
  const [draft, setDraft] = useState({});
  const [picker, setPicker] = useState(null);
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    if (!target || !cat) return;
    const existing = target.id ? state.holdings[cat.id].find((x) => x.id === target.id) : null;
    const base = existing ? { ...existing, ...(target.prefill || {}) } : { ...(DEFAULTS[cat.id] || {}), ...(target.prefill || {}) };
    setDraft(toDraft(cat, base));
    // Start simple: only the essentials, unless this came from a screenshot or has purchase history.
    setShowMore(!!target.import || (Array.isArray(base.lots) && base.lots.length > 0));
    // Only reset when a new target opens, not on every state change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  const preview = useMemo(() => (cat ? valuate(state, cat.id, fromDraft(cat, draft)) : null), [cat, draft, state]);
  const lots = useMemo(() => validLots(draft), [draft]);
  const lotTotals = useMemo(() => Calc.lotTotals(lots), [lots]);

  if (!target || !cat) return null;

  const set = (key, v) => setDraft((d) => ({ ...d, [key]: v }));
  const derived = lots.length > 0;
  const lockedValue = (f) => {
    if (!derived || cat.id !== 'stocks') return undefined;
    if (f.key === 'qty') return number(lotTotals.qty);
    if (f.key === 'avgPrice') return money(lotTotals.avgPrice, true);
    return undefined;
  };

  const renderField = (f) => (f.type === 'lots'
    ? <LotsEditor key={f.key} f={f} lots={draft.lots || []} onChange={(v) => set('lots', v)} />
    : <Field key={f.key} f={f} value={draft[f.key]} onChange={(v) => set(f.key, v)} onOpenSelect={setPicker} locked={lockedValue(f)} />);
  const moreFilled = cat.fields.filter((f) => f.more && (f.type === 'lots' ? (draft.lots || []).length > 0 : (draft[f.key] || '').trim() !== '')).length;

  const save = () => {
    const bad = incompleteLots(draft);
    if (bad.length) {
      Alert.alert('Purchase history', 'Every purchase needs both a quantity and a price. Fill them in or remove the row.');
      return;
    }
    const missing = cat.fields.filter((f) => f.required && !(derived && lockedValue(f) !== undefined) && !(draft[f.key] || '').trim());
    if (missing.length) {
      Alert.alert('Missing details', 'Please fill in: ' + missing.map((f) => f.label).join(', '));
      return;
    }
    const badNum = cat.fields.filter((f) => f.type === 'number' && (draft[f.key] || '').trim() && !Calc.has(draft[f.key]));
    if (badNum.length) {
      Alert.alert('Check numbers', 'These need to be numbers: ' + badNum.map((f) => f.label).join(', '));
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
          {target.import ? <ImportBanner info={target.import} /> : null}
          {cat.fields.filter((f) => !f.more).map(renderField)}
          {cat.fields.some((f) => f.more) ? (
            <Pressable onPress={() => setShowMore((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showMore }}
              accessibilityLabel={showMore ? 'Hide extra details' : 'Show more details'} style={[styles.moreBtn, { borderColor: t.line, backgroundColor: t.surface }]}>
              <Text style={{ color: t.accent, fontWeight: '700', fontSize: 15, flex: 1 }}>
                {showMore ? 'Fewer details' : 'More details'}{!showMore && moreFilled > 0 ? `  ·  ${moreFilled} filled` : ''}
              </Text>
              <Text style={{ color: t.accent, fontSize: 16 }}>{showMore ? '▴' : '▾'}</Text>
            </Pressable>
          ) : null}
          {showMore ? cat.fields.filter((f) => f.more).map(renderField) : null}
        </ScrollView>
        {preview ? (
          <View style={[styles.preview, { backgroundColor: t.surface2, borderColor: t.line }]}>
            <Text style={{ color: t.text, fontSize: 13 }}>
              Invested <Text style={{ fontWeight: '700' }}>{money(preview.invested, cat.id === 'stocks')}</Text>  ·  Current <Text style={{ fontWeight: '700' }}>{money(preview.current, cat.id === 'stocks')}</Text>
              {'  ·  '}<Text style={{ color: toneColor(t, preview.gain), fontWeight: '700' }}>{signed(preview.gain, false, cat.id === 'stocks')}</Text>
              {preview.xirr !== null && preview.xirr !== undefined ? <Text>{'  ·  XIRR '}<Text style={{ fontWeight: '700' }}>{(preview.xirr * 100).toFixed(2)}%</Text></Text> : null}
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
  moreBtn: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '600', marginBottom: 6 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, minHeight: 46 },
  selectBox: { flexDirection: 'row', alignItems: 'center' },
  dateRow: { flexDirection: 'row', alignItems: 'center' },
  clearBtn: { paddingHorizontal: 12, paddingVertical: 10 },
  lot: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 8 },
  lotTop: { flexDirection: 'row', alignItems: 'flex-end' },
  lotInput: { minHeight: 42, paddingVertical: 8 },
  lotLabel: { fontSize: 11, color: '#888', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 },
  lotRemove: { paddingHorizontal: 6, paddingBottom: 10 },
  banner: { borderWidth: 1.5, borderRadius: 12, padding: 12, marginBottom: 16 },
  preview: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, flexWrap: 'wrap' },
  foot: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1 },
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, maxHeight: '75%' },
  sheetTitle: { fontSize: 16, fontWeight: '700', padding: 16, borderBottomWidth: 1 },
  option: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
