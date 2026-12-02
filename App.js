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
import DetailScreen from './src/screens/DetailScreen';
import AddMenu from './src/components/AddMenu';

function Menu({ visible, onClose, onAction, themePref, updateHint }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const Item = ({ label, action, danger, hint }) => (
    <Pressable accessibilityRole="button" onPress={() => { onClose(); setTimeout(() => onAction(action), 250); }}
      style={({ pressed }) => [styles.menuItem, { backgroundColor: pressed ? t.surface2 : 'transparent', borderColor: t.line }]}>
      <Text style={{ color: danger ? t.neg : t.text, fontSize: 16 }}>{label}</Text>
      {hint ? <Text style={{ color: t.muted, fontSize: 12, marginTop: 2 }}>{hint}</Text> : null}
    </Pressable>
  );
  const themeLabel = themePref === 'dark' ? 'Dark' : themePref === 'light' ? 'Light' : 'System';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, { backgroundColor: t.overlay }]} onPress={onClose}>
        <Pressable style={[styles.sheet, { backgroundColor: t.surface, paddingBottom: insets.bottom + 8 }]} onPress={() => {}}>
          <View style={[styles.grabber, { backgroundColor: t.line }]} />
          <Item label="Back up data" hint="Save a JSON file to Drive, email, WhatsApp…" action="backup" />
          <Item label="Restore from backup" hint="Replace data on this phone with a backup file" action="restore" />
          <Item label="Export all as CSV" hint="Open in Excel or Google Sheets" action="csvAll" />
          <Item label={`Theme: ${themeLabel}`} hint="Tap to switch System → Light → Dark" action="theme" />
          <Item label="Check for updates" hint={updateHint} action="update" />
          <Item label="Load sample data" action="sample" />
          <Item label="Clear all data" action="clear" danger />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Main() {
  const { state, prefs, ready, saveError, setPrefs, replaceAll } = useStore();
  const system = useColorScheme();
  const theme = palettes[prefs.theme || (system === 'dark' ? 'dark' : 'light')];
  // Navigation is a small stack: Home, then a list, then one holding.
  const [nav, setNav] = useState({ cat: null, id: null });
  const go = (cat, id = null) => setNav({ cat, id });
  const [form, setForm] = useState(null);
  const [queue, setQueue] = useState([]); // screenshot imports waiting for review
  const [busy, setBusy] = useState(null);
  const [menu, setMenu] = useState(false);
  const [addMenu, setAddMenu] = useState(false);
  const insets = useSafeAreaInsets();
  const { isUpdatePending } = useUpdateState();

  const goBack = () => {
    if (nav.id) go(nav.cat);
    else if (nav.cat) go(null);
  };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (nav.cat) { goBack(); return true; }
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
          Alert.alert('Text recognition failed', `${first.error}\n\nThis is a problem inside the app, not with your screenshot. You can still add the stock by hand with + Add.`);
        } else {
          const missing = first && first.analysis ? first.analysis.missing.join(', ') : '';
          Alert.alert(
            "Couldn't read the screenshot",
            `${missing ? `Could not find: ${missing}.\n\n` : ''}Use a screenshot of a stock's "Holding details" page with the name, prices, quantity and Breakdown list visible.`,
          );
        }
        return;
      }
      go('stocks');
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
    const apply = () => { replaceAll(sampleData()); go(null); };
    if (countHoldings(state) === 0) return apply();
    Alert.alert('Load sample data?', 'This replaces your current data. Back up first if you want to keep it.', [
      { text: 'Cancel', style: 'cancel' }, { text: 'Replace', style: 'destructive', onPress: apply },
    ]);
  };

  const restore = async () => {
    try {
      const next = await pickBackup();
      if (!next) return;
      const n = countHoldings(next);
      const apply = () => { replaceAll(next); go(null); Alert.alert('Restored', `${n} holdings restored.`); };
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
            Alert.alert("Couldn't check for updates", r.message + '\n\nCheck your internet connection and try again.');
          }
          break;
        }
        case 'clear':
          Alert.alert('Clear all data?', 'This deletes every holding and setting on this phone. Back up first if you want to keep them.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Delete everything', style: 'destructive', onPress: () => { replaceAll(emptyState()); go(null); } },
          ]);
          break;
        default:
      }
    } catch (e) {
      Alert.alert('Something went wrong', e.message);
    }
  };

  const cat = CATEGORIES.find((c) => c.id === nav.cat);
  const detailItem = cat && nav.id ? state.holdings[cat.id].find((x) => x.id === nav.id) : null;
  const title = !cat ? 'Investment Tracker' : detailItem ? detailItem[cat.titleKey] : cat.label;
  const openAddForm = (catId) => { go(catId); setForm({ catId }); };

  return (
    <ThemeContext.Provider value={theme}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: theme.bg, paddingTop: insets.top }}>
        <View style={styles.header}>
          {cat ? (
            <Pressable onPress={goBack} accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} style={styles.backBtn}>
              <Text style={{ color: theme.text, fontSize: 30, lineHeight: 32 }}>‹</Text>
            </Pressable>
          ) : null}
          <Text numberOfLines={1} style={[styles.appTitle, { color: theme.text, flex: 1 }]}>{title}</Text>
          {!cat ? (
            <Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Menu" hitSlop={10} style={[styles.menuBtn, { backgroundColor: theme.surface2 }]}>
              <Text style={{ color: theme.text, fontSize: 20, lineHeight: 22 }}>⋯</Text>
            </Pressable>
          ) : null}
        </View>
        {isUpdatePending ? (
          <Pressable onPress={() => restartApp()} accessibilityRole="button" accessibilityLabel="Restart to install the downloaded update"
            style={[styles.updateBar, { backgroundColor: theme.accent }]}>
            <Text style={{ color: theme.accentInk, fontWeight: '700', flex: 1 }}>A new version is ready</Text>
            <Text style={{ color: theme.accentInk, fontWeight: '700' }}>Restart ›</Text>
          </Pressable>
        ) : null}
        <View style={{ flex: 1 }}>
          {!ready ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={theme.accent} /></View>
          ) : cat && detailItem ? (
            <DetailScreen
              key={detailItem.id}
              cat={cat}
              id={detailItem.id}
              onEdit={() => setForm({ catId: cat.id, id: detailItem.id })}
              onDuplicate={() => { const { id, createdAt, updatedAt, ...rest } = detailItem; setForm({ catId: cat.id, prefill: rest }); }}
              onClosed={() => go(cat.id)}
            />
          ) : cat ? (
            <CategoryScreen key={cat.id} cat={cat} onOpen={(id) => go(cat.id, id)} onAdd={() => setForm({ catId: cat.id })} onImport={importScreenshots} />
          ) : (
            <Dashboard onOpenCat={(id) => go(id)} onAdd={() => setAddMenu(true)} onLoadSample={loadSample} onRestore={restore} onImport={importScreenshots} />
          )}
        </View>
      </View>
      <HoldingForm target={form} onClose={closeForm} />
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
        onAdd={openAddForm} onImport={importScreenshots} />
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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
  appTitle: { fontSize: 22, fontWeight: '800' },
  menuBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, paddingTop: 8 },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 6 },
  backBtn: { width: 34, height: 40, justifyContent: 'center', marginLeft: -6 },
  fab: { position: 'absolute', right: 16, bottom: 16, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  updateBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  busy: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  busyBox: { borderRadius: 16, paddingVertical: 24, paddingHorizontal: 32, alignItems: 'center' },
  menuItem: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
