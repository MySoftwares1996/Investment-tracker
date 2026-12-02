import { memo, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Calc from '../calc';
import { useTheme, toneColor } from '../theme';
import { rowsFor, useStore } from '../store';
import { fmtDate, money, moneyShort, number, pct, signed } from '../format';
import { exportCSV } from '../backup';
import { Badge, Button, Card, Chip, H3, Kpi, Muted, Row } from '../components/ui';

const SORTS = [
  { key: 'value', label: 'Value', get: (r) => r.v.current, dir: -1 },
  { key: 'gain', label: 'Gain', get: (r) => r.v.gain, dir: -1 },
  { key: 'gainPct', label: 'Gain %', get: (r) => (r.gainPct === null ? -Infinity : r.gainPct), dir: -1 },
  { key: 'name', label: 'Name', get: null, dir: 1 },
  { key: 'recent', label: 'Recent', get: (r) => r.item.updatedAt || r.item.createdAt || '', dir: -1 },
];

/** Numeric field editable straight from the card (price, NAV, market value…). */
function QuickInput({ field, value, onCommit }) {
  const t = useTheme();
  const [text, setText] = useState(Calc.has(value) ? String(value) : '');
  useEffect(() => { setText(Calc.has(value) ? String(value) : ''); }, [value]);
  const commit = () => {
    const s = text.trim();
    if (s === '' && !Calc.has(value)) return;
    if (s !== '' && !Calc.has(s)) { setText(Calc.has(value) ? String(value) : ''); return; }
    if (s !== '' && Calc.num(s) === Calc.num(value)) return;
    onCommit(s === '' ? undefined : Calc.num(s));
  };
  return (
    <View style={[styles.quick, { backgroundColor: t.surface2 }]}>
      <Text style={{ color: t.muted, fontSize: 12, flex: 1, paddingRight: 8 }} numberOfLines={1}>Update {(field.short || field.label.replace(/ \(₹\)$/, '')).toLowerCase()}</Text>
      <Text style={{ color: t.muted, marginRight: 2 }}>₹</Text>
      <TextInput
        value={text}
        onChangeText={setText}
        onEndEditing={commit}
        onSubmitEditing={commit}
        keyboardType="decimal-pad"
        returnKeyType="done"
        placeholder="—"
        placeholderTextColor={t.muted}
        selectTextOnFocus
        accessibilityLabel={`Update ${field.label}`}
        style={[styles.quickInput, { color: t.text, borderColor: t.line, backgroundColor: t.surface }]}
      />
    </View>
  );
}

function subtitle(cat, item) {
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

const HoldingCard = memo(function HoldingCard({ cat, row, color, onEdit, onDuplicate, onDelete, onPatch }) {
  const t = useTheme();
  const { item, v } = row;
  // Stocks and funds are priced to the paisa, so show it (₹6,351.20, not ₹6,351).
  const precise = cat.id === 'stocks' || cat.id === 'mf';
  const amount = (x) => (precise ? money(x, true) : moneyShort(x));
  const inline = cat.fields.find((f) => f.inline);
  const actions = () => Alert.alert(item[cat.titleKey] || cat.singular, undefined, [
    { text: 'Duplicate', onPress: onDuplicate },
    { text: 'Delete', style: 'destructive', onPress: onDelete },
    { text: 'Cancel', style: 'cancel' },
  ]);
  return (
    <Pressable onPress={onEdit} onLongPress={actions} accessibilityRole="button" accessibilityHint="Tap to edit, long-press for more actions"
      style={({ pressed }) => [styles.holding, { backgroundColor: t.surface, borderColor: t.line, borderLeftColor: color, opacity: pressed ? 0.85 : 1 }]}>
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={[styles.title, { color: t.text }]} numberOfLines={2}>{item[cat.titleKey]}</Text>
          <Muted numberOfLines={2}>{subtitle(cat, item)}</Muted>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Row>
            <Text style={[styles.value, { color: t.text }]}>{money(v.current, precise)}</Text>
          </Row>
          {v.estimated ? <Badge label="estimated" /> : v.fromRate ? <Badge label="@ today's rate" /> : null}
        </View>
      </Row>
      <View style={[styles.stats, { borderColor: t.line }]}>
        <View style={styles.stat}><Muted style={styles.statLabel}>Invested</Muted><Text style={[styles.statVal, { color: t.text }]}>{amount(v.invested)}</Text></View>
        <View style={styles.stat}><Muted style={styles.statLabel}>Gain / loss</Muted>
          <Text style={[styles.statVal, { color: toneColor(t, v.gain) }]}>{precise ? signed(v.gain, false, true) : signed(v.gain, true)}</Text>
          <Text style={{ color: toneColor(t, v.gain), fontSize: 12 }}>{pct(row.gainPct, 1)}</Text></View>
        {cat.id === 'property' ? (
          <View style={styles.stat}><Muted style={styles.statLabel}>Net equity</Muted><Text style={[styles.statVal, { color: t.text }]}>{moneyShort(v.equity)}</Text></View>
        ) : row.xirr !== null && row.xirr !== undefined ? (
          <View style={styles.stat}><Muted style={styles.statLabel}>XIRR</Muted><Text style={[styles.statVal, { color: toneColor(t, row.xirr) }]}>{pct(row.xirr, 2)}</Text></View>
        ) : cat.cagr ? (
          <View style={styles.stat}><Muted style={styles.statLabel}>CAGR</Muted><Text style={[styles.statVal, { color: row.cagr === null ? t.muted : toneColor(t, row.cagr) }]}>{pct(row.cagr, 1)}</Text></View>
        ) : null}
      </View>
      {inline ? <QuickInput field={inline} value={item[inline.key]} onCommit={(val) => onPatch({ [inline.key]: val })} /> : null}
    </Pressable>
  );
});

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

function RatesPanel() {
  const { state } = useStore();
  const s = state.settings;
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <H3 style={{ marginBottom: 0 }}>Today's rates</H3>
        <Muted>{s.ratesUpdated ? 'Updated ' + fmtDate(s.ratesUpdated) : 'Not set yet'}</Muted>
      </Row>
      <Muted style={{ marginBottom: 10 }}>Per gram of fine (24K / 999) metal</Muted>
      <Row style={{ marginHorizontal: -4 }}>
        <RateInput k="goldRate" label="Gold 24K" />
        <RateInput k="silverRate" label="Silver 999" />
        <RateInput k="platinumRate" label="Platinum" />
      </Row>
      <Muted style={{ marginTop: 10, fontSize: 12 }}>
        Value = net weight × rate × purity (22K = 91.6%, 18K = 75%). For ETFs or funds, enter a current value override instead.
      </Muted>
    </Card>
  );
}

export default function CategoryScreen({ cat, onOpenForm }) {
  const t = useTheme();
  const { state, deleteItem, patchItem } = useStore();
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState('value');
  const color = t[cat.colorKey];

  const all = useMemo(() => rowsFor(state, cat), [state, cat]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? all.filter((r) => cat.fields.some((f) => f.type !== 'lots' && String(r.item[f.key] ?? '').toLowerCase().includes(q))) : all.slice();
    const sort = SORTS.find((s) => s.key === sortKey);
    if (sort.get) list.sort((a, b) => { const x = sort.get(a), y = sort.get(b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
    else list.sort((a, b) => String(a.item[cat.titleKey] || '').localeCompare(String(b.item[cat.titleKey] || '')));
    return list;
  }, [all, query, sortKey, cat]);

  const s = Calc.summarize(all.map((r) => r.v));
  // Stocks and funds are priced to the paisa: show it on the summary tiles until the amounts reach lakhs.
  const tile = (x) => ((cat.id === 'stocks' || cat.id === 'mf') && Math.abs(x) < 1e5 ? money(x, true) : moneyShort(x));
  const tileSigned = (x) => ((cat.id === 'stocks' || cat.id === 'mf') && Math.abs(x) < 1e5 ? signed(x, false, true) : signed(x, true));

  const confirmDelete = (row) => {
    const name = row.item[cat.titleKey] || cat.singular;
    Alert.alert('Delete holding', `Delete "${name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteItem(cat.id, row.item.id) },
    ]);
  };

  const csv = async () => {
    try { await exportCSV(state, cat); } catch (e) { Alert.alert('Export failed', e.message); }
  };

  const header = (
    <View>
      <Muted style={{ marginBottom: 12, fontSize: 14 }}>{cat.blurb}</Muted>
      {cat.id === 'metals' ? <RatesPanel /> : null}
      {all.length > 0 ? (
        <Card>
          <Row style={{ alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Muted>Current value</Muted>
              <Text style={{ color: t.text, fontSize: 28, fontWeight: '800' }}>{tile(s.current)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ color: toneColor(t, s.gain), fontSize: 18, fontWeight: '800' }}>{pct(s.gainPct)}</Text>
              <Text style={{ color: toneColor(t, s.gain), fontSize: 13 }}>{tileSigned(s.gain)}</Text>
            </View>
          </Row>
          <Muted style={{ marginTop: 8 }}>
            Invested {tile(s.invested)} · {all.length} holding{all.length === 1 ? '' : 's'}
            {cat.id === 'property' ? ` · Net equity ${moneyShort(s.net)}` : ''}
          </Muted>
        </Card>
      ) : null}
      {all.length > 0 ? (
        <Row style={{ justifyContent: 'flex-end', marginBottom: 6 }}>
          <Pressable onPress={csv} accessibilityRole="button" accessibilityLabel={`Export ${cat.label} as CSV`} hitSlop={8}>
            <Text style={{ color: t.accent, fontWeight: '700', fontSize: 14 }}>Export CSV</Text>
          </Pressable>
        </Row>
      ) : null}
      {cat.id === 'stocks' && all.length === 0 ? (
        <Muted style={{ marginBottom: 10, fontSize: 12 }}>
          Tip: tap + and choose Import from screenshot. Use a screenshot of a stock's "Holding details" page (scroll so the Breakdown list is visible). The values are read on your phone and checked against each other.
        </Muted>
      ) : null}
      {all.length >= 5 ? (
        <>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Search ${cat.label.toLowerCase()}…`}
            placeholderTextColor={t.muted}
            style={[styles.search, { color: t.text, borderColor: t.line, backgroundColor: t.surface }]}
            accessibilityLabel="Search"
            clearButtonMode="while-editing"
          />
          <FlatList
            horizontal
            data={SORTS}
            keyExtractor={(x) => x.key}
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 10 }}
            renderItem={({ item: so }) => <Chip label={so.label} active={sortKey === so.key} onPress={() => setSortKey(so.key)} />}
          />
        </>
      ) : null}
    </View>
  );

  return (
    <FlatList
      data={rows}
      keyExtractor={(r) => r.item.id}
      ListHeaderComponent={header}
      contentContainerStyle={{ padding: 16, paddingBottom: 110 }}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item: row }) => (
        <HoldingCard
          cat={cat}
          row={row}
          color={color}
          onEdit={() => onOpenForm({ catId: cat.id, id: row.item.id })}
          onDuplicate={() => { const { id, createdAt, updatedAt, ...rest } = row.item; onOpenForm({ catId: cat.id, prefill: rest }); }}
          onDelete={() => confirmDelete(row)}
          onPatch={(patch) => patchItem(cat.id, row.item.id, patch)}
        />
      )}
      ListEmptyComponent={
        <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
          <Muted style={{ fontSize: 15, textAlign: 'center' }}>
            {all.length ? `No matches for “${query}”.` : `No ${cat.label.toLowerCase()} added yet.\nTap + to add one.`}
          </Muted>
        </Card>
      }
      ListFooterComponent={rows.length > 1 ? (
        <Row style={[styles.total, { borderColor: t.line }]}>
          <Text style={{ color: t.text, fontWeight: '700', flex: 1 }}>{query ? 'Filtered total' : 'Total'} ({rows.length})</Text>
          <Text style={{ color: t.text, fontWeight: '700' }}>{money(Calc.summarize(rows.map((r) => r.v)).current)}</Text>
        </Row>
      ) : null}
    />
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  search: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15, marginBottom: 10 },
  holding: { borderWidth: 1, borderLeftWidth: 4, borderRadius: 12, padding: 14, marginBottom: 10 },
  title: { fontSize: 16, fontWeight: '700', marginBottom: 2 },
  value: { fontSize: 17, fontWeight: '800' },
  stats: { flexDirection: 'row', marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  stat: { flex: 1 },
  statLabel: { fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.4 },
  statVal: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  quick: { flexDirection: 'row', alignItems: 'center', marginTop: 10, borderRadius: 8, paddingLeft: 10, paddingVertical: 4, paddingRight: 4 },
  quickInput: { borderWidth: 1, borderRadius: 8, width: 130, paddingHorizontal: 10, paddingVertical: 6, fontSize: 15, textAlign: 'right' },
  rateInput: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, fontSize: 15 },
  total: { justifyContent: 'space-between', paddingTop: 10, marginTop: 4, borderTopWidth: 1 },
});
