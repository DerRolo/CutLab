import { S, on, emit, snap, live, change, undo, select, selectedItem, split, deleteSelected, addVideos, addOverlayVideo, addImage, addAudio, addText, newProj, loadProject, loadPresets, saveNow, setSubs, renameProject, total } from './state.js';
import { ASPECTS, isEmpty, fmtTime, clamp, find, evenWords, kindOfFile, xinv, xform, xbounds, isXform } from './model.js';
import { Engine } from './engine.js';
import { initInspector } from './inspector.js';
import { initTimeline } from './timeline.js';
import { renderPanel, syncPanel, openProjects, openSubList, HELP } from './panels.js';
import { ic, infoBtn, modal, alertBox, confirmBox, promptBox, infoDialog, vibrate, esc } from './ui.js';
import { MODELS, LANGS, generate, isIOS, isMobile, defaultLang, turboOk, hasWebGPU } from './subs.js';
import { exportVideo, saveFile } from './exporter.js';
import { VERSION, U, checkUpdate, applyUpdate } from './updater.js';
import { dbGet } from './db.js';

const $ = s => document.querySelector(s);
const engine = new Engine($('#cv'));
{ const x = document.createElement('canvas'); x.id = 'cvx'; $('#stage').appendChild(x); engine.setChrome(x); }
const insp = initInspector($('#insp'), $('#btnInsp'), engine, () => dirty(), () => { pv.z = 1; pv.x = pv.y = 0; applyPv(); });
S.engine = engine;

// ---------- Statische Oberflaeche ----------
$('#btnMenu').innerHTML = ic('menu', 24);
$('#penIc').innerHTML = ic('edit', 16);
$('#btnExport').innerHTML = ic('download', 20) + ' Export';
$('#btnLoop').innerHTML = ic('repeat');
$('#btnMaster').innerHTML = ic('volume', 22);
$('#btnZoomOut').innerHTML = ic('zoomout');
$('#btnInsp').innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z"/></svg>';
$('#btnZoomIn').innerHTML = ic('zoomin');
$('#btnRowH').innerHTML = ic('layers');
$('#btnFitAll').innerHTML = ic('fit');
$('#btnFs').innerHTML = ic('fullscreen');
$('#btnFsExit').innerHTML = ic('fullscreen_exit', 24);
$('#editbar').innerHTML = `<button class="tb" data-a="split">${ic('cut', 18)} Teilen</button><button class="tb" data-a="del">${ic('delete', 18)} Löschen</button><button class="tb" data-a="undo">${ic('undo', 18)} Rückgängig</button><button class="tb" data-a="desel">${ic('close', 18)} Abwählen</button>`;
$('#tools').innerHTML = `
  <div class="tool" data-a="media" role="button">${ic('addcircle', 24)}<span>+ Media</span></div>
  <div class="tool" data-a="overlay" role="button">${ic('layers', 24)}<span>+ Overlay</span></div>
  <div class="tool" data-a="subs" role="button">${ic('subtitles', 24)}<span>Untertitel</span></div>
  <div class="tool" data-a="sublist" role="button">${ic('list', 24)}<span>Untertitel-Liste</span></div>
  <div class="tools-i">${infoBtn('So funktioniert\'s', 'VORSCHAU\nTippen startet/stoppt. Das graue Feld ist dein Bild (9:16, 16:9 oder 1:1), leere Stellen werden im Export schwarz. Mausrad oder zwei Finger zoomen die Ansicht. Ein Element ziehst du direkt; es rastet an Rand und Mitte der Leinwand ein. Ecke = Größe, Kante = zuschneiden, grüner Kreis = drehen. Knopf oben rechts: Eigenschaften zum Eintippen.\n\nBEARBEITEN\nTeilen schneidet an der roten Linie. Löschen, Rückgängig und Abwählen wirken auf das ausgewählte Element.\n\nZEITLEISTE\nRote Marke oder Lineal ziehen: spulen. Leere Fläche ziehen oder Mausrad: verschieben. Antippen wählt aus, lange drücken und ziehen verschiebt (auch auf andere Spuren). Weiße Ränder ziehen: kürzen. Spurname antippen: ganze Spur, lange drücken: ganze Spur löschen. Lupe oder zwei Finger: zoomen. Der Spurhöhen-Knopf wechselt klein, mittel, groß. Der Magnet (Taste N) lässt Abspielkopf und Elemente an Anfängen und Enden aller Spuren andocken, auch bei Untertiteln; aus = kein Andocken. Die Pfeile springen zum Anfang oder Ende. Den Griff über der Zeitleiste ziehen: Zeitleiste größer oder kleiner.\n\nWERKZEUGE\n+ Media fügt Video, Bild, Text oder Musik an der roten Linie ein, auf der ersten Spur mit Platz. + Overlay legt es sofort auf eine neue Spur über dem Hauptvideo. Untertitel erzeugt sie automatisch aus der Sprache. Untertitel-Liste: alle Texte bearbeiten, mit Zurücksetzen auf den automatischen Stand.')}</div>`;

const tl = initTimeline($('#timeline'));
engine.onThumbs = () => tl.rebuild();
try { const h = +localStorage.getItem('cutlab-tlh'); if (h) $('#timeline').style.height = clamp(h, 80, 360) + 'px'; } catch (e) {}

// ---------- Anzeige-Aktualisierung ----------
let renderUntil = 0;
const dirty = (ms = 800) => { renderUntil = performance.now() + ms; };
function chrome() {
  const p = S.project;
  $('#projName').textContent = p.name;
  $('#aspectSel').value = p.aspect;
  const empty = !p.clips.length && !p.videos.length && !p.images.length && !p.texts.length && !p.audios.length && !p.subs.length;
  $('#empty').innerHTML = empty ? '<b>Noch leer</b>Unten auf „+ Media“ tippen und ein Video wählen' : '';
  $('#btnLoop').classList.toggle('on', S.loop);
  $('#btnPlay').innerHTML = ic(S.playing ? 'pause' : 'play', 26);
  $('#editbar [data-a=undo]').disabled = !S.undo.length;
  $('#editbar [data-a=desel]').disabled = !(S.sel || S.trackSel);
  document.title = 'CutLab – ' + p.name;
  fit();
}
let liveQ = 0;
const hooks = {
  editText: () => editSelectedText(false),
  subList: () => openSubs()
};
on(what => {
  dirty();
  if (what === 'seek') return;
  if (what === 'presets') return;
  if (what === 'all' || what === 'sel' || what === 'drag') tl.rebuild();
  else if (what === 'live') { if (!liveQ) liveQ = requestAnimationFrame(() => { liveQ = 0; tl.rebuild(); }); }
  if (what === 'all') engine.prune(S.project);
  if (what === 'all' || what === 'sel') renderPanel($('#panel'), hooks);
  if (what !== 'drag' && what !== 'live') chrome();
});

// ---------- Vorschau: Groesse ----------
function fit() {
  const a = ASPECTS[S.project.aspect];
  const sc = S.exportScale || 1;
  engine.size(Math.round(a.w * sc), Math.round(a.h * sc));
  const box = $('#preview').getBoundingClientRect();
  const s = Math.min(box.width / a.w, box.height / a.h);
  $('#cv').style.width = Math.floor(a.w * s) + 'px';
  $('#cv').style.height = Math.floor(a.h * s) + 'px';
  const ex = Math.round(a.w * 0.35), ey = Math.round(a.h * 0.35);
  engine.setExt(Math.round(ex * sc), Math.round(ey * sc));
  const cx = $('#cvx'), cw = Math.floor(a.w * s), chh = Math.floor(a.h * s);
  cx.style.width = Math.round(cw * (a.w + 2 * ex) / a.w) + 'px'; cx.style.height = Math.round(chh * (a.h + 2 * ey) / a.h) + 'px';
  cx.style.left = -Math.round(cw * ex / a.w) + 'px'; cx.style.top = -Math.round(chh * ey / a.h) + 'px';
  const fb = $('#fmtBadge'); if (fb) fb.textContent = `${S.project.aspect} · ${a.w}×${a.h}`;
}
new ResizeObserver(fit).observe($('#preview'));

// ---------- Vorschau: Bedienung ----------
const pv = { z: 1, x: 0, y: 0 };
function applyPv() {
  pv.z = clamp(pv.z, 0.25, 6);
  if (Math.abs(pv.z - 1) < 0.03) { pv.z = 1; pv.x = 0; pv.y = 0; }
  $('#stage').style.transform = `translate(${pv.x}px,${pv.y}px) scale(${pv.z})`;
  const b = $('#pzBadge'); b.hidden = pv.z === 1; b.textContent = Math.round(pv.z * 100) + '%  ✕';
}
$('#pzBadge').onclick = () => { pv.z = 1; pv.x = pv.y = 0; applyPv(); };
// Ansicht zoomen (Mausrad / zwei Finger): Punkt unter dem Zeiger bleibt stehen
function zoomView(f, cx, cy) {
  const r = $('#preview').getBoundingClientRect(), ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
  const z0 = pv.z, z1 = clamp(z0 * f, 0.25, 6), k = z1 / z0;
  pv.x = ox - (ox - pv.x) * k; pv.y = oy - (oy - pv.y) * k; pv.z = z1; applyPv();
}
const GX = [0.1, 0.382, 0.5, 0.618, 0.9], GY = [0.1, 0.382, 0.5, 0.618, 0.9];
const guides = { on: false, sx: null, sy: null };
const overlayKind = () => ['text', 'image', 'sub', 'video', 'clip'].includes(S.sel && S.sel.kind);
// Rand/Mitte eines Elements (lo..hi) an 0, Mitte oder Ende der Leinwand (size) andocken; liefert Verschiebung d und Linie (Anteil)
function edgeSnap(lo, hi, size, thr) {
  let best = null;
  for (const [pos, tg] of [[lo, 0], [hi, size], [(lo + hi) / 2, size / 2], [lo, size / 2], [hi, size / 2]]) {
    const d = tg - pos;
    if (Math.abs(d) < thr && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, line: tg / size };
  }
  return best;
}
function snapVal(v, gs) { for (const g of gs) if (Math.abs(v - g) < 0.014) return [g, g]; return [v, null]; }
const ptrs = new Map();
let gest = null;
const toCanvas = (cx, cy) => { const r = $('#cv').getBoundingClientRect(); return { x: (cx - r.left) / r.width * engine.canvas.width, y: (cy - r.top) / r.height * engine.canvas.height }; };

const PV = $('#preview');
PV.addEventListener('pointerdown', e => {
  if (e.target.closest('button,.insp,select,input')) return;
  PV.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) {
    gest = { x0: e.clientX, y0: e.clientY, moved: false, started: false, hit: null, justSel: false, pan: false, two: 'view' }; rawRot = null; lastSnapRot = null;
    const c0 = toCanvas(e.clientX, e.clientY);
    if (S.sel && isXform(S.sel.kind)) {
      const hn = engine.hitHandle(S.sel, c0.x, c0.y, engine.canvas.width);
      if (hn) {
        const it = selectedItem(), H = engine.xHandles(S.sel, engine.canvas.width);
        gest.hit = 'x:' + hn; gest.g0 = H.g; gest.p0 = c0; gest.v0 = S.sel.kind === 'clip' ? (it.sc ?? 1) : it.scale;
      }
    }
    if (!gest.hit) {      // Antippen waehlt das Element unter dem Finger aus (dann sieht man den Rahmen)
      const h = engine.hit(c0.x, c0.y, S.project);
      if (h && !(S.sel && S.sel.id === h.id)) { gest.justSel = true; select({ kind: h.kind, id: h.id }); }
    }
    const H = (gest.hit || gest.justSel) ? null : engine.handles(S.sel, engine.canvas.width, engine.canvas.height);
    if (H && !(S.sel && isXform(S.sel.kind))) {
      const c = toCanvas(e.clientX, e.clientY), r = H.rad * 1.6;
      const d = q => Math.hypot(c.x - q.x, c.y - q.y) <= r;
      if ((S.sel.kind === 'text' || S.sel.kind === 'sub') && d(H.pen)) gest.hit = 'pen';
      else if (d(H.del)) gest.hit = 'del';
      else if (d(H.close)) gest.hit = 'close';
    }
    // ausserhalb der Leinwand, nichts getroffen: Ansicht verschieben
    if (!gest.hit && !gest.justSel && (c0.x < 0 || c0.y < 0 || c0.x > engine.canvas.width || c0.y > engine.canvas.height)) gest.pan = true;
  } else if (gest) {
    gest.moved = true;
    const [a, b] = [...ptrs.values()], mid = toCanvas((a.x + b.x) / 2, (a.y + b.y) / 2), h = engine.hit(mid.x, mid.y, S.project);
    rawRot = null; gest.two = (overlayKind() && h && S.sel && h.id === S.sel.id) ? 'item' : 'view';      // zwei Finger auf dem ausgewaehlten Element = Element, sonst Ansicht
  }
});
function pinchState() {
  const [a, b] = [...ptrs.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, a: Math.atan2(b.y - a.y, b.x - a.x) };
}
PV.addEventListener('pointermove', e => {
  const pt = ptrs.get(e.pointerId); if (!pt || !gest) return;
  const prev = { ...pt };
  const wasTwo = ptrs.size === 2 ? pinchState() : null;
  pt.x = e.clientX; pt.y = e.clientY;
  const r = $('#cv').getBoundingClientRect();
  if (ptrs.size === 1) {
    if (!gest.moved && Math.hypot(pt.x - gest.x0, pt.y - gest.y0) > 8) gest.moved = true;
    if (gest.moved && gest.hit && gest.hit.startsWith('x:')) dragHandle(gest.hit.slice(2), toCanvas(pt.x, pt.y));
    else if (gest.moved && gest.pan) { pv.x += pt.x - prev.x; pv.y += pt.y - prev.y; applyPv(); }
    else if (gest.moved && !gest.hit && overlayKind()) moveSelected((pt.x - prev.x) / r.width, (pt.y - prev.y) / r.height);
  } else if (ptrs.size === 2 && wasTwo) {
    const now = pinchState(), z = wasTwo.d > 0 ? now.d / wasTwo.d : 1;
    if (gest.two === 'item') { scaleSelected(z); if (S.sel && isXform(S.sel.kind)) rotateSelected((now.a - wasTwo.a) * 180 / Math.PI); moveSelected((now.cx - wasTwo.cx) / r.width, (now.cy - wasTwo.cy) / r.height); }
    else { zoomView(z, now.cx, now.cy); pv.x += now.cx - wasTwo.cx; pv.y += now.cy - wasTwo.cy; applyPv(); }
  }
  dirty();
});
function endPtr(e) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (!gest) return;
  if (ptrs.size === 0) {
    const g = gest; gest = null;
    guides.on = false; guides.sx = guides.sy = null; dirty();
    if (!g.moved && e.type === 'pointerup') {
      if (g.hit === 'pen') editSelectedText(false);
      else if (g.hit === 'del') deleteSelected();
      else if (g.hit === 'close') select(null);
      else if (g.pan) { /* neben die Leinwand getippt */ }
      else if (g.hit && g.hit.startsWith('x:')) { /* Griff nur angetippt */ }
      else if (g.justSel) { /* gerade ausgewaehlt: Auswahl bleibt */ }
      else {
        const c1 = toCanvas(e.clientX, e.clientY), h = engine.hit(c1.x, c1.y, S.project);
        if (h && S.sel && S.sel.id === h.id) select(null);          // noch mal auf das ausgewaehlte Element tippen = abwaehlen
        else if (S.sel) select(null);
        else togglePlay();
      }
    }
  }
}
PV.addEventListener('pointerup', endPtr);
PV.addEventListener('pointercancel', endPtr);
let raw = null;
function moveSelected(dx, dy) {
  const it = selectedItem(); if (!it) return;
  const tgt = S.sel.kind === 'sub' ? S.project.subStyle : it;
  if (!raw || raw.id !== S.sel.id) raw = { id: S.sel.id, x: tgt.x ?? 0.5, y: tgt.y ?? 0.5 };
  const lo = isXform(S.sel.kind) ? -0.5 : 0, hi = isXform(S.sel.kind) ? 1.5 : 1;
  raw.x = clamp(raw.x + dx, lo, hi); raw.y = clamp(raw.y + dy, lo, hi);
  // Andocken: Rand, Mitte und Ecken des Elements an Rand und Mitte der Leinwand; sonst an die Hilfslinien
  let x = raw.x, y = raw.y, gx = null, gy = null;
  const b = engine.painter.bounds.get(S.sel.id), W = engine.canvas.width, H = engine.canvas.height;
  if (b) {
    const dx = (raw.x - (tgt.x ?? 0.5)) * W, dy = (raw.y - (tgt.y ?? 0.5)) * H, thr = 0.02 * W;
    const ex = edgeSnap(b.l + dx, b.r + dx, W, thr), ey = edgeSnap(b.t + dy, b.b + dy, H, thr);
    if (ex) { x = raw.x + ex.d / W; gx = ex.line; }
    if (ey) { y = raw.y + ey.d / H; gy = ey.line; }
  }
  if (gx == null) [x, gx] = snapVal(raw.x, GX);
  if (gy == null) [y, gy] = snapVal(raw.y, GY);
  if ((gx != null && guides.sx !== gx) || (gy != null && guides.sy !== gy)) vibrate(8);
  guides.on = true; guides.sx = gx; guides.sy = gy;
  live(() => { tgt.x = x; tgt.y = y; });
}
function scaleSelected(z) {
  const it = selectedItem(); if (!it) return;
  live(() => {
    if (S.sel.kind === 'text') it.size = clamp(it.size * z, 0.02, 0.2);
    else if (S.sel.kind === 'sub') S.project.subStyle.size = clamp(S.project.subStyle.size * z, 0.025, 0.15);
    else if (S.sel.kind === 'clip') it.sc = clamp((it.sc ?? 1) * z, 0.05, 8);
    else if (S.sel.kind === 'video') it.scale = clamp(it.scale * z, 0.05, 4);
    else it.scale = clamp(it.scale * z, 0.05, 1.5);
  });
  raw = null;
}
const normDeg = a => ((a + 180) % 360 + 360) % 360 - 180;
// Drehung mit Huerde: nahe 0/90/180 rastet ein (kurzes Vibrieren); zum Loesen muss man erst ueber die Huerde drehen
const snapAng = (a, z = 6) => { const q = Math.round(a / 90) * 90; return Math.abs(a - q) < z ? q : a; };
let rawRot = null, lastSnapRot = null;
function rotateSelected(deg) {
  const it = selectedItem(); if (!it) return;
  if (rawRot == null) rawRot = it.rot || 0;
  rawRot += deg;
  live(() => { const a = snapAng(normDeg(rawRot)); if (a % 90 === 0 && a !== lastSnapRot) vibrate(12); lastSnapRot = a % 90 === 0 ? a : null; it.rot = Math.round(a * 10) / 10; });
}
// Griff in der Vorschau ziehen: Ecke = Groesse, Kante = Zuschneiden, oben = Drehen
function dragHandle(hn, p) {
  const it = selectedItem(), kind = S.sel.kind, g = gest.g0; if (!it || !g) return;
  live(() => {
    if (hn === 'rot') {
      let a = normDeg(Math.atan2(p.y - g.cy, p.x - g.cx) * 180 / Math.PI + 90);
      const sn = snapAng(a); if (sn % 90 === 0 && sn !== lastSnapRot) vibrate(12); lastSnapRot = sn % 90 === 0 ? sn : null; a = sn;
      it.rot = Math.round(a * 10) / 10;
    } else if (hn.length === 2) {
      const d0 = Math.hypot(gest.p0.x - g.cx, gest.p0.y - g.cy) || 1, k = Math.hypot(p.x - g.cx, p.y - g.cy) / d0;
      const lim = kind === 'clip' ? [0.05, 8] : [0.05, 4], key = kind === 'clip' ? 'sc' : 'scale';
      let val = clamp(gest.v0 * k, lim[0], lim[1]);
      // Andocken: Kanten des Bildes an die Kanten der Leinwand
      const W = engine.canvas.width, H = engine.canvas.height, thr = 0.02 * W;
      it[key] = val;
      const bb = xbounds(xform(kind, it, W, H, g.vw, g.vh));
      let best = null;
      const tryE = (edge, target, c, line, axis) => { const den = Math.abs(edge - c); if (den < 1) return; const f = Math.abs(target - c) / den, d = Math.abs(edge - target); if (d < thr && (!best || d < best.d)) best = { f, d, line, axis }; };
      tryE(bb.l, 0, g.cx, 0, 'x'); tryE(bb.r, W, g.cx, 1, 'x'); tryE(bb.t, 0, g.cy, 0, 'y'); tryE(bb.b, H, g.cy, 1, 'y');
      guides.on = true; guides.sx = guides.sy = null;
      if (best) { val = clamp(val * best.f, lim[0], lim[1]); if (best.axis === 'x') guides.sx = best.line; else guides.sy = best.line; }
      it[key] = val;
    } else {
      const q = xinv(g, p.x, p.y), MIN = 0.05;
      if (hn === 'l') it.cl = clamp((q.x + g.FW / 2) / g.FW, 0, 1 - (it.cr || 0) - MIN);
      else if (hn === 'r') it.cr = clamp((g.FW / 2 - q.x) / g.FW, 0, 1 - (it.cl || 0) - MIN);
      else if (hn === 't') it.ct = clamp((q.y + g.FH / 2) / g.FH, 0, 1 - (it.cb || 0) - MIN);
      else if (hn === 'b') it.cb = clamp((g.FH / 2 - q.y) / g.FH, 0, 1 - (it.ct || 0) - MIN);
    }
  });
}
// Mausrad ueber der Vorschau: ausgewaehltes Element groesser/kleiner
// Mausrad = Ansicht zoomen (wie DaVinci); Umschalt + Mausrad = ausgewaehltes Element groesser/kleiner
PV.addEventListener('wheel', e => {
  if (e.target.closest('.insp')) return;
  e.preventDefault();
  const up = e.deltaY < 0;
  if (e.shiftKey && overlayKind()) scaleSelected(up ? 1.06 : 1 / 1.06); else zoomView(up ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
  dirty();
}, { passive: false });
PV.addEventListener('pointerdown', () => { raw = null; }, true);
function drawGuides() {
  if (!guides.on) return;
  const c = engine.c, w = engine.canvas.width, h = engine.canvas.height;
  c.save(); c.lineWidth = 2; c.setLineDash([14, 14]); c.strokeStyle = 'rgba(255,255,255,.3)';
  GX.forEach(g => { c.beginPath(); c.moveTo(g * w, 0); c.lineTo(g * w, h); c.stroke(); });
  GY.forEach(g => { c.beginPath(); c.moveTo(0, g * h); c.lineTo(w, g * h); c.stroke(); });
  c.setLineDash([]); c.strokeStyle = '#69f0ae'; c.lineWidth = 3;
  if (guides.sx != null) { c.beginPath(); c.moveTo(guides.sx * w, 0); c.lineTo(guides.sx * w, h); c.stroke(); }
  if (guides.sy != null) { c.beginPath(); c.moveTo(0, guides.sy * h); c.lineTo(w, guides.sy * h); c.stroke(); }
  c.restore();
}

// ---------- Wiedergabe ----------
function togglePlay() {
  engine.unlock();
  const t = total();
  if (t <= 0) return;
  if (S.playing) S.playing = false; else { if (S.pos >= t) S.pos = 0; S.playing = true; }
  chrome();
}
$('#btnPlay').onclick = togglePlay;
$('#btnLoop').onclick = () => { S.loop = !S.loop; chrome(); };
$('#btnZoomOut').onclick = () => tl.setZoom(S.zoom * 0.75);
$('#btnZoomIn').onclick = () => tl.setZoom(S.zoom * 1.33);
$('#btnFitAll').onclick = () => tl.fitZoom();
$('#btnRowH').onclick = () => tl.cycleRowH(0);
$('#btnMag').innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 11v3a9 9 0 0 0 18 0v-3h-5v3a4 4 0 0 1-8 0v-3H3zm0-6h5v4H3V5zm13 0h5v4h-5V5z"/></svg>';
function setMagnet(v) {
  S.magnet = v; $('#btnMag').classList.toggle('mag-on', v);
  $('#btnMag').title = v ? 'Magnet an: Abspielkopf und Elemente docken an Anfänge und Enden an' : 'Magnet aus: kein Andocken';
  try { localStorage.setItem('cutlab-magnet', v ? '1' : '0'); } catch (e) {}
}
$('#btnMag').onclick = () => setMagnet(!S.magnet);
setMagnet(S.magnet);
$('#aspectSel').onchange = e => change(p => { p.aspect = e.target.value; });
function setFs(on) {
  document.body.classList.toggle('fs', on);
  if (on) { select(null); try { document.documentElement.requestFullscreen?.(); } catch (e) {} } else if (document.fullscreenElement) document.exitFullscreen?.();
  setTimeout(fit, 50);
}
$('#btnFs').onclick = () => setFs(true);
$('#btnFsExit').onclick = () => setFs(false);
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('fs')) setFs(false); });

let last = performance.now(), lastLabel = '', lastInsp = 0;
function frame(now) {
  const dt = Math.min(100, now - last); last = now;
  if (S.playing && !S.hold) {
    S.pos += dt;
    const t = total();
    if (S.pos >= t) {
      if (S.loop && t > 0 && !S.exporting) S.pos = 0;
      else { S.pos = t; S.playing = false; chrome(); }
    }
    tl.sync();
  }
  engine.tick(S.pos, S.playing && !S.hold, S.project);
  if (S.playing || now < renderUntil || S.exporting) {
    engine.hideHandles = !!(gest && gest.moved && overlayKind());
    engine.render(S.pos, S.project, S.sel, !S.exporting);
    if (!S.exporting) drawGuides();
  }
  if (now - lastInsp > 120) { lastInsp = now; insp.refresh(); syncPanel($('#panel')); }
  const lbl = `${fmtTime(S.pos)} / ${fmtTime(total())}`;
  if (lbl !== lastLabel) { $('#timeLbl').textContent = lbl; lastLabel = lbl; }
  requestAnimationFrame(frame);
}

// ---------- Leiste, Griff, Werkzeuge ----------
$('#editbar').addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a;
  if (a === 'split') { const m = split(); if (m) alertBox(m); }
  else if (a === 'del') { if (S.sel) deleteSelected(); else alertBox('Wähle zuerst ein Element aus.'); }
  else if (a === 'undo') undo();
  else if (a === 'desel') select(null);
});
let rz = null;
$('#resizer').addEventListener('pointerdown', e => { if (e.target.closest('.info')) return; rz = { y: e.clientY, h: $('#timeline').getBoundingClientRect().height }; $('#resizer').setPointerCapture(e.pointerId); });
$('#resizer').addEventListener('pointermove', e => { if (!rz) return; $('#timeline').style.height = clamp(rz.h - (e.clientY - rz.y), 80, 360) + 'px'; });
$('#resizer').addEventListener('pointerup', () => { if (rz) { try { localStorage.setItem('cutlab-tlh', parseInt($('#timeline').style.height)); } catch (e) {} } rz = null; tl.rebuild(); });

function pick(accept, multiple) {
  return new Promise(res => {
    const i = $('#fileIn');
    i.accept = accept; i.multiple = !!multiple; i.value = '';
    i.onchange = () => res([...i.files]); i.oncancel = () => res([]);
    i.click();
  });
}
function showMenu(anchor, entries) {
  document.querySelectorAll('.popmenu').forEach(m => m.remove());
  const m = document.createElement('div');
  m.className = 'popmenu';
  m.innerHTML = entries.map((en, i) => `<button data-i="${i}">${ic(en.icon, 20)} ${en.label}</button>`).join('');
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  m.style.left = clamp(r.left, 6, innerWidth - 170) + 'px';
  m.style.bottom = (innerHeight - r.top + 4) + 'px';
  const close = () => { m.remove(); document.removeEventListener('pointerdown', away, true); };
  const away = ev => { if (!m.contains(ev.target)) close(); };
  setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  m.onclick = ev => { const b = ev.target.closest('button'); if (b) { close(); entries[+b.dataset.i].run(); } };
}
async function importWith(fn) { const m = await fn(); if (m) alertBox(m); }
// Jede Datei wird nach ihrer tatsaechlichen Art eingefuegt (Video, Bild oder Ton), egal ueber welchen Menuepunkt sie kam
async function addFiles(files, overlay) {
  if (!files.length) return;
  const g = { video: [], image: [], audio: [] };
  files.forEach(f => g[kindOfFile(f)].push(f));
  busyShort('Dateien werden geladen …');
  try {
    if (g.video.length) await importWith(() => (overlay ? addOverlayVideo(g.video[0], true) : addVideos(g.video)));
    for (const f of g.image) await importWith(() => addImage(f, overlay));
    for (const f of g.audio) await importWith(() => addAudio(f, overlay));
  } finally { busyEnd(); }
}
function mediaEntries(overlay) {
  const one = (icon, label, accept, multi) => ({ icon, label, run: async () => addFiles(await pick(accept, multi), overlay) });
  return [
    one('addcircle', 'Alle Medien', 'video/*,image/*,audio/*', !overlay),
    one('movie', 'Video', 'video/*', !overlay),
    one('image', 'Bild', 'image/*', false),
    { icon: 'title', label: 'Text', run: () => { const id = addText(overlay); editSelectedText(true, id); } },
    one('music', 'Musik', 'audio/*', false)
  ];
}
let shortModal = null;
function busyShort(t) { shortModal = modal({ html: `<p>${esc(t)}</p><div class="progress ind"><i></i></div>`, buttons: [] }); }
function busyEnd() { shortModal && shortModal.close(); shortModal = null; }
$('#tools').addEventListener('click', e => {
  if (e.target.closest('.info')) return;
  const t = e.target.closest('.tool'); if (!t) return;
  engine.unlock();
  const a = t.dataset.a;
  if (a === 'media') showMenu(t, mediaEntries(false));
  else if (a === 'overlay') showMenu(t, mediaEntries(true));
  else if (a === 'subs') subsDialog();
  else if (a === 'sublist') { if (!S.project.subs.length) alertBox('Noch keine Untertitel. Erzeuge sie zuerst über „Untertitel“.'); else openSubs(); }
});
function openSubs() { openSubList($('#scrSubs'), hooks); }

async function editSelectedText(isNew, id) {
  const it = selectedItem(); if (!it) return;
  const kind = S.sel.kind;
  const v = await promptBox('Text bearbeiten', it.text);
  if (v == null) { if (isNew) deleteSelected(); return; }
  change(() => {
    it.text = v;
    if (kind === 'sub') { const ws = v.split(/\s+/).filter(Boolean); it.words = it.words && it.words.length === ws.length ? it.words.map((w, i) => ({ ...w, t: ws[i] })) : evenWords(v, it.startMs, it.endMs); }
  });
}

// ---------- Untertitel erzeugen ----------
function busyDialog(title, cancellable = true) {
  let cancelled = false;
  const m = modal({ title, html: '<p class="bst"></p><div class="progress"><i></i></div>', buttons: cancellable ? [{ label: 'Abbrechen', value: 'x' }] : [] });
  m.promise.then(() => { cancelled = true; });
  const st = m.el.querySelector('.bst'), bar = m.el.querySelector('.progress'), fill = bar.querySelector('i');
  return {
    set(text, f) { st.textContent = text; if (f == null || f < 0) { bar.classList.add('ind'); fill.style.width = ''; } else { bar.classList.remove('ind'); fill.style.width = Math.round(f * 100) + '%'; } },
    isCancelled: () => cancelled, close: () => m.close()
  };
}
const warnOn = () => { try { return localStorage.getItem('cutlab-warn') !== '0'; } catch (e) { return true; } };
async function warnGate(msg) {
  if (!warnOn()) return true;
  const r = await modal({ html: `<p>${esc(msg)}</p><label class="radio"><input type="checkbox" id="noWarn"><span>Nicht mehr fragen<small>Kannst du im Menü wieder einschalten.</small></span></label>`,
    buttons: [{ label: 'Abbrechen', value: false }, { label: 'Trotzdem versuchen', value: bg => (bg.querySelector('#noWarn').checked ? 'never' : true), primary: true }] }).promise;
  if (r === 'never') { try { localStorage.setItem('cutlab-warn', '0'); } catch (e) {} }
  return !!r;
}
function subsDialog() {
  let model = isMobile ? 'base' : turboOk() ? 'turbo' : 'small';
  const m = modal({
    title: 'Untertitel automatisch erzeugen',
    html: `<div class="hint">Genauigkeit ${infoBtn('Genauigkeit', 'Je genauer, desto besser werden Wörter und Zeiten erkannt, aber desto länger dauert es und desto größer ist das Sprachmodell. Alles läuft auf deinem Gerät. Nur das einmalige Laden des Modells braucht Internet.')}</div>` +
      Object.entries(MODELS).map(([k, v]) => `<label class="radio"><input type="radio" name="mdl" value="${k}" ${k === model ? 'checked' : ''}${v.gpu && !hasWebGPU() ? ' disabled' : ''}><span>${v.label}<small>${v.note}</small></span>${v.gpu && !turboOk() ? infoBtn('Warnung', 'Dieses Modell ist riesig und muss beim Starten komplett in den Arbeitsspeicher deines Browsers. Handys und schwächere Geräte schaffen das nicht, die Seite stürzt dann ab. Es liegt nicht am Herunterladen, sondern am Speicher während der Berechnung. Am Computer mit Chrome oder Edge, WebGPU und mindestens 8 GB Arbeitsspeicher geht es. Du kannst es trotzdem versuchen (z. B. mit einem starken Tablet). Wenn die Seite abstürzt, ist das bekannt: dann nimm „Genau“ oder „Schnell“.') : ''}</label>`).join('') +
      `<div class="hint" style="margin-top:8px">Sprache im Video</div><select class="field" id="lang">${LANGS.map(l => `<option value="${l[0]}"${l[0] === defaultLang() ? ' selected' : ''}>${l[1]}</option>`).join('')}</select>` +
      `<p class="hint" style="margin-top:10px">Beim ersten Mal wird das Sprachmodell geladen, danach arbeitet alles auf dem Gerät. Bei langen Videos kann das einige Minuten dauern. Bitte die Seite währenddessen offen lassen.</p>`,
    buttons: [{ label: 'Abbrechen', value: null }, { label: 'Starten', value: bg => ({ model: bg.querySelector('input[name=mdl]:checked').value, lang: bg.querySelector('#lang').value }), primary: true }]
  });
  m.promise.then(async v => {
    if (!v) return;
    if (MODELS[v.model].gpu && !turboOk() && !(await warnGate('Dieses Modell ist für dieses Gerät sehr groß. Der Browser kann dabei abstürzen. Dein Projekt ist gespeichert.'))) return;
    const b = busyDialog('Untertitel wird erzeugt');
    b.set('Wird vorbereitet …', -1);
    try {
      try { localStorage.setItem('cutlab-sublang', v.lang); } catch (e) {}
      const subs = await generate({ model: v.model, lang: v.lang, onStatus: (t, f) => b.set(t, f), isCancelled: b.isCancelled });
      b.close();
      if (!subs) return;
      if (!subs.length) { alertBox('Es wurde keine Sprache erkannt.'); return; }
      setSubs(subs);
      select({ kind: 'sub', id: subs[0].id });
    } catch (e) {
      b.close();
      alertBox('Untertitel konnten nicht erzeugt werden: ' + (e.message || e) + '\n\nFürs erste Laden des Sprachmodells wird Internet gebraucht.', 'Fehler');
    }
  });
}

// ---------- Export ----------
$('#btnExport').onclick = async () => {
  if (total() <= 0) { alertBox('Das Projekt ist leer.'); return; }
  engine.unlock(); select(null);
  S.exportScale = 1;
  {
    const a = ASPECTS[S.project.aspect];
    const q = await modal({
      title: 'Export',
      html: `<div class="hint">Auflösung ${infoBtn('Auflösung', 'Das Video wird in Echtzeit aufgenommen. Höhere Auflösung sieht schärfer aus, braucht aber mehr Leistung. Wenn es ruckelt, nimm die kleinere.')}</div>` +
        `<label class="radio"><input type="radio" name="res" value="1" checked><span>Standard · ${a.w}×${a.h}<small>Läuft auf jedem Gerät flüssig</small></span></label>` +
        `<label class="radio"><input type="radio" name="res" value="1.5"><span>Hoch · ${Math.round(a.w * 1.5)}×${Math.round(a.h * 1.5)}<small>Schärfer, braucht einen starken Computer</small></span></label>`,
      buttons: [{ label: 'Abbrechen', value: null }, { label: 'Exportieren', value: bg => +bg.querySelector('input[name=res]:checked').value, primary: true }]
    }).promise;
    if (!q) return;
    if (q > 1 && (isMobile || (navigator.deviceMemory && navigator.deviceMemory < 8)) && !(await warnGate('Die hohe Auflösung ist für Handys und schwächere Geräte sehr anspruchsvoll. Das Video kann ruckeln oder die Seite kann abstürzen.'))) return;
    S.exportScale = q;
    fit(); await new Promise(r => setTimeout(r, 100));
  }
  const b = busyDialog('Exportiere Video …');
  b.set('Das Video wird in Echtzeit aufgenommen. Bitte diese Seite offen und im Vordergrund lassen.', 0);
  try {
    const res = await exportVideo({ onProgress: f => b.set('Das Video wird in Echtzeit aufgenommen. Bitte diese Seite offen und im Vordergrund lassen.\n' + Math.round(f * 100) + ' %', f), isCancelled: b.isCancelled });
    b.close();
    S.exportScale = 1; fit();
    if (!res) return;
    const how = await saveFile(res);
    if (how !== 'abgebrochen') alertBox(how === 'geteilt' ? 'Fertig! Speichere das Video über das Menü in deine Galerie oder Dateien.' : 'Fertig! Das Video wurde in deinen Downloads gespeichert.');
  } catch (e) { b.close(); S.exporting = false; S.playing = false; engine.setSpeaker(true); alertBox('Export fehlgeschlagen: ' + (e.message || e)); }
  S.exportScale = 1; fit();
  chrome();
};

// ---------- Menue links ----------
const drawer = $('#drawer');
function drawerHtml() {
  return `<div class="dh"><button class="ib" id="dClose" aria-label="Menü schließen">${ic('back', 24)}</button>CutLab</div>
  <button class="di" data-d="projects">${ic('folder')} Projekte</button>
  <button class="di" data-d="new">${ic('add')} Neues Projekt</button>
  <button class="di" data-d="rename">${ic('edit')} Projekt umbenennen</button>
  <button class="di" data-d="help">${ic('info')} So funktioniert's</button>
  <button class="di" data-d="keys">${ic('list')} Steuerung &amp; Tastenkürzel (PC)</button>
  <label class="di" style="gap:8px"><input type="checkbox" id="warnChk" ${warnOn() ? 'checked' : ''}> Warnhinweise anzeigen</label>
  <span class="sp"></span>
  <div class="vcard"><div class="vh"><b>Version ${esc(VERSION)}</b>${infoBtn('Updates', 'Die Web-App prüft beim Start, ob es eine neuere Version gibt. Mit „Neu laden“ holt sie das Update, deine Projekte bleiben erhalten (sie liegen in diesem Browser).\n\nTipp: Über „Zum Startbildschirm hinzufügen“ bzw. „App installieren“ im Browser-Menü wird CutLab wie eine App installiert.')}</div>
  <small>Web-App${window.matchMedia('(display-mode: standalone)').matches ? ' (installiert)' : ' (im Browser)'}</small>
  ${U.status ? `<div class="st">${esc(U.status)}</div>` : '<div class="st"></div>'}
  ${U.available ? `<button class="btn primary" data-d="apply">${esc(U.latest)} installieren</button>` : ''}
  <button class="btn" data-d="check" ${U.checking ? 'disabled' : ''}>${U.checking ? 'Suche …' : 'Nach Update suchen'}</button>
  <label><input type="checkbox" id="autoUpd" ${autoUpd() ? 'checked' : ''}> Beim Start automatisch suchen</label></div>`;
}
const autoUpd = () => { try { return localStorage.getItem('cutlab-autoupd') !== '0'; } catch (e) { return true; } };
function openDrawer() { drawer.innerHTML = drawerHtml(); drawer.classList.add('open'); $('#drawerBg').hidden = false; }
function closeDrawer() { drawer.classList.remove('open'); $('#drawerBg').hidden = true; }
$('#btnMenu').onclick = () => (drawer.classList.contains('open') ? closeDrawer() : openDrawer());
$('#drawerBg').onclick = closeDrawer;
drawer.addEventListener('click', async e => {
  if (e.target.closest('#dClose')) return closeDrawer();
  const b = e.target.closest('[data-d]'); if (!b) return;
  const d = b.dataset.d;
  if (d === 'check') { await checkUpdate(true); drawer.innerHTML = drawerHtml(); banner(); }
  else if (d === 'apply') applyUpdate();
  else { closeDrawer(); if (d === 'projects') openProjects($('#scrProjects'), hooks); else if (d === 'new') newProj(); else if (d === 'rename') renameDialog(); else if (d === 'help') infoDialog('So funktioniert CutLab', HELP); else if (d === 'keys') infoDialog('Steuerung am PC', shortcutText()); }
});
drawer.addEventListener('change', e => { if (e.target.id === 'warnChk') { try { localStorage.setItem('cutlab-warn', e.target.checked ? '1' : '0'); } catch (x) {} } if (e.target.id === 'autoUpd') { try { localStorage.setItem('cutlab-autoupd', e.target.checked ? '1' : '0'); } catch (x) {} } });
async function renameDialog() { const n = await promptBox('Projektname', S.project.name); if (n && n.trim()) renameProject(S.project.id, n.trim()); }
$('#nameBox').onclick = renameDialog;
let snoozed = false;
function banner() {
  const el = $('#banner');
  if (U.available && !snoozed) { el.hidden = false; el.innerHTML = `<span>Update ${esc(U.latest)} verfügbar</span><button class="btn primary" id="bUpd">Neu laden</button><button class="btn" id="bLater">Später</button>`; $('#bUpd').onclick = applyUpdate; $('#bLater').onclick = () => { snoozed = true; el.hidden = true; }; }
  else el.hidden = true;
}

// ---------- Tastatur (Desktop) ----------
export const SHORTCUTS = [
  ['Wiedergabe', [['Leertaste', 'Abspielen / Anhalten'], ['K', 'Anhalten'], ['L', 'Abspielen'], ['J', '1 Sekunde zurück'], ['Umschalt + L', 'Wiederholen an/aus'], ['Pos1 / Ende', 'Zum Anfang / zum Ende']]],
  ['Navigation', [['← / →', 'Ein Bild zurück / vor'], ['Umschalt + ← / →', '1 Sekunde zurück / vor'], ['↑ / ↓', 'Vorheriger / nächster Schnittpunkt'], ['Mausrad auf der Zeitleiste', 'Zeitleiste schieben'], ['Maus gedrückt halten + ziehen', 'Zeitleiste schieben (auch während des Abspielens)']]],
  ['Bearbeiten', [['S oder Strg + B', 'Am Abspielpunkt schneiden'], ['Entf / Rücktaste', 'Ausgewähltes löschen'], ['Strg + Z', 'Rückgängig'], ['Esc', 'Auswahl aufheben / Vollbild beenden'], ['Strg + S', 'Projekt speichern'], ['Strg + E', 'Exportieren']]],
  ['Ansicht', [['N', 'Magnet (Andocken) an / aus'], ['0', 'Vorschau-Ansicht einpassen'], ['Mausrad auf der Vorschau', 'Ansicht zoomen (Leinwand kleiner/größer)'], ['Umschalt + Mausrad (Vorschau)', 'Ausgewähltes Element größer/kleiner'], ['+ / −', 'Zeitleiste vergrößern / verkleinern'], ['Strg + Mausrad', 'Zeitleiste zoomen'], ['Umschalt + Z', 'Ganzen Film einpassen'], ['[ / ]', 'Spuren niedriger / höher'], ['F', 'Vollbild-Vorschau']]]
];
export const shortcutText = () => SHORTCUTS.map(([h, l]) => h + '\n' + l.map(([k, d]) => '  ' + k + '  –  ' + d).join('\n')).join('\n\n');
document.addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector('.modal-bg')) return;
  const k = e.key, lk = k.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  const seekTo = t => { S.pos = clamp(t, 0, total()); emit('seek'); tl.reveal(false); };
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
  else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); deleteSelected(); }
  else if (mod && lk === 'z') { e.preventDefault(); undo(); }
  else if (mod && lk === 's') { e.preventDefault(); saveNow(); }
  else if (mod && lk === 'e') { e.preventDefault(); $('#btnExport').click(); }
  else if ((mod && lk === 'b') || (!mod && lk === 's')) { e.preventDefault(); const m = split(); if (m) alertBox(m); }
  else if (mod || e.altKey) return;
  else if (lk === 'k') { if (S.playing) togglePlay(); }
  else if (lk === 'l') { if (e.shiftKey) { S.loop = !S.loop; chrome(); } else if (!S.playing) togglePlay(); }
  else if (lk === 'j') seekTo(S.pos - 1000);
  else if (lk === 'f') setFs(!document.body.classList.contains('fs'));
  else if (k === 'Escape') { if (document.body.classList.contains('fs')) setFs(false); else select(null); }
  else if (k === 'Home') { e.preventDefault(); seekTo(0); }
  else if (k === 'End') { e.preventDefault(); seekTo(total()); }
  else if (k === 'ArrowLeft') { e.preventDefault(); seekTo(S.pos - (e.shiftKey ? 1000 : 40)); }
  else if (k === 'ArrowRight') { e.preventDefault(); seekTo(S.pos + (e.shiftKey ? 1000 : 40)); }
  else if (k === 'ArrowUp') { e.preventDefault(); tl.jumpEdit(-1); }
  else if (k === 'ArrowDown') { e.preventDefault(); tl.jumpEdit(1); }
  else if (k === '+' || k === '=') tl.setZoom(S.zoom * 1.33);
  else if (k === '-' || k === '_') tl.setZoom(S.zoom * 0.75);
  else if (k === 'Z' && e.shiftKey) tl.fitZoom();
  else if (k === 'n' || k === 'N') setMagnet(!S.magnet);
  else if (k === '0') { pv.z = 1; pv.x = pv.y = 0; applyPv(); }
  else if (k === '[') tl.cycleRowH(-1);
  else if (k === ']') tl.cycleRowH(1);
});
document.addEventListener('visibilitychange', () => { if (document.hidden && !S.exporting) { S.playing = false; engine.pauseAll(); chrome(); } });
window.addEventListener('pagehide', () => saveNow());
// Schutz vor versehentlichem Verlassen (Zurueck-Taste am Handy, Tab schliessen): erst nachfragen
window.addEventListener('beforeunload', e => { if (S.project && !isEmpty(S.project)) { e.preventDefault(); e.returnValue = ''; } });
try { history.pushState({ cutlab: 1 }, ''); } catch (e) {}
let leaving = false;
window.addEventListener('popstate', async () => {
  if (leaving) return;
  if (!S.project || isEmpty(S.project)) { leaving = true; history.back(); return; }
  try { history.pushState({ cutlab: 1 }, ''); } catch (e) {}
  const ok = await modal({ title: 'Seite verlassen?', icon: 'info', html: '<p>Du bist gerade im Editor. Dein Projekt ist automatisch gespeichert.</p>', buttons: [{ label: 'Hier bleiben', value: false, primary: true }, { label: 'Verlassen', value: true }] }).promise;
  if (ok) { leaving = true; await saveNow(); history.go(-2); }
});

// ---------- Start ----------
(async function start() {
  await loadPresets();
  const last = await dbGet('meta', 'last');
  let ok = false;
  if (last) { try { ok = await loadProject(last); } catch (e) { ok = false; } }
  if (!ok) await newProj();
  chrome(); tl.rebuild(); renderPanel($('#panel'), hooks);
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (autoUpd()) setTimeout(async () => { await checkUpdate(false); banner(); }, 3000);
  window.__cutlab = { S, engine, tl };      // fuer Tests
})();

// ---------- Gesamtlautstaerke (Bus): nur fuer das Hoeren in der App, nicht im Export ----------
(function master() {
  let v = 1, prev = 1;
  try { const s = parseFloat(localStorage.getItem('cutlab-master')); if (!isNaN(s)) v = clamp(s, 0, 1); } catch (e) {}
  const apply = () => { engine.setMaster(v); $('#btnMaster').innerHTML = ic(v === 0 ? 'volumeoff' : 'volume', 22); try { localStorage.setItem('cutlab-master', v); } catch (e) {} };
  apply();
  let pop = null;
  const close = () => { pop && pop.remove(); pop = null; document.removeEventListener('pointerdown', away, true); };
  const away = e => { if (pop && !pop.contains(e.target) && !e.target.closest('#btnMaster')) close(); };
  $('#btnMaster').onclick = () => {
    if (pop) return close();
    pop = document.createElement('div'); pop.id = 'volPop';
    pop.innerHTML = `<div class="vr"><button class="ib" id="vpMute" aria-label="Stumm"></button><input type="range" id="vpR" min="0" max="100" step="1"><b id="vpV"></b>${infoBtn('Gesamtlautstärke', 'Regelt die Lautstärke der ganzen App beim Abspielen, damit du am PC nicht die Systemlautstärke ändern musst.\nSie wirkt nur auf das, was du hörst. Das exportierte Video bleibt unverändert.')}</div><small>Gilt für die ganze Wiedergabe, nicht für den Export.</small>`;
    document.body.appendChild(pop);
    const r = $('#btnMaster').getBoundingClientRect();
    pop.style.top = r.bottom + 6 + 'px'; pop.style.left = clamp(r.right - 300, 6, innerWidth - pop.offsetWidth - 6) + 'px';
    const sync = () => { pop.querySelector('#vpR').value = Math.round(v * 100); pop.querySelector('#vpV').textContent = Math.round(v * 100) + ' %'; pop.querySelector('#vpMute').innerHTML = ic(v === 0 ? 'volumeoff' : 'volume', 22); };
    sync();
    pop.querySelector('#vpR').oninput = e => { v = +e.target.value / 100; if (v > 0) prev = v; apply(); sync(); };
    pop.querySelector('#vpMute').onclick = () => { if (v > 0) { prev = v; v = 0; } else v = prev || 1; apply(); sync(); };
    setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  };
})();
