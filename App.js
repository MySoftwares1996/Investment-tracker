import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Modal, Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { CATEGORIES } from './src/categories';
import { palettes, ThemeContext, useTheme } from './src/theme';
import { countHoldings, emptyState, sampleData, StoreProvider, useStore } from './src/store';
import { exportBackup, exportCSV, pickBackup } from './src/backup';
import { pickScreenshots, readStockScreenshot } from './src/importer/ocr';
import { buildStockTarget } from './src/importer/targets';
import { checkAndDownload, describeRunning, restartApp, useUpdateState } from './src/updates';
import Dashboard from './src/screens/Dashboard';
import CategoryScreen from './src/screens/CategoryScreen';
import HoldingForm from './src/components/HoldingForm';
import EntryForm from './src/components/EntryForm';
import DetailScreen from './src/screens/DetailScreen';
import MoreScreen from './src/screens/MoreScreen';
import BottomTabBar from './src/components/BottomTabBar';
import AddMenu from './src/components/AddMenu';
import { Group, ListRow } from './src/components/ui';

// Bottom tabs and the asset type each one shows.
const TAB_CAT = { stocks: 'stocks', funds: 'mf', gold: 'metals' };
const CAT_TAB = { stocks: 'stocks', mf: 'funds', metals: 'gold' };

/** The ⋯ sheet on Home: the same tools as the More tab. */
function Menu({ visible, onClose, onAction, themePref, updateHint }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const item = (title, action, extra = {}) => (
    <ListRow title={title} chevron onPress={() => { onClose(); setTimeout(() => onAction(action), 250); }} {...extra} />
  );
  const themeLabel = themePref === 'dark' ? 'Dark' : themePref === 'light' ? 'Light' : 'System';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: t.bg, paddingBottom: insets.bottom + 12 }]} onPress={() => {}}>
          <View style={[styles.grabber, { backgroundColor: t.line }]} />
          <Group>
            {item('Back up data', 'backup', { subtitle: 'Save a file to Drive, email or WhatsApp' })}
            {item('Restore from backup', 'restore')}
            {item('Export all as CSV', 'csvAll', { subtitle: 'Open in Excel or Google Sheets' })}
          </Group>
          <View style={{ height: 14 }} />
          <Group>
            {item('Appearance', 'theme', { value: themeLabel })}
            {item('Check for updates', 'update', { subtitle: updateHint })}
            {item('Load sample data', 'sample')}
          </Group>
          <View style={{ height: 14 }} />
          <Group>
            <ListRow title="Clear all data" destructive onPress={() => { onClose(); setTimeout(() => onAction('clear'), 250); }} />
          </Group>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Main() {
  const { state, prefs, ready, saveError, setPrefs, replaceAll } = useStore();
  const system = useColorScheme();
  const theme = palettes[prefs.theme || (system === 'dark' ? 'dark' : 'light')];
  // Navigation: one of five tabs, plus screens pushed on top (a list, then one holding).
  const [tab, setTab] = useState('home');
  const [stack, setStack] = useState([]);
  const [form, setForm] = useState(null);
  const [entry, setEntry] = useState(null); // New entry sheet: { assetClass, holdingId }
  const [queue, setQueue] = useState([]); // screenshot imports waiting for review
  const [busy, setBusy] = useState(null);
  const [menu, setMenu] = useState(false);
  const [addMenu, setAddMenu] = useState(false);
  const insets = useSafeAreaInsets();
  const { isUpdatePending } = useUpdateState();

  /** Stocks and funds are added with New entry; other types use their own form. */
  const addTo = (catId) => (catId === 'stocks' || catId === 'mf' ? setEntry({ assetClass: catId }) : setForm({ catId }));
  const goTab = (id) => { setTab(id); setStack([]); };
  const push = (screen) => setStack((s) => [...s, screen]);
  const pop = () => setStack((s) => s.slice(0, -1));
  /** Show a whole asset type: on its own tab when it has one, otherwise under More. */
  const showCat = (catId) => {
    if (CAT_TAB[catId]) goTab(CAT_TAB[catId]);
    else { setTab('more'); setStack([{ type: 'category', catId }]); }
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (stack.length) { pop(); return true; }
      if (tab !== 'home') { goTab('home'); return true; }
      return false;
    });
    return () => sub.remove();
  });

  useEffect(() => { if (saveError) Alert.alert('Storage problem', saveError); }, [saveError]);

  // Show the next review form from the import queue, or close the form when it is empty.
  const showNext = (items) => {
    setForm(items.length ? items[0] : null);
    setQueue(items.slice(1));
  };
  const closeForm = () => showNext(queue);

  const importScreenshots = async () => {
    try {
      const picked = await pickScreenshots();
      if (!picked.length) return;
      const results = [];
      for (let i = 0; i < picked.length; i++) {
        setBusy(`Reading screenshot ${i + 1} of ${picked.length}…`);
        results.push(await readStockScreenshot(picked[i].uri));
      }
      setBusy(null);
      const good = results.filter((r) => r.analysis && r.analysis.ok);
      const failed = results.filter((r) => !r.analysis || !r.analysis.ok);
      if (!good.length) {
        const first = failed[0];
        if (first && first.error) {
          // The text reader itself failed: that is an app problem, not a bad screenshot.
          Alert.alert('Text recognition failed', `${first.error}\n\nThis is a problem inside the app, not with your screenshot. You can still add the stock by hand with +.`);
        } else {
          const missing = first && first.analysis ? first.analysis.missing.join(', ') : '';
          Alert.alert(
            "Couldn't read the screenshot",
            `${missing ? `Could not find: ${missing}.\n\n` : ''}Use a screenshot of a stock's "Holding details" page with the name, prices, quantity and Breakdown list visible.`,
          );
        }
        return;
      }
      goTab('stocks');
      showNext(good.map((r, i) => buildStockTarget(state, r.analysis, { index: i + 1, total: good.length })));
      if (failed.length) {
        Alert.alert(`${failed.length} screenshot${failed.length > 1 ? 's' : ''} skipped`, 'They did not look like a stock holding-details page, or the text could not be read.');
      }
    } catch (e) {
      setBusy(null);
      Alert.alert('Import failed', e && e.message ? e.message : String(e));
    }
  };

  const loadSample = () => {
    const go = () => { replaceAll(sampleData()); goTab('home'); };
    if (countHoldings(state) === 0) return go();
    Alert.alert('Load sample data?', 'This replaces your current data. Back up first if you want to keep it.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Replace', style: 'destructive', onPress: go },
    ]);
  };

  const restore = async () => {
    try {
      const next = await pickBackup();
      if (!next) return;
      const n = countHoldings(next);
      const apply = () => { replaceAll(next); goTab('home'); Alert.alert('Restored', `${n} holdings restored.`); };
      if (countHoldings(state) === 0) return apply();
      Alert.alert('Restore backup?', `Replace your current ${countHoldings(state)} holdings with ${n} holdings from the backup?`, [
        { text: 'Cancel', style: 'cancel' }, { text: 'Replace', style: 'destructive', onPress: apply },
      ]);
    } catch (e) {
      Alert.alert('Restore failed', e.message);
    }
  };

  const onAction = async (action) => {
    try {
      switch (action) {
        case 'backup': await exportBackup(state); break;
        case 'restore': await restore(); break;
        case 'csvAll': await exportCSV(state, null); break;
        case 'theme': setPrefs((p) => ({ ...p, theme: p.theme === null || p.theme === undefined ? 'light' : p.theme === 'light' ? 'dark' : null })); break;
        case 'sample': loadSample(); break;
        case 'update': {
          setBusy('Checking for updates…');
          const r = await checkAndDownload();
          setBusy(null);
          if (r.status === 'disabled') {
            Alert.alert('Updates are not set up', 'This build was made without over-the-air updates, so new versions arrive as a new APK. See "Over-the-air updates" in the README to turn them on.');
          } else if (r.status === 'current') {
            Alert.alert('You are up to date', 'You already have the latest version.');
          } else if (r.status === 'ready') {
            Alert.alert('Update ready', 'The new version is downloaded. Restart the app to use it.', [
              { text: 'Later', style: 'cancel' }, { text: 'Restart now', onPress: () => restartApp() },
            ]);
          } else {
            Alert.alert("Couldn't check for updates", r.message);
          }
          break;
        }
        case 'clear':
          Alert.alert('Clear all data?', 'This deletes every holding and setting on this phone. Back up first if you want to keep them.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Delete everything', style: 'destructive', onPress: () => { replaceAll(emptyState()); goTab('home'); } },
          ]);
          break;
        default:
      }
    } catch (e) {
      Alert.alert('Something went wrong', e.message);
    }
  };

  // ---- which screen is showing
  const top = stack[stack.length - 1];
  const catById = (id) => CATEGORIES.find((c) => c.id === id);
  const themeLabel = prefs.theme === 'dark' ? 'Dark' : prefs.theme === 'light' ? 'Light' : 'System';
  const rootLabel = tab === 'home' ? 'Portfolio' : tab === 'more' ? 'More' : catById(TAB_CAT[tab]).label;
  const backLabel = (index) => {
    if (index === 0) return rootLabel;
    const below = stack[index - 1];
    return below.type === 'category' ? catById(below.catId).label : rootLabel;
  };

  let screen;
  if (!ready) {
    screen = <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={theme.accent} /></View>;
  } else if (top && top.type === 'detail') {
    const cat = catById(top.catId);
    const item = state.holdings[cat.id].find((x) => x.id === top.id);
    screen = (
      <DetailScreen
        key={top.id}
        cat={cat}
        id={top.id}
        back={backLabel(stack.length - 1)}
        onBack={pop}
        onEdit={() => setForm({ catId: cat.id, id: top.id })}
        onNewEntry={cat.id === 'stocks' || cat.id === 'mf' ? () => setEntry({ assetClass: cat.id, holdingId: top.id }) : undefined}
        onDuplicate={() => { if (item) { const { id, createdAt, updatedAt, ...rest } = item; setForm({ catId: cat.id, prefill: rest }); } }}
        onClosed={pop}
      />
    );
  } else if (top && top.type === 'category') {
    const cat = catById(top.catId);
    screen = (
      <CategoryScreen key={`s-${cat.id}`} cat={cat} back={backLabel(stack.length - 1)} onBack={pop}
        onOpen={(id) => push({ type: 'detail', catId: cat.id, id })} onAdd={() => addTo(cat.id)} onImport={importScreenshots} />
    );
  } else if (tab === 'home') {
    screen = (
      <Dashboard
        onOpenCat={(id) => push({ type: 'category', catId: id })}
        onMenu={() => setMenu(true)}
        onAdd={() => setAddMenu(true)}
        onLoadSample={loadSample}
        onRestore={restore}
        onImport={importScreenshots}
      />
    );
  } else if (tab === 'more') {
    screen = <MoreScreen onOpenCat={(id) => push({ type: 'category', catId: id })} onAction={onAction} themeLabel={themeLabel} updateHint={describeRunning()} />;
  } else {
    const cat = catById(TAB_CAT[tab]);
    screen = (
      <CategoryScreen key={`t-${cat.id}`} cat={cat} onOpen={(id) => push({ type: 'detail', catId: cat.id, id })}
        onAdd={() => addTo(cat.id)} onImport={importScreenshots} />
    );
  }

  return (
    <ThemeContext.Provider value={theme}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top }}>
        {isUpdatePending ? (
          <Pressable onPress={() => restartApp()} accessibilityRole="button" accessibilityLabel="Restart to install the downloaded update"
            style={[styles.updateBar, { backgroundColor: theme.accent }]}>
            <Text style={{ color: theme.accentInk, fontWeight: '700', flex: 1 }}>A new version is ready</Text>
            <Text style={{ color: theme.accentInk, fontWeight: '700' }}>Restart ›</Text>
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>{screen}</View>
        {top && top.type === 'detail' ? null : <BottomTabBar tab={tab} onChange={goTab} />}
      </View>
      <HoldingForm target={form} onClose={closeForm} />
      <EntryForm target={entry} onClose={() => setEntry(null)} onSaved={(tx) => { if (!entry || !entry.holdingId) showCat(tx.assetClass); }} onImport={importScreenshots} />
      <Modal visible={!!busy} transparent animationType="fade" onRequestClose={() => {}}>
        <View style={[styles.busy, { backgroundColor: theme.overlay }]}>
          <View style={[styles.busyBox, { backgroundColor: theme.surface }]}>
            <ActivityIndicator color={theme.accent} size="large" />
            <Text style={{ color: theme.text, marginTop: 12, fontSize: 15 }}>{busy}</Text>
            <Text style={{ color: theme.muted, marginTop: 4, fontSize: 12 }}>Processed on this phone</Text>
          </View>
        </View>
      </Modal>
      <AddMenu visible={addMenu} currentCat={null} onClose={() => setAddMenu(false)}
        onAdd={(catId) => { showCat(catId); setForm({ catId }); }} onEntry={() => setEntry({ assetClass: tab === 'funds' ? 'mf' : 'stocks' })} onImport={importScreenshots} />
      <Menu visible={menu} onClose={() => setMenu(false)} onAction={onAction} themePref={prefs.theme} updateHint={describeRunning()} />
    </ThemeContext.Provider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Main />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 8 },
  grabber: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 14 },
  updateBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  busy: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  busyBox: { borderRadius: 18, paddingVertical: 24, paddingHorizontal: 32, alignItems: 'center' },
});
