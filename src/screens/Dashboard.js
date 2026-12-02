import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Calc from '../calc';
import { CATEGORIES } from '../categories';
import { useTheme } from '../theme';
import { countHoldings, rowsFor, useStore } from '../store';
import { fmtDate, money, moneyShort, pct, signed, today } from '../format';
import { Button, CircleButton, Group, LargeTitle, ListRow, Muted, NavBar, SectionLabel } from '../components/ui';

/** Home: net worth and one list of everything you own. */
export default function Home({ onOpenCat, onMenu, onAdd, onLoadSample, onRestore, onImport }) {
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

  const nav = <NavBar right={<><CircleButton label="Add" onPress={onAdd}>+</CircleButton><CircleButton label="Menu" onPress={onMenu}>⋯</CircleButton></>} />;

  if (total === 0) {
    return (
      <View style={{ flex: 1 }}>
        {nav}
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
      {nav}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <LargeTitle>Portfolio</LargeTitle>

        <View style={[styles.hero, { backgroundColor: t.accent }]}>
          <Text style={{ color: t.accentInk, opacity: 0.85, fontSize: 13 }}>Net worth</Text>
          <Text style={[styles.heroValue, { color: t.accentInk }]} accessibilityLabel={`Net worth ${money(all.net)}`}>{moneyShort(all.net)}</Text>
          {all.invested > 0 ? (
            <View style={styles.heroPill}>
              <Text style={{ color: t.accentInk, fontSize: 12.5, fontWeight: '700' }}>
                {all.gain >= 0 ? '▲' : '▼'} {signed(Math.abs(all.gain), true).replace(/^[+−]/, '')} · {pct(all.gainPct, 1).replace('+', '')} overall
              </Text>
            </View>
          ) : null}
        </View>

        <SectionLabel>Assets</SectionLabel>
        <Group inset={56}>
          {perCat.map((x) => (
            <ListRow
              key={x.cat.id}
              icon={x.cat.icon}
              color={t[x.cat.colorKey]}
              title={x.cat.label}
              subtitle={x.n ? `${x.n} holding${x.n === 1 ? '' : 's'}` : 'Nothing yet'}
              value={x.n ? moneyShort(x.s.current) : undefined}
              chevron
              onPress={() => onOpenCat(x.cat.id)}
              accessibilityLabel={`${x.cat.label}, ${x.n} holdings, ${moneyShort(x.s.current)}`}
            />
          ))}
        </Group>
        {all.liability > 0 ? <Muted style={{ marginTop: 8, marginLeft: 16 }}>Net worth is after {moneyShort(all.liability)} of property loans.</Muted> : null}

        {soon.length ? (
          <>
            <SectionLabel>Coming up</SectionLabel>
            <Group>
              {soon.map((m) => (
                <ListRow key={m.x.id} title={m.x.name}
                  subtitle={m.days < 0 ? `Matured ${-m.days} days ago` : m.days === 0 ? 'Matures today' : `${fmtDate(m.x.maturityDate)} · in ${m.days} days`}
                  value={m.x.currentValue !== undefined ? moneyShort(Calc.num(m.x.currentValue)) : undefined} />
              ))}
            </Group>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 22, padding: 18, shadowColor: '#1f8f6a', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  heroValue: { fontSize: 44, fontWeight: '800', letterSpacing: -1.2, marginVertical: 2 },
  heroPill: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, marginTop: 4 },
  emptyWrap: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  emptyTitle: { fontSize: 26, fontWeight: '800', textAlign: 'center', marginBottom: 12 },
  emptyBtn: { marginBottom: 10 },
});
