import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Calc from '../calc';
import { CATEGORIES } from '../categories';
import { useTheme, toneColor } from '../theme';
import { useStore, valuate } from '../store';
import { fmtDate, isoDate, money, number, signed, today } from '../format';
import { Group, SectionLabel } from './ui';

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
          <View style={[styles.grabber, { backgroundColor: t.line }]} />
          <Text style={[styles.sheetTitle, { color: t.text }]}>{title}</Text>
          <FlatList
            data={data}
            keyExtractor={(o) => o || '__none'}
            renderItem={({ item: o }) => (
              <Pressable onPress={() => onPick(o)} style={({ pressed }) => [styles.option, { borderColor: t.line, backgroundColor: pressed ? t.surface2 : 'transparent' }]}>
                <Text style={{ color: o ? t.text : t.muted, fontSize: 17, flex: 1 }}>{o || 'None'}</Text>
                {o === value ? <Text style={{ color: t.accent, fontSize: 18, fontWeight: '700' }}>✓</Text> : null}
              </Pressable>
            )}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** A date shown as the value of a row: native picker on Android, typed YYYY-MM-DD elsewhere. */
function DateValue({ value, onChange, label }) {
  const t = useTheme();
  if (Platform.OS !== 'android') {
    return <TextInput style={[styles.valueInput, { color: t.text }]} value={value || ''} onChangeText={onChange} placeholder="YYYY-MM-DD" placeholderTextColor={t.muted} accessibilityLabel={label} />;
  }
  const open = () => DateTimePickerAndroid.open({
    value: Calc.toDate(value) || new Date(),
    mode: 'date',
    onValueChange: (_e, date) => { if (date) onChange(isoDate(date)); },
  });
  return (
    <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={label} hitSlop={8}>
        <Text style={{ color: value ? t.text : t.muted, fontSize: 16 }}>{value ? fmtDate(value) : 'Pick a date'}</Text>
      </Pressable>
      {value ? <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel={`Clear ${label}`} hitSlop={8}><Text style={{ color: t.muted, fontSize: 16 }}>✕</Text></Pressable> : null}
    </View>
  );
}

// ------------------------------------------------------------------- fields --

/** One label-and-value row of a group. */
function Field({ f, value, onChange, onOpenSelect, locked }) {
  const t = useTheme();
  const label = f.label.replace(/ \(₹\)$/, '');
  let control;
  if (locked !== undefined) {
    control = <Text style={{ color: t.muted, fontSize: 16, textAlign: 'right', flex: 1 }}>{locked}</Text>;
  } else if (f.type === 'select') {
    control = (
      <Pressable onPress={() => onOpenSelect(f)} style={styles.selectValue} accessibilityRole="button" accessibilityLabel={f.label}>
        <Text style={{ color: value ? t.text : t.muted, fontSize: 16, textAlign: 'right', flexShrink: 1 }} numberOfLines={1}>{value || 'Select'}</Text>
        <Text style={{ color: t.muted, opacity: 0.6, fontSize: 20, marginLeft: 6 }}>›</Text>
      </Pressable>
    );
  } else if (f.type === 'date') {
    control = <DateValue value={value} onChange={onChange} label={f.label} />;
  } else if (f.type === 'textarea') {
    control = null;
  } else {
    control = (
      <TextInput
        style={[styles.valueInput, { color: t.text }]}
        value={value || ''}
        onChangeText={onChange}
        keyboardType={f.type === 'number' ? 'decimal-pad' : 'default'}
        autoCapitalize={f.type === 'number' ? 'none' : 'sentences'}
        placeholder={f.required ? 'Required' : 'Optional'}
        placeholderTextColor={t.muted}
        accessibilityLabel={f.label}
      />
    );
  }
  return (
    <View style={styles.fieldRow}>
      <View style={styles.fieldLine}>
        <Text style={[styles.fieldLabel, { color: t.text }]}>{label}{f.required && locked === undefined ? <Text style={{ color: t.neg }}> *</Text> : null}</Text>
        {control}
      </View>
      {f.type === 'textarea' ? (
        <TextInput
          style={[styles.notes, { color: t.text }]}
          value={value || ''}
          onChangeText={onChange}
          multiline
          placeholder="Notes"
          placeholderTextColor={t.muted}
          accessibilityLabel={f.label}
        />
      ) : null}
      {locked !== undefined ? <Text style={styles.hint}>Worked out from the purchase history</Text>
        : f.hint ? <Text style={[styles.hint, { color: t.muted }]}>{f.hint}</Text> : null}
    </View>
  );
}

function LotsEditor({ f, lots, onChange }) {
  const t = useTheme();
  const valid = validLots({ lots });
  const totals = Calc.lotTotals(valid);
  const update = (i, patch) => onChange(lots.map((l, k) => (k === i ? { ...l, ...patch } : l)));
  return (
    <View>
      <SectionLabel>{f.label}</SectionLabel>
      {lots.map((l, i) => (
        <View key={i} style={{ marginBottom: 10 }}>
          <Group>
            <View style={styles.fieldRow}><View style={styles.fieldLine}>
              <Text style={[styles.fieldLabel, { color: t.text }]}>Quantity</Text>
              <TextInput style={[styles.valueInput, { color: t.text }]} value={l.qty} onChangeText={(v) => update(i, { qty: v })} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={t.muted} accessibilityLabel={`Purchase ${i + 1} quantity`} />
            </View></View>
            <View style={styles.fieldRow}><View style={styles.fieldLine}>
              <Text style={[styles.fieldLabel, { color: t.text }]}>Price</Text>
              <TextInput style={[styles.valueInput, { color: t.text }]} value={l.price} onChangeText={(v) => update(i, { price: v })} keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={t.muted} accessibilityLabel={`Purchase ${i + 1} price`} />
            </View></View>
            <View style={styles.fieldRow}><View style={styles.fieldLine}>
              <Text style={[styles.fieldLabel, { color: t.text }]}>Date</Text>
              <DateValue value={l.date} onChange={(d) => update(i, { date: d })} label={`Purchase ${i + 1} date`} />
            </View></View>
            <Pressable onPress={() => onChange(lots.filter((_, k) => k !== i))} accessibilityRole="button" accessibilityLabel={`Remove purchase ${i + 1}`} style={styles.fieldRow}>
              <Text style={{ color: t.neg, fontSize: 16, textAlign: 'center' }}>Remove purchase</Text>
            </Pressable>
          </Group>
        </View>
      ))}
      <Group>
        <Pressable onPress={() => onChange([...lots, { qty: '', price: '', date: '' }])} accessibilityRole="button" accessibilityLabel="Add purchase" style={styles.fieldRow}>
          <Text style={{ color: t.accent, fontSize: 16, fontWeight: '600' }}>+ Add purchase</Text>
        </Pressable>
      </Group>
      {valid.length ? (
        <Text style={{ color: t.text, fontSize: 13, marginTop: 8, marginLeft: 16 }}>
          <Text style={{ fontWeight: '700' }}>{number(totals.qty)} shares</Text> · average {money(totals.avgPrice, true)} · cost {money(totals.qty * totals.avgPrice, true)}
        </Text>
      ) : null}
      {f.hint ? <Text style={[styles.hint, { color: t.muted, marginLeft: 16 }]}>{f.hint}</Text> : null}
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
    <View style={[styles.banner, { backgroundColor: t.surface }]}>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>
        {info.updating ? 'Updating from screenshot' : 'Read from screenshot'}{info.total > 1 ? `  (${info.index} of ${info.total})` : ''}
      </Text>
      <Text style={{ color, fontWeight: '700', marginTop: 4 }}>{headline}</Text>
      {failed.map((c) => <Text key={c.id} style={{ color: t.warn, fontSize: 13, marginTop: 4 }}>⚠ {c.text}</Text>)}
      {notes.map((w, i) => <Text key={i} style={{ color: t.muted, fontSize: 13, marginTop: 4 }}>• {w}</Text>)}
      {passed.map((c) => <Text key={c.id} style={{ color: t.muted, fontSize: 12, marginTop: 3 }}>✓ {c.text}</Text>)}
      {info.rows && info.rows.length ? (
        <Pressable onPress={() => setShowRaw((v) => !v)} accessibilityRole="button" style={{ marginTop: 8 }}>
          <Text style={{ color: t.accent, fontSize: 13, fontWeight: '600' }}>{showRaw ? 'Hide' : 'Show'} text the phone read ▾</Text>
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
 * Add / edit sheet.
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

  const renderGroup = (fields) => (
    <Group>
      {fields.filter((f) => f.type !== 'lots').map((f) => (
        <Field key={f.key} f={f} value={draft[f.key]} onChange={(v) => set(f.key, v)} onOpenSelect={setPicker} locked={lockedValue(f)} />
      ))}
    </Group>
  );
  const moreFields = cat.fields.filter((f) => f.more);
  const lotsField = cat.fields.find((f) => f.type === 'lots');
  const moreFilled = moreFields.filter((f) => (f.type === 'lots' ? (draft.lots || []).length > 0 : (draft[f.key] || '').trim() !== '')).length;

  const save = () => {
    if (incompleteLots(draft).length) {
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

  const precise = cat.id === 'stocks';
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.head, { paddingTop: insets.top + 8 }]}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10}><Text style={{ color: t.accent, fontSize: 17 }}>Cancel</Text></Pressable>
          <Text style={[styles.title, { color: t.text }]} numberOfLines={1}>{target.id ? 'Edit' : 'Add'} {cat.singular}</Text>
          <Pressable onPress={save} accessibilityRole="button" accessibilityLabel="Save" hitSlop={10}><Text style={{ color: t.accent, fontSize: 17, fontWeight: '700' }}>Save</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
          {target.import ? <ImportBanner info={target.import} /> : null}
          {renderGroup(cat.fields.filter((f) => !f.more))}
          {moreFields.length ? (
            <View style={{ marginTop: 16 }}>
              <Group>
                <Pressable onPress={() => setShowMore((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: showMore }}
                  accessibilityLabel={showMore ? 'Hide extra details' : 'Show more details'} style={styles.moreRow}>
                  <Text style={{ color: t.text, fontSize: 16, flex: 1 }}>More details{!showMore && moreFilled > 0 ? `  ·  ${moreFilled} filled` : ''}</Text>
                  <Text style={{ color: t.muted, fontSize: 18 }}>{showMore ? '⌃' : '⌄'}</Text>
                </Pressable>
              </Group>
            </View>
          ) : null}
          {showMore ? (
            <View style={{ marginTop: 16 }}>
              {renderGroup(moreFields.filter((f) => f.type !== 'lots'))}
              {lotsField ? <View style={{ marginTop: 4 }}><LotsEditor f={lotsField} lots={draft.lots || []} onChange={(v) => set('lots', v)} /></View> : null}
            </View>
          ) : null}
          {target.id ? (
            <View style={{ marginTop: 24 }}>
              <Group><Pressable onPress={remove} accessibilityRole="button" accessibilityLabel="Delete" style={styles.fieldRow}><Text style={{ color: t.neg, fontSize: 16, textAlign: 'center' }}>Delete holding</Text></Pressable></Group>
            </View>
          ) : null}
        </ScrollView>
        {preview ? (
          <View style={[styles.preview, { backgroundColor: t.bar, borderColor: t.line, paddingBottom: insets.bottom + 10 }]}>
            <Text style={{ color: t.text, fontSize: 13 }}>
              Invested <Text style={{ fontWeight: '700' }}>{money(preview.invested, precise)}</Text>  ·  Current <Text style={{ fontWeight: '700' }}>{money(preview.current, precise)}</Text>
              {'  ·  '}<Text style={{ color: toneColor(t, preview.gain), fontWeight: '700' }}>{signed(preview.gain, false, precise)}</Text>
              {preview.xirr !== null && preview.xirr !== undefined ? <Text>{'  ·  XIRR '}<Text style={{ fontWeight: '700' }}>{(preview.xirr * 100).toFixed(2)}%</Text></Text> : null}
              {preview.estimated ? '  ·  estimated' : ''}
            </Text>
          </View>
        ) : null}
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
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 10 },
  title: { fontSize: 17, fontWeight: '700', flex: 1, textAlign: 'center', marginHorizontal: 12, textTransform: 'capitalize' },
  fieldRow: { paddingHorizontal: 14, paddingVertical: 12, minHeight: 48, justifyContent: 'center' },
  fieldLine: { flexDirection: 'row', alignItems: 'center' },
  fieldLabel: { fontSize: 16, marginRight: 10, flexShrink: 0, maxWidth: '58%' },
  valueInput: { flex: 1, minWidth: 80, fontSize: 16, textAlign: 'right', padding: 0, minHeight: 24 },
  selectValue: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
  notes: { fontSize: 16, minHeight: 64, textAlignVertical: 'top', padding: 0, marginTop: 4 },
  hint: { fontSize: 12, marginTop: 4 },
  moreRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 14 },
  banner: { borderRadius: 16, padding: 14, marginBottom: 16 },
  preview: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '75%' },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 8 },
  sheetTitle: { fontSize: 17, fontWeight: '700', padding: 16, textAlign: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
});
