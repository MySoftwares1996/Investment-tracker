import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Calc from '../calc';
import { useTheme, toneColor } from '../theme';
import { rowsFor, useStore } from '../store';
import { fmtDate, money, moneyShort, number, pct, signed } from '../format';
import { Button, Dock, Muted } from '../components/ui';

/** One-line description of a holding, from the fields flagged for the list. */
export function subtitle(cat, item) {
  return cat.fields
    .filter((f) => f.card && f.key !== cat.titleKey && !f.money && !f.inline)
    .map((f) => {
      const v = item[f.key];
      if (!Calc.has(v) && (v === undefined || v === '')) return null;
      if (f.type === 'date') return `${f.short || f.label} ${fmtDate(v)}`;
      if (f.type === 'number') return `${number(Calc.num(v))}${f.key === 'rate' ? '%' : ''} ${f.key === 'rate' ? '' : (f.short || f.label).toLowerCase()}`.trim();
      return String(v);
    })
    .filter(Boolean)
    .concat(Array.isArray(item.lots) && item.lots.length ? [`${item.lots.length} purchase${item.lots.length === 1 ? '' : 's'}`] : [])
    .join(' · ');
}

function RateInput({ k, label }) {
  const t = useTheme();
  const { state, setRate } = useStore();
  const saved = state.settings[k];
  const [text, setText] = useState(Calc.has(saved) ? String(saved) : '');
  useEffect(() => { setText(Calc.has(saved) ? String(saved) : ''); }, [saved]);
  return (
    <View style={{ flex: 1, marginHorizontal: 4 }}>
      <Muted style={{ marginBottom: 4 }}>{label}</Muted>
      <TextInput
        value={text}
        onChangeText={setText}
        onEndEditing={() => {
          const v = text.trim();
          if (v === (Calc.has(saved) ? String(saved) : '')) return;
          if (v !== '' && !Calc.has(v)) { setText(Calc.has(saved) ? String(saved) : ''); return; }
          setRate(k, v === '' ? '' : Calc.num(v));
        }}
        keyboardType="decimal-pad"
        placeholder="₹ / gram"
        placeholderTextColor={t.muted}
        accessibilityLabel={`${label} rate per gram`}
        style={[styles.rateInput, { color: t.text, borderColor: t.line, backgroundColor: t.surface }]}
      />
    </View>
  );
}

/** Gold, silver and platinum are valued from today's rates; collapsed to one line until tapped. */
function RatesPanel() {
  const t = useTheme();
  const { state } = useStore();
  const s = state.settings;
  const [open, setOpen] = useState(!(Calc.num(s.goldRate) > 0 || Calc.num(s.silverRate) > 0));
  const summary = [['Gold', s.goldRate], ['Silver', s.silverRate], ['Platinum', s.platinumRate]]
    .filter(([, v]) => Calc.num(v) > 0).map(([n, v]) => `${n} ₹${number(Calc.num(v))}`).join(' · ');
  return (
    <View style={[styles.rates, { backgroundColor: t.surface, borderColor: t.line }]}>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityLabel="Today's rates" style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontWeight: '700' }}>Today's rates (per gram)</Text>
          <Muted>{summary || 'Not set. Values show at cost until you add rates'}</Muted>
        </View>
        <Text style={{ color: t.accent, fontWeight: '700' }}>{open ? 'Done' : 'Edit'}</Text>
      </Pressable>
      {open ? (
        <>
          <View style={{ flexDirection: 'row', marginHorizontal: -4, marginTop: 10 }}>
            <RateInput k="goldRate" label="Gold 24K" />
            <RateInput k="silverRate" label="Silver 999" />
            <RateInput k="platinumRate" label="Platinum" />
          </View>
          <Muted style={{ marginTop: 8, fontSize: 12 }}>Value = net weight × rate × purity (22K = 91.6%, 18K = 75%).</Muted>
        </>
      ) : null}
    </View>
  );
}

export default function CategoryScreen({ cat, onOpen, onAdd, onImport }) {
  const t = useTheme();
  const { state } = useStore();
  const [query, setQuery] = useState('');
  const precise = cat.id === 'stocks' || cat.id === 'mf';

  const all = useMemo(() => rowsFor(state, cat).sort((a, b) => b.v.current - a.v.current), [state, cat]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? all.filter((r) => cat.fields.some((f) => f.type !== 'lots' && String(r.item[f.key] ?? '').toLowerCase().includes(q))) : all;
  }, [all, query, cat]);
  const s = Calc.summarize(all.map((r) => r.v));
  const amount = (x) => (precise ? money(x, true) : moneyShort(x));

  const header = (
    <View style={{ marginBottom: 6 }}>
      {all.length > 0 ? (
        <View style={{ marginBottom: 10 }}>
          <Text style={{ color: t.text, fontSize: 34, fontWeight: '800', letterSpacing: -0.5 }}>{amount(s.current)}</Text>
          <Text style={{ color: toneColor(t, s.gain), fontSize: 14, fontWeight: '600' }}>
            {s.invested > 0 ? `${signed(s.gain, !precise, precise)} · ${pct(s.gainPct, 1)}` : ''}
            <Text style={{ color: t.muted, fontWeight: '400' }}>{s.invested > 0 ? '  ·  ' : ''}Invested {amount(s.invested)}</Text>
          </Text>
          {cat.id === 'property' ? <Muted>Net equity {moneyShort(s.net)} after {moneyShort(s.liability)} of loans</Muted> : null}
        </View>
      ) : null}
      {cat.id === 'metals' ? <RatesPanel /> : null}
      {all.length >= 8 ? (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search"
          placeholderTextColor={t.muted}
          style={[styles.search, { color: t.text, borderColor: t.line, backgroundColor: t.surface }]}
          accessibilityLabel="Search"
        />
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.item.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: row }) => {
          const sub = subtitle(cat, row.item);
          return (
            <Pressable
              onPress={() => onOpen(row.item.id)}
              accessibilityRole="button"
              accessibilityLabel={`${row.item[cat.titleKey]}, ${money(row.v.current)}`}
              style={({ pressed }) => [styles.row, { borderColor: t.line, opacity: pressed ? 0.6 : 1 }]}
            >
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }} numberOfLines={2}>{row.item[cat.titleKey]}</Text>
                {sub ? <Muted numberOfLines={1}>{sub}</Muted> : null}
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{money(row.v.current, precise)}</Text>
                {row.v.invested > 0 && Math.abs(row.v.gain) > 0.5
                  ? <Text style={{ color: toneColor(t, row.v.gain), fontSize: 13, fontWeight: '600' }}>{pct(row.gainPct, 1)}</Text> : null}
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Muted style={{ fontSize: 15, textAlign: 'center', paddingVertical: 36 }}>
            {all.length ? `No matches for “${query}”.` : `No ${cat.label.toLowerCase()} yet.\nTap + Add ${cat.singular} below.`}
          </Muted>
        }
        ListFooterComponent={cat.id === 'stocks' && onImport ? (
          <Pressable onPress={onImport} accessibilityRole="button" style={{ paddingVertical: 16 }}>
            <Text style={{ color: t.accent, fontWeight: '700', textAlign: 'center' }}>Import from a broker screenshot</Text>
          </Pressable>
        ) : null}
      />
      <Dock><Button title={`+ Add ${cat.singular}`} variant="primary" onPress={onAdd} style={{ flex: 1 }} /></Dock>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth },
  search: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15, marginBottom: 6 },
  rates: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  rateInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, fontSize: 15 },
});
