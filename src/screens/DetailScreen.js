import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Calc from '../calc';
import { useTheme, toneColor } from '../theme';
import { rowsFor, useStore } from '../store';
import { fmtDate, money, moneyShort, number, pct, signed } from '../format';
import { Badge, Button, Dock, Muted } from '../components/ui';

function Line({ label, value, color, bold }) {
  const t = useTheme();
  return (
    <View style={[styles.line, { borderColor: t.line }]}>
      <Text style={{ color: t.muted, flex: 1 }}>{label}</Text>
      <Text style={{ color: color || t.text, fontWeight: bold ? '800' : '600', flexShrink: 1, textAlign: 'right' }}>{value}</Text>
    </View>
  );
}

/** Small prompt for the one number that changes often: price, NAV, market value… */
function QuickUpdate({ field, value, onSave, onClose }) {
  const t = useTheme();
  const [text, setText] = useState(Calc.has(value) ? String(value) : '');
  const label = (field.short || field.label.replace(/ \(₹\)$/, '')).toLowerCase();
  const save = () => {
    const s = text.trim();
    if (s !== '' && !Calc.has(s)) { Alert.alert('Check the number', `Enter the new ${label} as a number.`); return; }
    onSave(s === '' ? undefined : Calc.num(s));
    onClose();
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={[styles.backdrop, { backgroundColor: t.overlay }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { backgroundColor: t.surface }]}>
          <Text style={{ color: t.text, fontSize: 18, fontWeight: '800', marginBottom: 10 }}>Update {label}</Text>
          <TextInput
            autoFocus
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            placeholder="₹"
            placeholderTextColor={t.muted}
            onSubmitEditing={save}
            accessibilityLabel={`New ${label}`}
            style={[styles.input, { color: t.text, borderColor: t.line, backgroundColor: t.bg }]}
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Button title="Cancel" onPress={onClose} style={{ flex: 1 }} />
            <Button title="Save" variant="primary" onPress={save} style={{ flex: 1 }} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function formatField(f, v) {
  if (f.type === 'date') return fmtDate(v);
  if (f.type === 'number') return f.money ? money(Calc.num(v), true) : `${number(Calc.num(v))}${f.key === 'rate' ? '%' : ''}`;
  return String(v);
}

/** Everything about one holding on one page. */
export default function DetailScreen({ cat, id, onEdit, onDuplicate, onClosed }) {
  const t = useTheme();
  const { state, patchItem, deleteItem } = useStore();
  const [updating, setUpdating] = useState(false);
  const row = rowsFor(state, cat).find((r) => r.item.id === id);

  // The holding was deleted (or never existed): leave the page.
  useEffect(() => { if (!row) onClosed(); }, [row, onClosed]);
  if (!row) return null;

  const { item, v } = row;
  const precise = cat.id === 'stocks' || cat.id === 'mf';
  const inline = cat.fields.find((f) => f.inline);
  const lots = Array.isArray(item.lots) ? item.lots : [];
  const hasValue = (f) => item[f.key] !== undefined && item[f.key] !== null && String(item[f.key]).trim() !== '';
  const unique = cat.fields.filter((f) => f.key !== cat.titleKey && f.type !== 'lots' && f.type !== 'textarea' && hasValue(f));

  const confirmDelete = () => Alert.alert('Delete holding', `Delete "${item[cat.titleKey]}"? This cannot be undone.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => deleteItem(cat.id, id) },
  ]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        <Muted>Current value</Muted>
        <Text style={{ color: t.text, fontSize: 36, fontWeight: '800', letterSpacing: -0.5 }}>{money(v.current, precise)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {v.invested > 0 && Math.abs(v.gain) > 0.5
            ? <Text style={{ color: toneColor(t, v.gain), fontSize: 15, fontWeight: '700' }}>{signed(v.gain, false, precise)} · {pct(row.gainPct, 2)}</Text>
            : <Muted style={{ fontSize: 14 }}>{v.costKnown === false ? 'No purchase cost entered' : 'No change yet'}</Muted>}
          {v.estimated ? <Badge label="estimated" /> : v.fromRate ? <Badge label="at today's rate" /> : null}
        </View>

        <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }]}>
          <Line label="Invested" value={v.costKnown === false ? '—' : money(v.invested, precise)} />
          {row.xirr !== null && row.xirr !== undefined ? <Line label="XIRR" value={pct(row.xirr, 2)} color={toneColor(t, row.xirr)} /> : null}
          {row.cagr !== null && row.cagr !== undefined ? <Line label="Yearly return (CAGR)" value={pct(row.cagr, 1)} color={toneColor(t, row.cagr)} /> : null}
          {cat.id === 'property' && v.liability > 0 ? <Line label="Loan outstanding" value={money(v.liability)} color={t.neg} /> : null}
          {cat.id === 'property' ? <Line label="Net equity" value={money(v.equity)} bold /> : null}
        </View>

        {unique.length ? (
          <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }]}>
            {unique.map((f) => <Line key={f.key} label={f.label.replace(/ \(₹\)$/, '')} value={formatField(f, item[f.key])} />)}
          </View>
        ) : null}

        {lots.length ? (
          <View style={{ marginTop: 16 }}>
            <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 2 }}>PURCHASES</Text>
            {lots.map((l, i) => (
              <View key={i} style={[styles.line, { borderColor: t.line }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: t.text, fontWeight: '700' }}>{number(Calc.num(l.qty))} shares</Text>
                  {l.date ? <Muted>{fmtDate(l.date)}</Muted> : null}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={{ color: t.text, fontWeight: '700' }}>{money(Calc.num(l.price), true)}</Text>
                  <Muted>{money(Calc.num(l.qty) * Calc.num(l.price), true)}</Muted>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {item.notes ? (
          <View style={{ marginTop: 16 }}>
            <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 4 }}>NOTES</Text>
            <Text style={{ color: t.text }}>{item.notes}</Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 28, marginTop: 24 }}>
          <Pressable onPress={onDuplicate} accessibilityRole="button" hitSlop={8}><Text style={{ color: t.accent, fontWeight: '700' }}>Duplicate</Text></Pressable>
          <Pressable onPress={confirmDelete} accessibilityRole="button" hitSlop={8}><Text style={{ color: t.neg, fontWeight: '700' }}>Delete</Text></Pressable>
        </View>
      </ScrollView>

      <Dock>
        <Button title="Edit" onPress={onEdit} style={{ flex: 1 }} />
        {inline ? <Button title={`Update ${(inline.short || inline.label.replace(/ \(₹\)$/, '')).toLowerCase()}`} variant="primary" onPress={() => setUpdating(true)} style={{ flex: 1.4 }} /> : null}
      </Dock>
      {updating && inline ? (
        <QuickUpdate field={inline} value={item[inline.key]} onClose={() => setUpdating(false)} onSave={(val) => patchItem(cat.id, id, { [inline.key]: val })} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, marginTop: 16 },
  line: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, gap: 12 },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24 },
  sheet: { borderRadius: 18, padding: 18 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, fontSize: 22, fontWeight: '700' },
});
