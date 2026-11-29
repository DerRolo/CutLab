// Einstellungs-Leiste unter der Timeline (je nach Auswahl), Dialoge, Listen
import { S, emit, live, change, select, selectedItem, split, deleteSelected, undo, savePreset, deletePreset, toggleDefaultPreset, applyPreset, trackItems, listProjects, deleteProject, renameProject, loadProject, newProj, saveNow } from './state.js';
import { find, listOf, laneOf, dbLabel, trackName, evenWords, fmtTime, clamp, uid, fadeInOf, fadeOutOf, picInOf, picOutOf, isXform } from './model.js';
import { ic, esc, infoBtn, modal, promptBox, confirmBox, alertBox } from './ui.js';

const PALETTE = ['#ffffff', '#ffd400', '#00e5ff', '#ff4081', '#69f0ae', '#ff5252'];
const OUTLINES = ['#000000', '#ffffff', '#1f2a44', 'none'];
let subTab = 0;

const dots = (key, cur, cols) => `<span class="dots" data-key="${key}">${cols.map(c => `<button class="dot${c === cur ? ' on' : ''}${c === 'none' ? ' none' : ''}" data-c="${c}" style="background:${c === 'none' ? 'transparent' : c}">${c === 'none' ? '✕' : ''}</button>`).join('')}</span>`;
const colorRow = (label, key, cur, cols) => `<div class="row"><span class="rl">${label}</span>${dots(key, cur, cols)}</div>`;
const sizeRow = (label, key, v, lo, hi) => `<div class="row"><span class="rl">${label}</span><input type="range" class="rng" data-size="${key}" min="${lo}" max="${hi}" step="${(hi - lo) / 200}" value="${v}"><button class="val" data-sizeval="${key}" data-lo="${lo}" data-hi="${hi}">${Math.round(v * 1000)}</button></div>`;
const chip = (label, on, act, extra = '') => `<button class="chip${on ? ' on' : ''}" data-act="${act}" ${extra}>${label}</button>`;
const icoBtn = (icon, title, act, on = false) => `<button class="chip ico${on ? ' on' : ''}" data-act="${act}" title="${title}" aria-label="${title}">${ic(icon, 20)}</button>`;
const nextClipOf = (p, it) => [...p.clips].filter(c => c.startMs > it.startMs).sort((a, b) => a.startMs - b.startMs)[0];
const FADES = [[0, 'Aus'], [300, '0,3 s'], [600, '0,6 s'], [1000, '1 s'], [2000, '2 s']];
const snap90 = (v, z = 5) => { const q = Math.round(v / 90) * 90; return Math.abs(v - q) < z ? q : v; };

// ---- Panel-Zustand: Reiter und Einklappen ----
let pTab = 'basis', pOpen = true, cropOpen = false, rowsReg = [];
try { pOpen = localStorage.getItem('cutlab-panel') !== '0'; } catch (e) {}
const savePOpen = () => { try { localStorage.setItem('cutlab-panel', pOpen ? '1' : '0'); } catch (e) {} };

// Einheitliche Zeile: Symbol | Regler | Wert (Wert antippen = eintippen, Regler zweimal antippen = Standardwert)
function nrow(o) {
  rowsReg.push(o);
  const i = rowsReg.length - 1, v = o.get();
  const left = o.mute ? `<button class="ri vmute" data-nr-m="${i}" title="${o.title}">${ic(o.iconFor(v), 20)}</button>` : `<span class="ri" title="${o.title}">${o.iconText || ic(o.icon, 20)}</span>`;
  return `<div class="row nr" data-nr="${i}">${left}<input type="range" class="rng" min="${o.lo}" max="${o.hi}" step="${o.step}" value="${Math.min(o.hi, Math.max(o.lo, v))}" aria-label="${o.title}"><button class="val" data-nr-v="${i}" title="${o.title} eintippen">${o.fmt(v)}</button></div>`;
}
let beforeMute = 0;
function bindRows(el) {
  el.querySelectorAll('.nr').forEach(row => {
    const o = rowsReg[+row.dataset.nr], r = row.querySelector('.rng'), lab = row.querySelector('.val'), mb = row.querySelector('[data-nr-m]');
    const show = v => { r.value = Math.min(o.hi, Math.max(o.lo, v)); lab.textContent = o.fmt(v); if (mb) mb.innerHTML = ic(o.iconFor(v), 20); };
    const put = v => { live(() => o.set(v)); show(v); o.after && o.after(); };
    r.oninput = () => { let v = +r.value; if (o.snap) v = o.snap(v); put(v); };
    r.ondblclick = () => put(o.def);
    let lastTap = 0;
    r.addEventListener('pointerup', () => { const n = Date.now(); if (n - lastTap < 400) r.ondblclick(); lastTap = n; });
    lab.onclick = async () => {
      const s = await promptBox(o.title, o.edit(o.get()), o.hint || '', 'decimal');
      const n = parseFloat(String(s).replace(',', '.'));
      if (s != null && !isNaN(n)) put(Math.min(o.max ?? o.hi, Math.max(o.min ?? o.lo, n / (o.unit || 1))));
    };
    if (mb) mb.onclick = () => {
      const cur = o.get();
      let v; if (cur > -60) { beforeMute = cur; v = -60; } else v = beforeMute > -60 ? beforeMute : 0;
      put(v);
    };
  });
}
/** Werte in den Zeilen nachziehen, wenn sie ausserhalb geaendert wurden (z. B. Ziehen in der Vorschau). */
export function syncPanel(el) {
  el.querySelectorAll('.nr').forEach(row => {
    const o = rowsReg[+row.dataset.nr]; if (!o) return;
    const r = row.querySelector('.rng'); if (document.activeElement === r) return;
    const v = o.get(), s = o.fmt(v), lab = row.querySelector('.val');
    if (lab.textContent !== s) { lab.textContent = s; r.value = Math.min(o.hi, Math.max(o.lo, v)); const mb = row.querySelector('[data-nr-m]'); if (mb) mb.innerHTML = ic(o.iconFor(v), 20); }
  });
}
const volRows = (items, set) => nrow({ title: 'Lautstärke in dB', mute: true, iconFor: v => (v <= -60 ? 'volumeoff' : 'volume'), lo: -60, hi: 12, min: -60, max: 24, step: 0.5, def: 0,
  get: () => (items.length ? items[0].gainDb || 0 : 0), set: db => items.forEach(i => set(i, db)), fmt: dbLabel, edit: v => (v <= -60 ? '-60' : v.toFixed(1)),
  hint: '0 = unverändert, negativ = leiser, positiv = lauter. −60 oder weniger = aus. Regler zweimal antippen setzt auf 0 zurück.', snap: v => Math.round(v * 2) / 2 });

// ---- Basis: Größe, Drehung, Position ----
function basisRows(kind, it) {
  const W = S.engine.canvas.width, H = S.engine.canvas.height;
  const sk = kind === 'clip' ? 'sc' : 'scale', lim = { clip: [0.1, 4], video: [0.05, 4], image: [0.05, 1.5] }[kind];
  let h = nrow({ title: 'Zoom-Faktor (1 = normal)', icon: 'zoomin', lo: lim[0], hi: lim[1], min: 0.05, max: 8, step: 0.01, def: kind === 'clip' ? 1 : 0.5, get: () => it[sk] ?? 1, set: v => { it[sk] = v; }, fmt: v => v.toFixed(2) + '×', edit: v => v.toFixed(2),
    snap: v => (kind === 'clip' && Math.abs(v - 1) < 0.03 ? 1 : v) });
  if (isXform(kind)) h += nrow({ title: 'Drehung in Grad', icon: 'rotate', lo: -180, hi: 180, step: 1, min: -360, max: 360, def: 0, get: () => it.rot || 0, set: v => { it.rot = v; }, fmt: v => Math.round(v) + '°', edit: v => String(Math.round(v * 10) / 10), snap: v => snap90(v) });
  h += nrow({ title: 'Position X in Pixel', icon: 'swaph', lo: -W, hi: W, step: 1, min: -4 * W, max: 4 * W, def: 0, get: () => ((it.x ?? 0.5) - 0.5) * W, set: v => { it.x = v / W + 0.5; }, fmt: v => Math.round(v) + ' px', edit: v => String(Math.round(v)), snap: v => (Math.abs(v) < 6 ? 0 : v) });
  h += nrow({ title: 'Position Y in Pixel', icon: 'swapv', lo: -H, hi: H, step: 1, min: -4 * H, max: 4 * H, def: 0, get: () => -((it.y ?? 0.5) - 0.5) * H, set: v => { it.y = 0.5 - v / H; }, fmt: v => Math.round(v) + ' px', edit: v => String(Math.round(v)), snap: v => (Math.abs(v) < 6 ? 0 : v) });
  if (isXform(kind)) {
    const cropped = (it.cl || 0) + (it.ct || 0) + (it.cr || 0) + (it.cb || 0) > 0;
    h += `<div class="row icons">${icoBtn('fit', 'Einpassen (ganzes Bild sichtbar)', 'xfit')}${icoBtn('fill', 'Füllen (Fläche ausfüllen)', 'xfill')}${icoBtn('rot90', '90° drehen', 'xrot')}${icoBtn('crop', 'Zuschneiden', 'xcropt', cropOpen || cropped)}${icoBtn('reset', 'Zurücksetzen', 'xreset')}</div>`;
    if (cropOpen || cropped) for (const [k, ic2, t] of [['cl', '◀', 'links'], ['cr', '▶', 'rechts'], ['ct', '▲', 'oben'], ['cb', '▼', 'unten']])
      h += nrow({ title: 'Zuschnitt ' + t + ' in %', iconText: ic2, lo: 0, hi: 0.9, step: 0.005, min: 0, max: 0.9, def: 0, unit: 100, get: () => it[k] || 0, set: v => { const o = { cl: 'cr', cr: 'cl', ct: 'cb', cb: 'ct' }[k]; it[k] = Math.min(v, 0.95 - (it[o] || 0)); }, fmt: v => Math.round(v * 100) + ' %', edit: v => String(Math.round(v * 1000) / 10) });
  }
  return h;
}
function bindXform(el, kind, it) {
  const vm = () => { const e = S.engine.els.get(it.id); return { w: (e && e.el.videoWidth) || (it.aspect || 0.5625) * 1000, h: (e && e.el.videoHeight) || 1000 }; };
  const A = S.engine.canvas, W = () => A.width, H = () => A.height;
  const q = (a, f) => { const b = el.querySelector(`[data-act=${a}]`); if (b) b.onclick = () => change(f); };
  q('xfit', () => { if (kind === 'clip') { it.sc = 1; it.x = 0.5; it.y = 0.5; } else { const v = vm(), ar = v.w / v.h; it.scale = Math.min(1, (H() / W()) * ar); it.x = 0.5; it.y = 0.5; } });
  q('xfill', () => {
    const v = vm(), ar = v.w / v.h;
    if (kind === 'clip') it.sc = Math.max(W() / v.w, H() / v.h) / Math.min(W() / v.w, H() / v.h);
    else it.scale = Math.max(1, (H() / W()) * ar);
    it.x = 0.5; it.y = 0.5;
  });
  q('xrot', () => { it.rot = Math.round((((it.rot || 0) + 90 + 180) % 360 + 360) % 360 - 180); });
  q('xreset', () => { if (kind === 'clip') it.sc = 1; else it.scale = 0.5; it.x = 0.5; it.y = 0.5; it.rot = 0; it.cl = it.ct = it.cr = it.cb = 0; });
  const ct = el.querySelector('[data-act=xcropt]'); if (ct) ct.onclick = () => { cropOpen = !cropOpen; renderPanel(el, hooksRef); };
}

// ---- Effekte: Lautstärke, Ein-/Ausblenden (Ton und Bild getrennt), Übergang ----
const fadeChips = (cur, act, side) => FADES.map(([ms, l]) => chip(l, cur === ms, act, `data-ms="${ms}" data-side="${side}"`)).join('');
const frow = (icon, label, cur, act, side) => `<div class="row fr"><span class="ri" title="${label}">${ic(icon, 20)}</span><span class="fl">${label}</span><div class="chips">${fadeChips(cur, act, side)}</div></div>`;
function fxRows(kind, it, p) {
  let h = volRows([it], (i, db) => { i.gainDb = db; i.muted = false; });
  const sym = kind === 'video';
  h += frow('volume', sym ? 'Ton ein/aus' : 'Ton ein', fadeInOf(it), 'afin', 'l');
  if (!sym) h += frow('volume', 'Ton aus', fadeOutOf(it), 'afout', 'r');
  if (kind === 'clip' || kind === 'video') {
    h += frow('image', sym ? 'Bild ein/aus' : 'Bild ein', picInOf(it), 'vfin', 'l');
    if (!sym) h += frow('image', 'Bild aus', picOutOf(it), 'vfout', 'r');
  }
  if (kind === 'clip') {
    const next = nextClipOf(p, it), TR = [[0, 'Kein'], [500, '0,5 s'], [1000, '1 s']];
    h += `<div class="row fr"><span class="ri" title="Übergang zum nächsten Clip">${ic('layers', 20)}</span><span class="fl">Übergang</span><div class="chips">${next ? TR.map(([ms, l]) => chip(l, (it.fadeOutMs || 0) === ms && (next.fadeInMs || 0) === ms, 'trans', `data-ms="${ms}"`)).join('') : '<span class="hint">Kein Clip danach.</span>'}</div></div>`;
  }
  return h;
}
function bindFx(el, kind, it, p) {
  const lim = (ms, other) => Math.max(0, Math.min(ms, it.durMs - other));
  const on = (act, f) => el.querySelectorAll(`[data-act=${act}]`).forEach(b => b.onclick = () => change(() => f(+b.dataset.ms)));
  const sym = kind === 'video';
  // Ton aendern: Bild vorher einfrieren, damit es nicht mitlaeuft
  const freeze = () => { if (it.vIn == null) it.vIn = picInOf(it); if (it.vOut == null) it.vOut = picOutOf(it); };
  on('afin', ms => { freeze(); if (sym) it.fadeMs = lim(ms, 0); else it.fadeInMs = lim(ms, it.fadeOutMs || 0); });
  on('afout', ms => { freeze(); it.fadeOutMs = lim(ms, it.fadeInMs || 0); });
  on('vfin', ms => { it.vIn = lim(ms, sym ? 0 : picOutOf(it)); if (sym) it.vOut = it.vIn; });
  on('vfout', ms => { it.vOut = lim(ms, picInOf(it)); });
  const next = kind === 'clip' ? nextClipOf(p, it) : null;
  on('trans', ms => { it.fadeOutMs = lim(ms, it.fadeInMs || 0); delete it.vOut; next.fadeInMs = Math.max(0, Math.min(ms, next.durMs - (next.fadeOutMs || 0))); delete next.vIn; });
}

const TAB_INFO = 'BASIS\nZoom-Faktor (1 = normale Größe), Drehung, Position X/Y. Den Wert rechts antippen und genau eintippen, einen Regler zweimal antippen setzt ihn zurück. Die Drehung rastet bei 0°, 90°, 180°. Die Symbole darunter: Einpassen, Füllen, 90° drehen, Zurücksetzen.\n\nEFFEKTE\nLautstärke in dB (Lautsprecher-Symbol = stumm), Ein- und Ausblenden für Ton und Bild getrennt, Übergang zum nächsten Clip. Die weißen Punkte am Element in der Zeitleiste ziehen geht auch.';
const head = (title, tabs, infoTxt) => `<div class="phead">${tabs ? `<div class="ptabs">${[['basis', 'Basis'], ['fx', 'Effekte']].map(([k, l]) => `<button class="ptab${pTab === k ? ' on' : ''}" data-ptab="${k}">${l}</button>`).join('')}</div>` : `<div class="ptitle">${esc(title)}</div>`}<span class="pgrow"></span>${infoTxt ? infoBtn(title || 'Eigenschaften', infoTxt) : ''}<button class="pcol" data-pcol title="${pOpen ? 'Einklappen' : 'Ausklappen'}" aria-label="${pOpen ? 'Einklappen' : 'Ausklappen'}">${ic(pOpen ? 'expand' : 'collapse', 22)}</button></div>`;

let hooksRef = null;
export function renderPanel(el, hooks) {
  hooksRef = hooks;
  const p = S.project;
  let h = '', bind = () => {};
  rowsReg = [];
  const sel = S.sel, it = selectedItem();
  const wrap = (title, tabs, body, info) => { h = head(title, tabs, info) + (pOpen ? `<div class="pbody">${body}</div>` : ''); };
  if (S.trackSel && !sel) {
    const { kind, lane } = S.trackSel, items = trackItems(kind, lane);
    const hasAudio = ['clip', 'video', 'audio'].includes(kind);
    wrap('Ganze Spur: ' + trackName(kind, lane), false, `<div class="trackhead">Alle ${items.length} Elemente der Spur</div>` + (hasAudio ? volRows(items, (i, db) => { i.gainDb = db; i.muted = false; }) : '<div class="hint">Diese Spur hat keinen Ton.</div>'), null);
    bind = () => bindRows(el);
  } else if (sel && it) {
    const k = sel.kind;
    if (k === 'video' && it.muted) { it.muted = false; it.gainDb = -60; }
    if (k === 'text') {
      wrap('Text', false, `<button class="chip wide" data-act="edit">${ic('edit', 16)} Text ändern</button>` + colorRow('Schrift', 'color', it.color, PALETTE) + colorRow('Kontur', 'outline', it.outline || 'none', OUTLINES) + sizeRow('Schriftgröße', 'size', it.size, 0.02, 0.2), 'Text: Schrift- und Konturfarbe, Größe. Position und Größe kannst du auch direkt in der Vorschau ziehen.');
      bind = () => { bindDots(el, c => { it[c.key] = c.v; }); bindSize(el, (kk, v) => { it[kk] = v; }); el.querySelector('[data-act=edit]')?.addEventListener('click', () => hooks.editText()); };
    } else if (k === 'clip' || k === 'video' || k === 'image' || k === 'audio') {
      const tabs = k === 'clip' || k === 'video';
      const t = tabs ? pTab : (k === 'audio' ? 'fx' : 'basis');
      const title = { image: 'Bild', audio: 'Musik' }[k];
      wrap(title, tabs, (k === 'audio' ? `<div class="hint">${esc(it.name)}</div>` : '') + (t === 'basis' ? basisRows(k, it) : fxRows(k, it, p)), tabs ? TAB_INFO : (k === 'audio' ? 'Musik: Lautstärke in dB und Ein-/Ausblenden. Die weißen Punkte am Element in der Zeitleiste ziehen geht auch.' : 'Bild: Größe und Position. In der Vorschau kannst du es auch direkt ziehen oder mit zwei Fingern vergrößern.'));
      bind = () => {
        bindRows(el);
        if (t === 'basis' && isXform(k)) bindXform(el, k, it);
        if (t === 'fx') {
          if (k === 'audio') { const lim = (ms, o) => Math.max(0, Math.min(ms, it.durMs - o)); const on = (a, f) => el.querySelectorAll(`[data-act=${a}]`).forEach(b => b.onclick = () => change(() => f(+b.dataset.ms))); on('afin', ms => { it.fadeInMs = lim(ms, it.fadeOutMs || 0); }); on('afout', ms => { it.fadeOutMs = lim(ms, it.fadeInMs || 0); }); }
          else bindFx(el, k, it, p);
        }
      };
    } else if (k === 'sub') {
      const st = p.subStyle;
      let body = '';
      if (subTab === 0) body = `<div class="chips">${[['classic', 'Klassisch'], ['karaoke', 'Karaoke'], ['pop', 'Pop-up']].map(([kk, l]) => chip(l, st.kind === kk, 'skind', `data-k="${kk}"`)).join('')}</div>` + colorRow('Schrift', 'color', st.color, PALETTE) + colorRow('Aktives Wort', 'highlight', st.highlight, PALETTE) + colorRow('Kontur', 'outline', st.outline || 'none', OUTLINES);
      else if (subTab === 1) body = sizeRow('Schriftgröße', 'size', st.size, 0.025, 0.15);
      else body = `<div class="chips">${chip('Ohne Satzzeichen', st.hidePunct, 'punct')}<span class="hint">Blendet Punkt, Komma usw. aus.<br>Der Text selbst bleibt erhalten.</span></div>`;
      wrap('Untertitel', false, `<div class="chips">${['Stil', 'Größe', 'Extras'].map((l, i) => chip(l, subTab === i, 'stab', `data-i="${i}"`)).join('')}${chip('Untertitelliste', false, 'slist')}${chip('★ Vorlage laden/speichern', false, 'spreset')}</div>` + body,
        'Stil: Klassisch, Karaoke (aktuelles Wort farbig) oder Pop-up.\nGröße und Farben gelten für alle Untertitel auf einmal. Die Position änderst du direkt in der Vorschau durch Ziehen.\nVorlage: speichert deinen Stil mit Namen und kann ihn als Standard für neue Projekte setzen.\nUntertitelliste: Texte einzeln korrigieren.');
      bind = () => {
        if (!pOpen) return;
        el.querySelectorAll('[data-act=stab]').forEach(b => b.onclick = () => { subTab = +b.dataset.i; renderPanel(el, hooks); });
        el.querySelectorAll('[data-act=skind]').forEach(b => b.onclick = () => change(pp => { pp.subStyle.kind = b.dataset.k; }));
        const pu = el.querySelector('[data-act=punct]'); if (pu) pu.onclick = () => change(pp => { pp.subStyle.hidePunct = !pp.subStyle.hidePunct; });
        el.querySelector('[data-act=slist]').onclick = () => hooks.subList();
        el.querySelector('[data-act=spreset]').onclick = () => presetDialog();
        bindDots(el, c => { S.project.subStyle[c.key] = c.v; });
        bindSize(el, (kk, v) => { S.project.subStyle[kk] = v; });
      };
    }
  }
  el.innerHTML = h;
  el.hidden = !h;
  el.classList.toggle('col', !!h && !pOpen);
  const inner = bind;
  el.querySelectorAll('[data-ptab]').forEach(b => b.onclick = () => { pTab = b.dataset.ptab; if (!pOpen) { pOpen = true; savePOpen(); } renderPanel(el, hooks); });
  const pc = el.querySelector('[data-pcol]'); if (pc) pc.onclick = () => { pOpen = !pOpen; savePOpen(); renderPanel(el, hooks); window.dispatchEvent(new Event('resize')); };
  inner();
}

function bindDots(el, set) {
  el.querySelectorAll('.dots').forEach(d => d.querySelectorAll('.dot').forEach(b => b.onclick = () => {
    live(() => set({ key: d.dataset.key, v: b.dataset.c === 'none' ? null : b.dataset.c }));
    d.querySelectorAll('.dot').forEach(x => x.classList.toggle('on', x === b));
  }));
}
function bindSize(el, set) {
  el.querySelectorAll('[data-size]').forEach(r => {
    const lab = el.querySelector(`[data-sizeval="${r.dataset.size}"]`);
    r.oninput = () => { live(() => set(r.dataset.size, +r.value)); if (lab) lab.textContent = Math.round(r.value * 1000); };
  });
  el.querySelectorAll('[data-sizeval]').forEach(b => b.onclick = async () => {
    const lo = Math.round(b.dataset.lo * 1000), hi = Math.round(b.dataset.hi * 1000);
    const v = await promptBox(b.previousElementSibling ? 'Größe' : 'Größe', b.textContent, `Erlaubt: ${lo} bis ${hi} (50 ist mittelgroß)`, 'numeric');
    const n = parseInt(v, 10);
    if (v != null && !isNaN(n)) { const val = clamp(n, lo, hi) / 1000; live(() => set(b.dataset.sizeval, val)); b.textContent = Math.round(val * 1000); const r = el.querySelector(`[data-size="${b.dataset.sizeval}"]`); if (r) r.value = val; }
  });
}
// ---- Vorlagen ----
export function presetDialog() {
  const build = () => {
    const list = S.presets.map(pr => `<div class="prow" data-n="${esc(pr.name)}"><div class="pmain"><b>${esc(pr.name)}</b><small>${{ classic: 'Klassisch', karaoke: 'Karaoke', pop: 'Pop-up' }[pr.style.kind]} · Größe ${Math.round(pr.style.size * 1000)} · Höhe ${Math.round(pr.style.y * 100)} %</small></div><button class="ib star" data-star>${ic(S.defaultPreset === pr.name ? 'star' : 'starb')}</button><button class="ib" data-del>${ic('delete')}</button></div>`).join('');
    return `<p class="hint">Aktuellen Stil speichern (Art, Größe, Position, Farben):</p><div class="inl"><input class="field" id="pname" placeholder="Name"><button class="btn" id="psave">Speichern</button></div>${S.presets.length ? '<p class="hint">Antippen = anwenden. Stern = Standard für neue Projekte.</p>' : '<p class="hint">Noch keine Vorlagen gespeichert.</p>'}${list}`;
  };
  const m = modal({ title: 'Vorlage laden oder speichern', html: build(), buttons: [{ label: 'Schließen', value: true, primary: true }] });
  const wire = () => {
    const body = m.el.querySelector('.modal-body');
    body.innerHTML = build();
    body.querySelector('#psave').onclick = () => { const n = body.querySelector('#pname').value.trim(); if (n) { savePreset(n); wire(); } };
    body.querySelectorAll('.prow').forEach(r => {
      const name = r.dataset.n;
      r.querySelector('.pmain').onclick = () => { applyPreset(S.presets.find(x => x.name === name)); m.close(); };
      r.querySelector('[data-star]').onclick = () => { toggleDefaultPreset(name); wire(); };
      r.querySelector('[data-del]').onclick = () => { deletePreset(name); wire(); };
    });
  };
  wire();
}

// ---- Untertitelliste ----
export function openSubList(root, hooks) {
  root.hidden = false;
  const draw = () => {
    const subs = [...S.project.subs].sort((a, b) => a.startMs - b.startMs);
    root.innerHTML = `<header class="scr-top"><button class="ib" id="sl-back">${ic('back')}</button><h2>Untertitel</h2></header><div class="scr-body">${subs.length ? subs.map(s => `<div class="subrow" data-id="${s.id}"><button class="time" data-seek>${fmtTime(s.startMs)}</button><textarea rows="2">${esc(s.text)}</textarea><button class="ib" data-del>${ic('delete')}</button></div>`).join('') : '<p class="hint pad">Noch keine Untertitel. Erzeuge sie zuerst über „Untertitel“.</p>'}</div><footer class="scr-foot"><button class="btn" id="sl-reset" ${S.project.subsOrig && S.project.subsOrig.length ? '' : 'disabled'}>Zurücksetzen</button><button class="btn primary" id="sl-ok">Übernehmen</button></footer>`;
    root.querySelector('#sl-back').onclick = () => { root.hidden = true; };
    root.querySelector('#sl-ok').onclick = () => { root.hidden = true; };
    root.querySelector('#sl-reset').onclick = async () => {
      if (!(await confirmBox('Alle Untertitel gehen auf den Stand der automatischen Erzeugung zurück. Deine Änderungen an Text, Zeiten und gelöschte Untertitel sind dann weg. Mit „Rückgängig“ holst du sie zurück.', 'Zurücksetzen'))) return;
      change(p => { p.subs = JSON.parse(JSON.stringify(p.subsOrig || [])); });
      draw();
    };
    root.querySelectorAll('.subrow').forEach(r => {
      const id = +r.dataset.id, s = () => find(S.project, 'sub', id);
      r.querySelector('[data-seek]').onclick = () => { S.pos = s().startMs; emit('seek'); };
      r.querySelector('textarea').oninput = e => live(() => { const x = s(), t = e.target.value, ws = t.split(/\s+/).filter(Boolean); x.text = t; x.words = x.words && x.words.length === ws.length ? x.words.map((w, i) => ({ ...w, t: ws[i] })) : evenWords(t, x.startMs, x.endMs); });
      r.querySelector('[data-del]').onclick = () => { change(p => { p.subs.splice(p.subs.findIndex(x => x.id === id), 1); }); draw(); };
    });
  };
  draw();
}

// ---- Projekte ----
export async function openProjects(root, hooks) {
  await saveNow();
  root.hidden = false;
  const draw = async () => {
    const list = await listProjects();
    root.innerHTML = `<header class="scr-top"><button class="ib" id="pr-back">${ic('back')}</button><h2>Projekte</h2><button class="btn primary" id="pr-new">${ic('add', 18)} Neu</button></header><div class="scr-body">${list.map(r => `<div class="prj" data-id="${r.id}"><div class="pthumb">${r.thumb ? `<img src="${r.thumb}" alt="">` : ic('movie', 28)}</div><div class="pmain"><b>${esc(r.name)}</b><small>${fmtTime(r.total || 0)} · ${new Date(r.updated).toLocaleString('de-DE')}</small></div><button class="ib" data-ren>${ic('edit')}</button><button class="ib" data-del>${ic('delete')}</button></div>`).join('')}</div>`;
    root.querySelector('#pr-back').onclick = () => { root.hidden = true; };
    root.querySelector('#pr-new').onclick = async () => { await newProj(); root.hidden = true; };
    root.querySelectorAll('.prj').forEach(r => {
      const id = r.dataset.id;
      r.querySelector('.pmain').onclick = r.querySelector('.pthumb').onclick = async () => { await loadProject(id); root.hidden = true; };
      r.querySelector('[data-ren]').onclick = async () => { const rec = list.find(x => x.id === id); const n = await promptBox('Projektname', rec.name); if (n && n.trim()) { await renameProject(id, n.trim()); draw(); } };
      r.querySelector('[data-del]').onclick = async () => {
        if (!(await confirmBox('Projekt wirklich löschen? Das lässt sich nicht rückgängig machen.', 'Löschen'))) return;
        if (id === S.project.id) { await deleteProject(id); await newProj(); } else await deleteProject(id);
        draw();
      };
    });
  };
  draw();
}

export const HELP = 'Vorschau: Tippen startet/stoppt das Video. Zwei Finger (nicht auf dem ausgewählten Element) oder Mausrad zoomen die Ansicht, so siehst du auch Griffe außerhalb der Leinwand. Ein Element schiebst du direkt in der Vorschau; es rastet an Rand, Ecke und Mitte der Leinwand ein. Zwei Finger auf dem ausgewählten Element machen es größer und drehen es. Der Knopf oben rechts in der Vorschau öffnet die Eigenschaften (Zoom, Position, Drehung zum Eintippen).\n\nZeitleiste: Die rote Marke oder das Lineal ziehen spult. Leere Fläche ziehen oder Mausrad verschiebt die Ansicht. Weiße Ränder eines Elements ziehen kürzt es.\n\n+ Media: legt Neues auf die erste freie Spur. + Overlay: legt es sofort auf eine neue, höhere Spur darüber.\n\nUntertitel: erzeugt sie automatisch aus der Sprache. Danach kannst du Stil, Größe und Texte ändern.\n\nDas (i) ganz unten rechts erklärt alles ausführlich.';
