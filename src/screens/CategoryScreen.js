import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Calc from '../calc';
import { useTheme } from '../theme';
import { rowsFor, useStore } from '../store';
import { fmtDate, money, moneyShort, number, pct, signed } from '../format';
import { FloatingAdd, Group, LargeTitle, ListRow, Muted, NavBar, Pill, SectionLabel } from '../components/ui';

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
        style={[styles.rateInput, { color: t.text, backgroundColor: t.bg }]}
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
    <Group>
      <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityLabel="Today's rates" style={styles.ratesHead}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>Today's rates (per gram)</Text>
          <Muted>{summary || 'Not set. Values show at cost until you add rates'}</Muted>
        </View>
        <Text style={{ color: t.accent, fontSize: 16 }}>{open ? 'Done' : 'Edit'}</Text>
      </Pressable>
      {open ? (
        <View style={{ padding: 12 }}>
          <View style={{ flexDirection: 'row', marginHorizontal: -4 }}>
            <RateInput k="goldRate" label="Gold 24K" />
            <RateInput k="silverRate" label="Silver 999" />
            <RateInput k="platinumRate" label="Platinum" />
          </View>
          <Muted style={{ marginTop: 8, fontSize: 12 }}>Value = net weight × rate × purity (22K = 91.6%, 18K = 75%).</Muted>
        </View>
      ) : null}
    </Group>
  );
}

export default function CategoryScreen({ cat, back, onBack, onOpen, onAdd, onImport }) {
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

  return (
    <View style={{ flex: 1 }}>
      {back ? <NavBar back={back} onBack={onBack} /> : null}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: back ? 0 : 12, paddingBottom: 100 }} keyboardShouldPersistTaps="handled">
        <LargeTitle>{cat.label}</LargeTitle>

        {all.length > 0 ? (
          <Group>
            <View style={{ padding: 14 }}>
              <Muted>Current value</Muted>
              <Text style={{ color: t.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.6 }}>{amount(s.current)}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 }}>
                <Muted>Invested {amount(s.invested)}</Muted>
                {s.invested > 0 ? <Pill value={s.gain}>{signed(Math.abs(s.gain), !precise, precise).replace(/^[+−]/, '')} · {pct(s.gainPct, 1)}</Pill> : null}
              </View>
              {cat.id === 'property' ? <Muted style={{ marginTop: 4 }}>Net equity {moneyShort(s.net)} after {moneyShort(s.liability)} of loans</Muted> : null}
            </View>
          </Group>
        ) : null}

        {cat.id === 'metals' ? <><SectionLabel>Rates</SectionLabel><RatesPanel /></> : null}

        {all.length >= 8 ? (
          <TextInput value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={t.muted}
            style={[styles.search, { color: t.text, backgroundColor: t.surface2 }]} accessibilityLabel="Search" />
        ) : null}

        {rows.length ? (
          <>
            <SectionLabel>Holdings</SectionLabel>
            <Group>
              {rows.map((r) => (
                <ListRow
                  key={r.item.id}
                  title={r.item[cat.titleKey]}
                  subtitle={subtitle(cat, r.item)}
                  value={money(r.v.current, precise)}
                  pill={r.v.invested > 0 && Math.abs(r.v.gain) > 0.5 ? <Pill value={r.v.gain}>{pct(r.gainPct, 1)}</Pill> : null}
                  chevron
                  onPress={() => onOpen(r.item.id)}
                  accessibilityLabel={`${r.item[cat.titleKey]}, ${money(r.v.current)}`}
                />
              ))}
            </Group>
          </>
        ) : all.length ? (
          <Muted style={{ fontSize: 15, textAlign: 'center', paddingVertical: 40 }}>No matches for “{query}”.</Muted>
        ) : (
          <>
            <SectionLabel>Get started</SectionLabel>
            <Group inset={56}>
              <ListRow icon="plus" color={t[cat.colorKey]} title={`Add ${cat.singular}`} subtitle={`No ${cat.label.toLowerCase()} yet`} chevron onPress={onAdd} />
              {(cat.id === 'stocks' || cat.id === 'mf') && onImport ? <ListRow icon="camera" color={t.accent} title="Import from a broker screenshot" subtitle={cat.id === 'mf' ? 'Read a fund\'s Holding details page on this phone' : 'Read a Holding details page on this phone'} chevron onPress={onImport} /> : null}
            </Group>
          </>
        )}

        {(cat.id === 'stocks' || cat.id === 'mf') && onImport && all.length ? (
          <Pressable onPress={onImport} accessibilityRole="button" style={{ paddingVertical: 18 }}>
            <Text style={{ color: t.accent, fontWeight: '600', textAlign: 'center', fontSize: 16 }}>Import from a broker screenshot</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      <FloatingAdd label={`Add ${cat.singular}`} onPress={onAdd} />
    </View>
  );
}

const styles = StyleSheet.create({
  search: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 16, marginTop: 14 },
  ratesHead: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  rateInput: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 9, fontSize: 15 },
});
