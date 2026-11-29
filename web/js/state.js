// Zustand und Bearbeitungsfunktionen (Port der Logik aus EditorViewModel.kt)
import { newProject, isEmpty, uid, clamp, listOf, find, laneOf, setLane, endOf, totalMs, KINDS, allMediaIds, DEFAULT_SUBSTYLE } from './model.js';
import { dbGet, dbPut, dbDel, dbAll } from './db.js';

export const S = {
  project: newProject(), pos: 0, playing: false, loop: false,
  sel: null,            // {kind,id}
  trackSel: null,       // {kind,lane}
  hold: false,          // Nutzer bewegt gerade die Zeitleiste (Wiedergabe wartet)
  rowH: (() => { try { return +localStorage.getItem('cutlab-rowh') || 30; } catch (e) { return 30; } })(),
  magnet: (() => { try { return localStorage.getItem('cutlab-magnet') !== '0'; } catch (e) { return true; } })(),     // Andocken an Clip-Anfaenge/-Enden
  zoom: 60,             // Pixel pro Sekunde
  undo: [], redoLock: 0, lastLive: 0,
  engine: null, presets: [], defaultPreset: null,
  listeners: new Set(), fullscreen: false
};
export const on = fn => S.listeners.add(fn);
export function emit(what = 'all') { S.listeners.forEach(f => f(what)); scheduleSave(); }

const clone = o => JSON.parse(JSON.stringify(o));
export const total = () => totalMs(S.project);

// ---- Rueckgaengig ----
export function snap() { S.undo.push(clone(S.project)); if (S.undo.length > 50) S.undo.shift(); }
export function live(fn) {
  const now = performance.now();
  if (now - S.lastLive > 700) snap();
  S.lastLive = now;
  fn(S.project);
  emit('live');
}
export function change(fn) { snap(); fn(S.project); emit(); }
export function undo() {
  const p = S.undo.pop();
  if (!p) return;
  S.project = p; S.sel = null; S.trackSel = null;
  S.pos = Math.min(S.pos, total());
  emit();
}
export function select(sel) { S.sel = sel; S.trackSel = null; emit('sel'); }
export function selectTrack(kind, lane) { S.sel = null; S.trackSel = { kind, lane }; emit('sel'); }
export const selectedItem = () => (S.sel ? find(S.project, S.sel.kind, S.sel.id) : null);

// ---- Speichern ----
let saveTimer = 0;
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 600); }
export async function saveNow() {
  const p = S.project;
  try {
    let thumb = null;
    if (S.engine && !S.playing && p.clips.length + p.videos.length + p.images.length + p.texts.length > 0) {
      const cv = S.engine.canvas, t = document.createElement('canvas');
      t.width = 90; t.height = Math.round(90 * cv.height / cv.width);
      t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height);
      thumb = t.toDataURL('image/jpeg', 0.6);
    }
    const old = await dbGet('projects', p.id);
    await dbPut('projects', p.id, { id: p.id, name: p.name, updated: Date.now(), thumb: thumb || (old && old.thumb) || null, data: clone(p), total: totalMs(p) });
    await dbPut('meta', 'last', p.id);
  } catch (e) { console.warn('Speichern fehlgeschlagen', e); }
}

export async function loadProject(id) {
  const rec = await dbGet('projects', id);
  if (!rec) return false;
  await openData(rec.data);
  return true;
}
export async function openData(data) {
  const p = Object.assign(newProject(), data);
  S.playing = false; S.engine.pauseAll();
  // Medien laden
  for (const l of S.engine.media.keys()) S.engine.removeMedia(l);
  const missing = [];
  for (const mid of allMediaIds(p)) {
    const m = await dbGet('media', mid);
    if (m) { try { await S.engine.addMedia(mid, m.blob, m.name); } catch (e) { missing.push(mid); } } else missing.push(mid);
  }
  p.clips = p.clips.filter(i => !missing.includes(i.mid)); p.videos = p.videos.filter(i => !missing.includes(i.mid));
  p.images = p.images.filter(i => !missing.includes(i.mid)); p.audios = p.audios.filter(i => !missing.includes(i.mid));
  S.project = p; S.undo = []; S.sel = null; S.trackSel = null; S.pos = 0;
  S.engine.prune(p);
  emit();
}
export async function newProj() {
  if (!isEmpty(S.project)) await saveNow();
  const p = newProject('Neues Projekt');
  if (S.defaultPreset) { const pr = S.presets.find(x => x.name === S.defaultPreset); if (pr) p.subStyle = clone(pr.style); }
  await openData(p);
  await saveNow();
}
export async function listProjects() { return (await dbAll('projects')).sort((a, b) => b.updated - a.updated); }
export async function deleteProject(id) {
  const rec = await dbGet('projects', id);
  if (rec) for (const mid of allMediaIds(rec.data)) await dbDel('media', mid);
  await dbDel('projects', id);
}
export async function renameProject(id, name) {
  if (id === S.project.id) { S.project.name = name; emit(); return; }
  const rec = await dbGet('projects', id);
  if (rec) { rec.name = name; rec.data.name = name; await dbPut('projects', id, rec); }
}
export async function loadPresets() {
  const r = await dbGet('meta', 'presets');
  if (r) { S.presets = r.list || []; S.defaultPreset = r.def || null; }
}
const persistPresets = () => dbPut('meta', 'presets', { list: S.presets, def: S.defaultPreset });
export function savePreset(name) {
  S.presets = S.presets.filter(p => p.name !== name).concat([{ name, style: clone(S.project.subStyle) }]);
  persistPresets(); emit('presets');
}
export function deletePreset(name) { S.presets = S.presets.filter(p => p.name !== name); if (S.defaultPreset === name) S.defaultPreset = null; persistPresets(); emit('presets'); }
export function toggleDefaultPreset(name) { S.defaultPreset = S.defaultPreset === name ? null : name; persistPresets(); emit('presets'); }
export function applyPreset(pr) { change(p => { p.subStyle = clone(pr.style); }); }

// ---- Spuren ----
export function maxLane(p, kind, exceptId) {
  let m = -1;
  listOf(p, kind).forEach(i => { if (i.id !== exceptId) m = Math.max(m, laneOf(kind, i)); });
  return m;
}
function freeLane(p, kind, start, end) {
  const L = listOf(p, kind);
  for (let l = 0; l <= maxLane(p, kind) + 1; l++) {
    if (!L.some(i => laneOf(kind, i) === l && i.startMs < end && endOf(i) > start)) return l;
  }
  return 0;
}
export function compactLanes(p) {
  for (const kind of ['video', 'text', 'image', 'audio']) {
    const L = listOf(p, kind), key = KINDS[kind].lane;
    const lanes = [...new Set(L.map(i => i[key]))].sort((a, b) => a - b);
    L.forEach(i => { i[key] = lanes.indexOf(i[key]); });
  }
}

// Ueberlappen = Ueberschreiben (wie DaVinci): der darunter liegende Clip wird gekuerzt oder geteilt
export function overwrite(p, kind, id) {
  if (kind === 'sub') return;
  const L = listOf(p, kind);
  const it = L.find(i => i.id === id);
  if (!it) return;
  const lane = laneOf(kind, it), s = it.startMs, e = endOf(it);
  for (const o of [...L]) {
    if (o === it || laneOf(kind, o) !== lane) continue;
    const os = o.startMs, oe = endOf(o);
    if (oe <= s || os >= e) continue;
    if (os >= s && oe <= e) L.splice(L.indexOf(o), 1);
    else if (os < s && oe > e) {
      const right = clone(o); right.id = uid(); right.startMs = e; right.durMs = oe - e;
      if (o.inMs != null) right.inMs = o.inMs + (e - os);
      o.durMs = s - os; L.push(right);
    } else if (os < s) o.durMs = s - os;
    else { const cut = e - os; o.startMs = e; o.durMs -= cut; if (o.inMs != null) o.inMs += cut; }
  }
}

// ---- Hinzufuegen ----
async function importFile(file) {
  const mid = String(uid());
  const m = await S.engine.addMedia(mid, file, file.name);
  await dbPut('media', mid, { blob: file, name: file.name });
  return m;
}
export async function addVideos(files) {
  const added = [];
  for (const f of files) {
    try {
      const m = await importFile(f);
      change(p => {
        const start = p.clips.reduce((t, c) => Math.max(t, c.startMs + c.durMs), 0);
        const c = { id: uid(), mid: m.mid, startMs: start, inMs: 0, durMs: m.dur, srcMs: m.dur, gainDb: 0, aspect: m.w / m.h || 0.5625 };
        p.clips.push(c); added.push(c);
      });
      S.engine.ensureThumbs(m.mid);
    } catch (e) { return `„${f.name}“ konnte nicht gelesen werden (${e.message}).`; }
  }
  if (added.length) { S.pos = added[0].startMs; emit(); }
  return null;
}
export async function addOverlayVideo(file, newLane = true) {
  try {
    const m = await importFile(file);
    change(p => {
      const dur = m.dur, start = S.pos;
      p.videos.push({
        id: uid(), mid: m.mid, track: newLane ? maxLane(p, 'video') + 1 : freeLane(p, 'video', start, start + dur),
        startMs: start, inMs: 0, durMs: dur, srcMs: dur, x: 0.5, y: 0.5, scale: 0.5, aspect: m.w / m.h || 0.5625,
        muted: false, gainDb: 0, fadeMs: 0
      });
      S.sel = { kind: 'video', id: p.videos[p.videos.length - 1].id };
    });
    S.engine.ensureThumbs(m.mid);
  } catch (e) { return `Datei konnte nicht gelesen werden (${e.message}).`; }
  return null;
}
export async function addImage(file, newLane) {
  try {
    const m = await importFile(file);
    change(p => {
      const start = S.pos, dur = 3000;
      p.images.push({ id: uid(), mid: m.mid, startMs: start, durMs: dur, x: 0.5, y: 0.5, scale: 0.4, lane: newLane ? maxLane(p, 'image') + 1 : freeLane(p, 'image', start, start + dur) });
      S.sel = { kind: 'image', id: p.images[p.images.length - 1].id };
    });
  } catch (e) { return 'Bild konnte nicht gelesen werden.'; }
  return null;
}
export async function addAudio(file, newLane) {
  try {
    const m = await importFile(file);
    change(p => {
      const start = S.pos;
      p.audios.push({ id: uid(), mid: m.mid, name: file.name, startMs: start, inMs: 0, durMs: m.dur, srcMs: m.dur, gainDb: 0, lane: newLane ? maxLane(p, 'audio') + 1 : freeLane(p, 'audio', start, start + m.dur) });
      S.sel = { kind: 'audio', id: p.audios[p.audios.length - 1].id };
    });
  } catch (e) { return 'Audiodatei konnte nicht gelesen werden.'; }
  return null;
}
export function addText(newLane) {
  let id;
  change(p => {
    const start = S.pos, dur = 3000;
    id = uid();
    p.texts.push({ id, text: 'Text', startMs: start, durMs: dur, x: 0.5, y: 0.5, size: 0.06, color: '#ffffff', outline: '#000000', lane: newLane ? maxLane(p, 'text') + 1 : freeLane(p, 'text', start, start + dur) });
    S.sel = { kind: 'text', id };
  });
  return id;
}

// ---- Teilen / Loeschen ----
export function split() {
  const p = S.project, t = S.pos;
  let kind, it;
  if (S.sel) { kind = S.sel.kind; it = find(p, kind, S.sel.id); }
  else { kind = 'clip'; it = p.clips.find(c => t > c.startMs && t < c.startMs + c.durMs); }
  if (!it || kind === 'sub') return 'Wähle ein Element aus, das du teilen willst.';
  if (!(t > it.startMs + 100 && t < endOf(it) - 100)) return 'Der Abspielkopf (rote Linie) muss innerhalb des Elements liegen.';
  change(pr => {
    const a = find(pr, kind, it.id), right = clone(a);
    right.id = uid(); right.startMs = t; right.durMs = endOf(a) - t;
    if (a.inMs != null) right.inMs = a.inMs + (t - a.startMs);
    a.durMs = t - a.startMs;
    listOf(pr, kind).push(right);
    S.sel = { kind, id: right.id };
  });
  return null;
}
export function deleteSelected() {
  if (!S.sel) return;
  const { kind, id } = S.sel;
  change(p => { const L = listOf(p, kind); L.splice(L.findIndex(i => i.id === id), 1); S.sel = null; compactLanes(p); });
}
export function deleteTrack(kind, lane) {
  change(p => {
    const L = listOf(p, kind);
    for (let i = L.length - 1; i >= 0; i--) if (laneOf(kind, L[i]) === lane) L.splice(i, 1);
    S.sel = null; S.trackSel = null; compactLanes(p);
  });
}
export function trackItems(kind, lane) { return listOf(S.project, kind).filter(i => laneOf(kind, i) === lane); }

// ---- Untertitel ----
export function setSubs(subs) { change(p => { p.subs = subs; p.subsOrig = JSON.parse(JSON.stringify(subs)); }); }      // subsOrig = Stand der automatischen Erzeugung (zum Zuruecksetzen)
export const aspectOf = () => S.project.aspect;
export { DEFAULT_SUBSTYLE, clamp, setLane };
