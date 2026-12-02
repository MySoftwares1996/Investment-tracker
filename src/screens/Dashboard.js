import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Calc from '../calc';
import { CATEGORIES } from '../categories';
import { useTheme, toneColor } from '../theme';
import { countHoldings, rowsFor, useStore } from '../store';
import { fmtDate, money, moneyShort, pct, signed, today } from '../format';
import { Button, Card, Donut, Dot, H3, Kpi, Muted, Row } from '../components/ui';

function KV({ left, right, rightColor, sub }) {
  const t = useTheme();
  return (
    <Row style={[styles.kv, { borderColor: t.line }]}>
      <View style={{ flex: 1, paddingRight: 10 }}>
        <Text style={{ color: t.text, fontSize: 14 }} numberOfLines={1}>{left}</Text>
        {sub ? <Muted style={{ fontSize: 12 }} numberOfLines={1}>{sub}</Muted> : null}
      </View>
      <Text style={{ color: rightColor || t.text, fontSize: 14, fontWeight: '700' }}>{right}</Text>
    </Row>
  );
}

export default function Dashboard({ onGoto, onLoadSample, onRestore, onImport }) {
  const t = useTheme();
  const { state } = useStore();
  const total = countHoldings(state);

  const data = useMemo(() => {
    const perCat = CATEGORIES.map((cat) => {
      const rows = rowsFor(state, cat);
      return { cat, rows, s: Calc.summarize(rows.map((r) => r.v)) };
    });
    const all = Calc.summarize(perCat.map((x) => x.s));
    const h = state.holdings;
    const flows = {
      sip: h.mf.reduce((a, x) => a + Calc.num(x.sipAmount), 0),
      epf: h.epf.filter((x) => !x.status || x.status === 'Active').reduce((a, x) => a + Calc.num(x.monthlyEmployee) + Calc.num(x.monthlyEmployer), 0),
      other: h.others.reduce((a, x) => a + Calc.num(x.monthly), 0),
      emi: h.property.reduce((a, x) => a + Calc.num(x.emi), 0),
      rent: h.property.reduce((a, x) => a + Calc.num(x.rent), 0),
    };
    const movers = [];
    perCat.forEach(({ cat, rows }) => rows.forEach((r) => {
      if (r.v.invested > 0 && Math.abs(r.v.gain) > 0.5) movers.push({ cat, name: r.item[cat.titleKey], gain: r.v.gain, gainPct: r.gainPct, id: r.item.id });
    }));
    movers.sort((a, b) => b.gain - a.gain);
    const maturities = h.others
      .filter((x) => Calc.toDate(x.maturityDate))
      .map((x) => ({ x, days: Calc.daysBetween(today(), x.maturityDate) }))
      .filter((m) => m.days <= 180)
      .sort((a, b) => a.days - b.days);
    return {
      perCat, all, flows, maturities,
      gainers: movers.filter((m) => m.gain > 0).slice(0, 5),
      losers: movers.filter((m) => m.gain < 0).slice(-5).reverse(),
    };
  }, [state]);

  if (total === 0) {
    return (
      <ScrollView contentContainerStyle={styles.emptyWrap}>
        <Text style={[styles.emptyTitle, { color: t.text }]}>Track everything you own in one place</Text>
        <Muted style={{ fontSize: 15, textAlign: 'center', marginBottom: 24, lineHeight: 22 }}>
          Add your stocks, mutual funds, gold & silver, property, EPF and other investments using the tabs above.
          Everything is stored on this phone only.
        </Muted>
        <Button title="Add your first holding" variant="primary" onPress={() => onGoto('stocks')} style={styles.emptyBtn} />
        {onImport ? <Button title="Import a stock from a screenshot" onPress={onImport} style={styles.emptyBtn} /> : null}
        <Button title="Load sample data to explore" onPress={onLoadSample} style={styles.emptyBtn} />
        <Button title="Restore from a backup" onPress={onRestore} style={styles.emptyBtn} />
      </ScrollView>
    );
  }

  const { perCat, all, flows, maturities, gainers, losers } = data;
  const parts = perCat.map((x) => ({ label: x.cat.label, value: x.s.current, color: t[x.cat.colorKey] }));
  const metalsNeedRates = state.holdings.metals.length > 0 && !(Calc.num(state.settings.goldRate) > 0 || Calc.num(state.settings.silverRate) > 0);
  const share = (v) => (all.current > 0 ? ((v / all.current) * 100).toFixed(1) : '0.0') + '%';

  return (
    <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
      {metalsNeedRates ? (
        <Pressable onPress={() => onGoto('metals')} style={[styles.notice, { backgroundColor: t.accentSoft }]}>
          <Text style={{ color: t.text }}>Gold & silver are valued at cost until you enter today's rates. <Text style={{ color: t.accent, fontWeight: '700' }}>Set rates →</Text></Text>
        </Pressable>
      ) : null}

      <View style={styles.kpis}>
        <Kpi feature label="Net worth" value={moneyShort(all.net)} sub={money(all.net)} style={{ flexBasis: '100%' }} />
        <Kpi label="Current value" value={moneyShort(all.current)} sub={`${total} holdings`} />
        <Kpi label="Invested" value={moneyShort(all.invested)} />
        <Kpi label="Total gain" value={signed(all.gain, true)} valueColor={toneColor(t, all.gain)} sub={pct(all.gainPct)} subColor={toneColor(t, all.gain)} />
        <Kpi label="Loans" value={moneyShort(all.liability)} sub="Property loans" />
      </View>

      <Card style={{ marginTop: 8 }}>
        <H3>Asset allocation</H3>
        <Row style={{ flexWrap: 'wrap' }}>
          <Donut parts={parts} total={all.current} centerLabel="ASSETS" centerValue={moneyShort(all.current)} size={150} />
          <View style={{ flex: 1, minWidth: 150, paddingLeft: 12 }}>
            {perCat.filter((x) => x.rows.length).map((x) => (
              <Row key={x.cat.id} style={{ paddingVertical: 4 }}>
                <Dot color={t[x.cat.colorKey]} />
                <Text style={{ color: t.text, flex: 1 }} numberOfLines={1}>{x.cat.label}</Text>
                <Text style={{ color: t.text, fontWeight: '700' }}>{share(x.s.current)}</Text>
              </Row>
            ))}
          </View>
        </Row>
      </Card>

      <Card>
        <H3>By asset class</H3>
        {perCat.map((x) => (
          <Pressable key={x.cat.id} onPress={() => onGoto(x.cat.id)} accessibilityRole="button" accessibilityLabel={`Open ${x.cat.label}`}>
            <Row style={[styles.kv, { borderColor: t.line }]}>
              <Dot color={t[x.cat.colorKey]} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: t.text, fontWeight: '600' }}>{x.cat.label}</Text>
                <Muted style={{ fontSize: 12 }}>{x.rows.length} holding{x.rows.length === 1 ? '' : 's'} · invested {moneyShort(x.s.invested)}</Muted>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: t.text, fontWeight: '700' }}>{moneyShort(x.s.current)}</Text>
                <Text style={{ color: toneColor(t, x.s.gain), fontSize: 12 }}>{signed(x.s.gain, true)} · {pct(x.s.gainPct, 1)}</Text>
              </View>
              <Text style={{ color: t.muted, marginLeft: 8 }}>›</Text>
            </Row>
          </Pressable>
        ))}
        <Row style={{ paddingTop: 10 }}>
          <Text style={{ color: t.text, fontWeight: '800', flex: 1 }}>Total</Text>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: t.text, fontWeight: '800' }}>{money(all.current)}</Text>
            <Text style={{ color: toneColor(t, all.gain), fontSize: 12 }}>{signed(all.gain)} · {pct(all.gainPct)}</Text>
          </View>
        </Row>
      </Card>

      <Card>
        <H3>Monthly cash flow</H3>
        {flows.sip + flows.epf + flows.other + flows.emi + flows.rent === 0 ? (
          <Muted>Add SIP amounts, EPF contributions, EMIs or rent to see your monthly commitments.</Muted>
        ) : (
          <>
            {flows.sip > 0 ? <KV left="Mutual fund SIPs" right={money(flows.sip)} /> : null}
            {flows.epf > 0 ? <KV left="EPF (you + employer)" right={money(flows.epf)} /> : null}
            {flows.other > 0 ? <KV left="Other monthly contributions" right={money(flows.other)} /> : null}
            {flows.emi > 0 ? <KV left="Home loan EMIs" right={money(flows.emi)} rightColor={t.neg} /> : null}
            {flows.rent > 0 ? <KV left="Rental income" right={money(flows.rent)} rightColor={t.pos} /> : null}
          </>
        )}
      </Card>

      <Card>
        <H3>Upcoming maturities</H3>
        {maturities.length ? maturities.map((m) => (
          <KV key={m.x.id} left={m.x.name} sub={m.x.type}
            right={`${fmtDate(m.x.maturityDate)} · ${m.days < 0 ? `matured ${-m.days}d ago` : m.days === 0 ? 'today' : `in ${m.days}d`}`}
            rightColor={m.days < 0 ? t.neg : m.days <= 30 ? t.warn : t.text} />
        )) : <Muted>Nothing maturing in the next 6 months.</Muted>}
      </Card>

      <Card>
        <H3>Top gainers</H3>
        {gainers.length ? gainers.map((m) => (
          <KV key={m.id} left={m.name} sub={m.cat.label} right={`${signed(m.gain, true)}  ${pct(m.gainPct, 1)}`} rightColor={t.pos} />
        )) : <Muted>None yet.</Muted>}
      </Card>

      <Card>
        <H3>Top losers</H3>
        {losers.length ? losers.map((m) => (
          <KV key={m.id} left={m.name} sub={m.cat.label} right={`${signed(m.gain, true)}  ${pct(m.gainPct, 1)}`} rightColor={t.neg} />
        )) : <Muted>None – nice!</Muted>}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  kpis: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  kv: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  notice: { borderRadius: 10, padding: 12, marginBottom: 12 },
  emptyWrap: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  emptyTitle: { fontSize: 24, fontWeight: '800', textAlign: 'center', marginBottom: 12 },
  emptyBtn: { marginBottom: 10 },
});
