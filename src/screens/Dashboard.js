import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Calc from '../calc';
import { CATEGORIES } from '../categories';
import { useTheme } from '../theme';
import { countHoldings, rowsFor, useStore } from '../store';
import { fmtDate, money, moneyShort, pct, signed, today } from '../format';
import { FloatingAdd, Group, LargeTitle, ListRow, Muted, SectionLabel } from '../components/ui';

/** Home: net worth and one list of everything you own. */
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

  const empty = total === 0;
  const { perCat, all, soon } = data;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 100 }}>
        <LargeTitle>Portfolio</LargeTitle>

        <View style={[styles.hero, { backgroundColor: t.accent }]}>
          <Text style={{ color: t.accentInk, opacity: 0.85, fontSize: 13 }}>Net worth</Text>
          <Text style={[styles.heroValue, { color: t.accentInk }]} accessibilityLabel={`Net worth ${money(all.net)}`}>{moneyShort(all.net)}</Text>
          {empty ? (
            <Text style={{ color: t.accentInk, opacity: 0.9, fontSize: 14, marginTop: 2 }}>Add your first holding to see it grow here.</Text>
          ) : null}
          {all.invested > 0 ? (
            <View style={styles.heroPill}>
              <Text style={{ color: t.accentInk, fontSize: 12.5, fontWeight: '700' }}>
                {all.gain >= 0 ? '▲' : '▼'} {signed(Math.abs(all.gain), true).replace(/^[+−]/, '')} · {pct(all.gainPct, 1).replace('+', '')} overall
              </Text>
            </View>
          ) : null}
        </View>

        {empty ? (
          <>
            <SectionLabel>Get started</SectionLabel>
            <Group inset={56}>
              <ListRow icon="camera" color={t.accent} title="Import from a broker screenshot" subtitle="A stock or mutual fund, read on this phone" chevron onPress={onImport} />
              <ListRow icon="plus" color={t.c1} title="Add something by hand" subtitle="Stocks, funds, gold, property, EPF and more" chevron onPress={onAdd} />
              <ListRow icon="restore" color={t.c5} title="Restore from a backup" chevron onPress={onRestore} />
              <ListRow icon="dashboard" color={t.c6} title="Try it with sample data" subtitle="See how the app looks when it has data" chevron onPress={onLoadSample} />
            </Group>
          </>
        ) : null}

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
      <FloatingAdd label="Add" onPress={onAdd} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 22, padding: 18, shadowColor: '#1f8f6a', shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 5 },
  heroValue: { fontSize: 44, fontWeight: '800', letterSpacing: -1.2, marginVertical: 2 },
  heroPill: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.22)', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, marginTop: 4 },
});
