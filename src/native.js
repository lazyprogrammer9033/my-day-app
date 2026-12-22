// Thin wrapper around Capacitor plugins. Bundled to www/native.js by esbuild.
// In a plain browser (for previews) everything falls back to localStorage / downloads.
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';

const isNative = Capacitor.isNativePlatform();
const platform = Capacitor.getPlatform(); // ios | android | web
const MAIN = 'mydaytracker.json';
const PREV = 'mydaytracker.prev.json';
const PRE = 'mydaytracker.before-restore.json';
const LS = 'mydaytracker-store-v1';

async function rd(path) {
  try {
    const r = await Filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 });
    return typeof r.data === 'string' ? r.data : null;
  } catch (e) { return null; }
}
async function wr(path, text) {
  await Filesystem.writeFile({ path, data: text, directory: Directory.Data, encoding: Encoding.UTF8, recursive: true });
}
function parse(text) {
  try { const o = JSON.parse(text); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
}
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

// Load the newest readable copy: device file, then localStorage mirror, then yesterday's snapshot.
async function load() {
  const cands = [];
  if (isNative) { const a = parse(await rd(MAIN)); if (a) cands.push(a); }
  const b = parse(lsGet(LS)); if (b) cands.push(b);
  if (!cands.length && isNative) { const c = parse(await rd(PREV)); if (c) cands.push(c); }
  cands.sort((x, y) => String(y.savedAt || '').localeCompare(String(x.savedAt || '')));
  return cands[0] || null;
}

let chain = Promise.resolve();
let prevDay = lsGet(LS + '-prevday') || '';
// Writes are queued so two saves never overlap. Once a day, the last file is kept as a snapshot first.
function save(store, todayKey) {
  const text = JSON.stringify(store);
  lsSet(LS, text);
  if (!isNative) return Promise.resolve();
  chain = chain.then(async () => {
    if (prevDay !== todayKey) {
      const cur = await rd(MAIN);
      if (cur && parse(cur)) await wr(PREV, cur);
      prevDay = todayKey; lsSet(LS + '-prevday', todayKey);
    }
    await wr(MAIN, text);
  }).catch(e => { console.error('save failed', e); throw e; });
  return chain;
}

async function keepBeforeRestore(store) {
  const t = JSON.stringify(store);
  lsSet(LS + '-pre', t);
  if (isNative) await wr(PRE, t);
}
async function readBeforeRestore() {
  if (isNative) { const a = parse(await rd(PRE)); if (a) return a; }
  return parse(lsGet(LS + '-pre'));
}

// Backup: write a JSON file and open the share sheet, so the person can pick
// "Save to Files" (iCloud Drive), Google Drive, email, and so on.
async function shareBackup(name, text) {
  if (!isNative) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    return true;
  }
  const r = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  try {
    await Share.share({ title: name, files: [r.uri], dialogTitle: 'Save your backup' });
    return true;
  } catch (e) {
    if (/cancel/i.test(String(e && (e.message || e)))) return false;
    throw e;
  }
}

async function notifPerm(ask) {
  if (!isNative) return false;
  try {
    const p = await LocalNotifications.checkPermissions();
    if (p.display === 'granted') return true;
    if (!ask || p.display === 'denied') return false;
    const r = await LocalNotifications.requestPermissions();
    return r.display === 'granted';
  } catch (e) { return false; }
}
// Replace every pending reminder with this list. Items: {id,title,body,at:Date} or {id,title,body,hour,minute} (daily).
async function setNotifs(list) {
  if (!isNative) return;
  if (!(await notifPerm(false))) return;
  const p = await LocalNotifications.getPending();
  if (p.notifications.length) await LocalNotifications.cancel({ notifications: p.notifications.map(n => ({ id: n.id })) });
  if (!list.length) return;
  await LocalNotifications.schedule({
    notifications: list.map(n => ({
      id: n.id, title: n.title, body: n.body,
      schedule: n.at ? { at: n.at, allowWhileIdle: true } : { on: { hour: n.hour, minute: n.minute }, allowWhileIdle: true },
    })),
  });
}

const haptic = () => { if (isNative) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}); };
const on = (ev, fn) => { if (isNative) App.addListener(ev, fn); };
const exitApp = () => { if (isNative) App.minimizeApp ? App.minimizeApp().catch(() => App.exitApp()) : App.exitApp(); };
const hideSplash = () => { if (isNative) SplashScreen.hide().catch(() => {}); };

// Photos in notes: one JPEG per id in the app's own folder. Notes keep only the id.
let photoBase = '';
const photoPath = id => 'photos/' + id + '.jpg';
if (isNative) (async () => {
  try { await Filesystem.mkdir({ path: 'photos', directory: Directory.Data, recursive: true }); } catch (e) { /* already there */ }
  try {
    photoBase = Capacitor.convertFileSrc((await Filesystem.getUri({ path: 'photos', directory: Directory.Data })).uri).replace(/\/$/, '');
    if (window.MyDay) window.MyDay.softRender();
  } catch (e) { console.error('photos unavailable', e); }
})();
const photo = {
  get ok() { return !!photoBase; },
  src: id => photoBase + '/' + id + '.jpg',
  async add(blob) {
    const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(blob); });
    const id = crypto.randomUUID();
    await Filesystem.writeFile({ path: photoPath(id), data, directory: Directory.Data, recursive: true });
    return id;
  },
  del: id => Filesystem.deleteFile({ path: photoPath(id), directory: Directory.Data }),
};

window.Native = { photo, isNative, platform, load, save, keepBeforeRestore, readBeforeRestore, shareBackup, notifPerm, setNotifs, haptic, on, exitApp, hideSplash };
