import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Calc from '../calc';
import { CATEGORIES } from '../categories';
import { useTheme, toneColor } from '../theme';
import { countHoldings, rowsFor, useStore } from '../store';
import { fmtDate, money, moneyShort, pct, signed, today } from '../format';
import TabIcon from '../components/TabIcon';
import { Button, Dock, Muted } from '../components/ui';

/** Home: net worth and one plain list of what you own. */
export default function Home({ onOpenCat, onAdd, onLoadSample, onRestore, onImport }) {
  const t = useTheme();
  const { state } = useStore();
  const total = countHoldings(state);

  const data = useMemo(() => {
    const perCat = CATEGORIES.map((cat) => {
      const rows = rowsFor(state, cat);
      return { cat, n: rows.length, s: Calc.summarize(rows.map((r) => r.v)) };
    });
    const all = Calc.summarize(perCat.map((x) => x.s));
    const soon = state.holdings.others
      .filter((x) => Calc.toDate(x.maturityDate))
      .map((x) => ({ x, days: Calc.daysBetween(today(), x.maturityDate) }))
      .filter((m) => m.days <= 60)
      .sort((a, b) => a.days - b.days);
    return { perCat, all, soon };
  }, [state]);

  if (total === 0) {
    return (
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.emptyWrap}>
          <Text style={[styles.emptyTitle, { color: t.text }]}>Everything you own, in one place</Text>
          <Muted style={{ fontSize: 15, textAlign: 'center', marginBottom: 24, lineHeight: 22 }}>
            Stocks, mutual funds, gold and silver, property, EPF and more. Saved on this phone only.
          </Muted>
          <Button title="Import a stock from a screenshot" variant="primary" onPress={onImport} style={styles.emptyBtn} />
          <Button title="Add something by hand" onPress={onAdd} style={styles.emptyBtn} />
          <Button title="Restore from a backup" onPress={onRestore} style={styles.emptyBtn} />
          <Pressable onPress={onLoadSample} accessibilityRole="button" style={{ padding: 12 }}>
            <Text style={{ color: t.accent, textAlign: 'center', fontWeight: '600' }}>Try it with sample data</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  const { perCat, all, soon } = data;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24 }}>
        <Muted>Net worth</Muted>
        <Text style={[styles.big, { color: t.text }]} accessibilityLabel={`Net worth ${money(all.net)}`}>{moneyShort(all.net)}</Text>
        {all.invested > 0 ? (
          <Text style={{ color: toneColor(t, all.gain), fontSize: 14, fontWeight: '600' }}>
            {signed(all.gain, true)} · {pct(all.gainPct, 1)} overall
          </Text>
        ) : null}

        <View style={{ marginTop: 14 }}>
          {perCat.map((x) => (
            <Pressable
              key={x.cat.id}
              onPress={() => onOpenCat(x.cat.id)}
              accessibilityRole="button"
              accessibilityLabel={`${x.cat.label}, ${x.n} holdings, ${moneyShort(x.s.current)}`}
              style={({ pressed }) => [styles.row, { borderColor: t.line, opacity: pressed ? 0.6 : 1 }]}
            >
              <View style={[styles.icon, { backgroundColor: `${t[x.cat.colorKey]}26` }]}>
                <TabIcon name={x.cat.icon} color={t[x.cat.colorKey]} size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{x.cat.label}</Text>
                <Muted>{x.n ? `${x.n} holding${x.n === 1 ? '' : 's'}` : 'Nothing yet'}</Muted>
              </View>
              {x.n ? <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{moneyShort(x.s.current)}</Text> : null}
              <Text style={{ color: t.muted, fontSize: 20, marginLeft: 8 }}>›</Text>
            </Pressable>
          ))}
        </View>

        {all.liability > 0 ? <Muted style={{ marginTop: 10 }}>Net worth is after {moneyShort(all.liability)} of property loans.</Muted> : null}

        {soon.length ? (
          <View style={{ marginTop: 18 }}>
            <Text style={{ color: t.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 4 }}>COMING UP</Text>
            {soon.map((m) => (
              <View key={m.x.id} style={[styles.soon, { borderColor: t.line }]}>
                <Text style={{ color: t.text, flex: 1 }} numberOfLines={1}>{m.x.name}</Text>
                <Text style={{ color: m.days < 0 ? t.neg : m.days <= 30 ? t.warn : t.muted, fontWeight: '600' }}>
                  {m.days < 0 ? `matured ${-m.days}d ago` : m.days === 0 ? 'today' : `${fmtDate(m.x.maturityDate)} · ${m.days}d`}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
      <Dock><Button title="+ Add" variant="primary" onPress={onAdd} style={{ flex: 1 }} /></Dock>
    </View>
  );
}

const styles = StyleSheet.create({
  big: { fontSize: 42, fontWeight: '800', letterSpacing: -1, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  icon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  soon: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth },
  emptyWrap: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  emptyTitle: { fontSize: 26, fontWeight: '800', textAlign: 'center', marginBottom: 12 },
  emptyBtn: { marginBottom: 10 },
});
