// Einstellungs-Leiste unter der Timeline (je nach Auswahl), Dialoge, Listen
import { S, emit, live, change, select, selectedItem, split, deleteSelected, undo, savePreset, deletePreset, toggleDefaultPreset, applyPreset, trackItems, listProjects, deleteProject, renameProject, loadProject, newProj, saveNow } from './state.js';
import { find, listOf, laneOf, dbLabel, trackName, evenWords, fmtTime, clamp, uid } from './model.js';
import { ic, esc, infoBtn, modal, promptBox, confirmBox, alertBox } from './ui.js';

const PALETTE = ['#ffffff', '#ffd400', '#00e5ff', '#ff4081', '#69f0ae', '#ff5252'];
const OUTLINES = ['#000000', '#ffffff', '#1f2a44', 'none'];
let subTab = 0;

const dots = (key, cur, cols) => `<span class="dots" data-key="${key}">${cols.map(c => `<button class="dot${c === cur ? ' on' : ''}${c === 'none' ? ' none' : ''}" data-c="${c}" style="background:${c === 'none' ? 'transparent' : c}">${c === 'none' ? '✕' : ''}</button>`).join('')}</span>`;
const colorRow = (label, key, cur, cols) => `<div class="row"><span class="rl">${label}</span>${dots(key, cur, cols)}</div>`;
const sizeRow = (label, key, v, lo, hi) => `<div class="row"><span class="rl">${label}</span><input type="range" class="rng" data-size="${key}" min="${lo}" max="${hi}" step="${(hi - lo) / 200}" value="${v}"><button class="val" data-sizeval="${key}" data-lo="${lo}" data-hi="${hi}">${Math.round(v * 1000)}</button></div>`;
const volRow = (db, id = 'vol') => `<div class="row vol"><button class="vi vmute" id="${id}m" title="Stumm / wieder laut">${ic(db <= -60 ? 'volumeoff' : 'volume', 20)}</button><input type="range" class="rng" id="${id}" min="-60" max="12" step="0.5" value="${clamp(db, -60, 12)}"><button class="val db" id="${id}v">${dbLabel(db)}</button>${infoBtn('Lautstärke', '0 dB = Originallautstärke. Negativ = leiser, positiv = lauter (bis +12 dB). −60 dB = aus.\nDen Wert rechts antippen und genau eintippen, oder den Regler zweimal antippen für 0 dB.')}</div>`;
const FADES = [[0, 'Aus'], [300, '0,3 s'], [600, '0,6 s'], [1000, '1 s'], [2000, '2 s']];
const FADE_INFO = 'Einblenden / Ausblenden: Lautstärke (und bei Videos das Bild) wird am Anfang bzw. Ende weich hoch- oder heruntergeregelt.\nDu kannst auch die weißen Punkte oben im ausgewählten Element in der Timeline ziehen.';
const fadeRow = (label, act, cur) => `<div class="row"><span class="rl">${label}</span><div class="chips">${FADES.map(([ms, l]) => chip(l, cur === ms, act, `data-ms="${ms}"`)).join('')}</div></div>`;
const nextClipOf = (p, it) => [...p.clips].filter(c => c.startMs > it.startMs).sort((a, b) => a.startMs - b.startMs)[0];
const chip = (label, on, act, extra = '') => `<button class="chip${on ? ' on' : ''}" data-act="${act}" ${extra}>${label}</button>`;

// ---- Bild transformieren (Hauptclip + Overlay-Video) ----
const rotRow = it => `<div class="row"><span class="rl">Drehung</span><input type="range" class="rng" id="xrotr" min="-180" max="180" step="1" value="${it.rot || 0}"><span class="val" id="xrotv">${Math.round(it.rot || 0)}°</span></div>`;
function xformRows(kind, it) {
  const sizeKey = kind === 'clip' ? 'sc' : 'scale', mn = kind === 'clip' ? 0.1 : 0.05, mx = kind === 'clip' ? 4 : 2;
  const cropped = (it.cl || 0) + (it.ct || 0) + (it.cr || 0) + (it.cb || 0) > 0;
  return `<div class="row"><span class="rl wide">Bild</span><div class="chips">${chip('Einpassen', false, 'xfit')}${chip('Füllen', false, 'xfill')}${chip('↻ 90°', false, 'xrot')}${chip('Zurücksetzen', false, 'xreset')}${cropped ? chip('Zuschnitt weg', false, 'xcrop') : ''}${infoBtn('Bild verschieben und verformen', 'Tippe in der Vorschau auf das Bild: Dann siehst du den weißen Rahmen.\n• Bild ziehen = verschieben\n• Eckpunkt ziehen = größer/kleiner\n• Kantenpunkt ziehen = zuschneiden\n• grüner Kreis oben = drehen\n• zwei Finger = größer/kleiner und drehen, am PC Umschalt + Mausrad = Größe, Mausrad allein zoomt die Ansicht\n\nEinpassen: ganzes Bild sichtbar (evtl. Ränder). Füllen: Bildfläche komplett ausfüllen (Rand wird abgeschnitten). Das graue Feld in der Vorschau ist dein Bildformat, leere Stellen werden im Export schwarz.')}</div></div>` +
    `<div class="row"><span class="rl">Größe</span><input type="range" class="rng" data-size="${sizeKey}" min="${mn}" max="${mx}" step="0.005" value="${it[sizeKey] ?? 1}"></div>` + rotRow(it);
}
function bindXform(el, kind, it) {
  const sizeKey = kind === 'clip' ? 'sc' : 'scale';
  const vm = () => { const e = S.engine.els.get(it.id); return { w: (e && e.el.videoWidth) || (it.aspect || 0.5625) * 1000, h: (e && e.el.videoHeight) || 1000 }; };
  const A = S.engine.canvas, W = () => A.width, H = () => A.height;
  const cropAspect = () => { const v = vm(); return (v.w * (1 - (it.cl || 0) - (it.cr || 0))) / (v.h * (1 - (it.ct || 0) - (it.cb || 0))); };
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
  q('xcrop', () => { it.cl = it.ct = it.cr = it.cb = 0; });
  bindSize(el, (k, v) => { it[k] = v; });
  const rr = el.querySelector('#xrotr'), rv = el.querySelector('#xrotv');
  rr.oninput = () => { const d = +rr.value; live(() => { it.rot = d; }); rv.textContent = d + '°'; };
  rr.ondblclick = () => { live(() => { it.rot = 0; }); rr.value = 0; rv.textContent = '0°'; };
}

export function renderPanel(el, hooks) {
  const p = S.project;
  let h = '', bind = () => {};
  const sel = S.sel, it = selectedItem();
  if (S.trackSel && !sel) {
    const { kind, lane } = S.trackSel, items = trackItems(kind, lane);
    const hasAudio = ['clip', 'video', 'audio'].includes(kind);
    h = `<div class="trackhead">Ganze Spur: ${trackName(kind, lane)} (alle ${items.length} Clips)</div>` + (hasAudio ? volRow(items.length ? items[0].gainDb || 0 : 0) : '<div class="hint">Diese Spur hat keinen Ton.</div>');
    bind = () => bindVol(el, () => items[0]?.gainDb || 0, db => items.forEach(i => { i.gainDb = db; }));
  } else if (sel && it) {
    if (sel.kind === 'text') {
      h = `<button class="chip wide" data-act="edit">${ic('edit', 16)} Text ändern</button>` + colorRow('Schrift', 'color', it.color, PALETTE) + colorRow('Kontur', 'outline', it.outline || 'none', OUTLINES) + sizeRow('Schriftgröße', 'size', it.size, 0.02, 0.2);
      bind = () => { bindDots(el, c => { it[c.key] = c.v; }); bindSize(el, (k, v) => { it[k] = v; }); el.querySelector('[data-act=edit]').onclick = () => hooks.editText(); };
    } else if (sel.kind === 'video') {
      h = `<div class="chips">${chip(it.muted ? 'Ton aus' : 'Ton an', it.muted, 'mute')}${[[0, 'Ohne Fade'], [300, 'Fade 0,3 s'], [600, 'Fade 0,6 s'], [1000, 'Fade 1 s']].map(([ms, l]) => chip(l, it.fadeMs === ms, 'fade', `data-ms="${ms}"`)).join('')}</div>` + volRow(it.gainDb || 0) + xformRows('video', it);
      bind = () => {
        bindVol(el, () => it.gainDb || 0, db => { it.gainDb = db; });
        el.querySelector('[data-act=mute]').onclick = () => { change(() => { it.muted = !it.muted; }); };
        el.querySelectorAll('[data-act=fade]').forEach(b => b.onclick = () => change(() => { it.fadeMs = +b.dataset.ms; }));
        bindXform(el, 'video', it);
      };
    } else if (sel.kind === 'image') {
      h = `<div class="row"><span class="rl wide">Größe (oder mit zwei Fingern in der Vorschau)</span></div><div class="row"><input type="range" class="rng" data-size="scale" min="0.05" max="1.5" step="0.005" value="${it.scale}"></div>`;
      bind = () => bindSize(el, (k, v) => { it[k] = v; });
    } else if (sel.kind === 'clip' || sel.kind === 'audio') {
      const next = sel.kind === 'clip' ? nextClipOf(p, it) : null;
      const TR = [[0, 'Kein'], [500, '0,5 s'], [1000, '1 s']];
      h = (sel.kind === 'clip' ? xformRows('clip', it) : '') + (sel.kind === 'audio' ? `<div class="hint">${esc(it.name)}</div>` : '') + volRow(it.gainDb || 0) +
        fadeRow('Einblenden', 'fin', it.fadeInMs || 0) + fadeRow('Ausblenden', 'fout', it.fadeOutMs || 0) +
        (sel.kind === 'clip' ? `<div class="row"><span class="rl">Übergang</span><div class="chips">${next ? TR.map(([ms, l]) => chip(l, (it.fadeOutMs || 0) === ms && (next.fadeInMs || 0) === ms, 'trans', `data-ms="${ms}"`)).join('') : '<span class="hint">Kein weiterer Clip danach.</span>'}${infoBtn('Übergang', 'Blendet den Clip am Ende aus und den nächsten Clip am Anfang ein (Schwarzblende). Die Länge gilt für beide Seiten.\nOhne Lücke entsteht ein weicher Schnitt, mit Lücke blendet das Bild durch Schwarz.')}</div></div>` : '') +
        `<div class="row"><span class="hint">${infoBtn('Ein-/Ausblenden', FADE_INFO)} Ein-/Ausblenden</span></div>`;
      bind = () => {
        if (sel.kind === 'clip') bindXform(el, 'clip', it);
        bindVol(el, () => it.gainDb || 0, db => { it.gainDb = db; });
        const lim = (ms, other) => Math.max(0, Math.min(ms, it.durMs - other));
        el.querySelectorAll('[data-act=fin]').forEach(b => b.onclick = () => change(() => { it.fadeInMs = lim(+b.dataset.ms, it.fadeOutMs || 0); }));
        el.querySelectorAll('[data-act=fout]').forEach(b => b.onclick = () => change(() => { it.fadeOutMs = lim(+b.dataset.ms, it.fadeInMs || 0); }));
        el.querySelectorAll('[data-act=trans]').forEach(b => b.onclick = () => change(() => { const ms = +b.dataset.ms; it.fadeOutMs = lim(ms, it.fadeInMs || 0); next.fadeInMs = Math.max(0, Math.min(ms, next.durMs - (next.fadeOutMs || 0))); }));
      };
    } else if (sel.kind === 'sub') {
      const st = p.subStyle;
      let body = '';
      if (subTab === 0) body = `<div class="chips">${[['classic', 'Klassisch'], ['karaoke', 'Karaoke'], ['pop', 'Pop-up']].map(([k, l]) => chip(l, st.kind === k, 'skind', `data-k="${k}"`)).join('')}</div>` + colorRow('Schrift', 'color', st.color, PALETTE) + colorRow('Aktives Wort', 'highlight', st.highlight, PALETTE) + colorRow('Kontur', 'outline', st.outline || 'none', OUTLINES);
      else if (subTab === 1) body = sizeRow('Schriftgröße', 'size', st.size, 0.025, 0.15);
      else body = `<div class="chips">${chip('Ohne Satzzeichen', st.hidePunct, 'punct')}<span class="hint">Blendet Punkt, Komma usw. aus.<br>Der Text selbst bleibt erhalten.</span></div>`;
      h = `<div class="chips">${['Stil', 'Größe', 'Extras'].map((l, i) => chip(l, subTab === i, 'stab', `data-i="${i}"`)).join('')}${chip('Untertitelliste', false, 'slist')}${chip('★ Vorlage laden/speichern', false, 'spreset')}${infoBtn('Untertitel-Stil', 'Stil: Klassisch, Karaoke (aktuelles Wort farbig) oder Pop-up.\nGröße und Farben gelten für alle Untertitel auf einmal. Die Position änderst du direkt in der Vorschau durch Ziehen.\nVorlage: speichert deinen Stil mit Namen und kann ihn als Standard für neue Projekte setzen.\nUntertitelliste: Texte einzeln korrigieren.')}</div>` + body;
      bind = () => {
        el.querySelectorAll('[data-act=stab]').forEach(b => b.onclick = () => { subTab = +b.dataset.i; renderPanel(el, hooks); });
        el.querySelectorAll('[data-act=skind]').forEach(b => b.onclick = () => change(pp => { pp.subStyle.kind = b.dataset.k; }));
        const pu = el.querySelector('[data-act=punct]'); if (pu) pu.onclick = () => change(pp => { pp.subStyle.hidePunct = !pp.subStyle.hidePunct; });
        el.querySelector('[data-act=slist]').onclick = () => hooks.subList();
        el.querySelector('[data-act=spreset]').onclick = () => presetDialog();
        bindDots(el, c => { S.project.subStyle[c.key] = c.v; });
        bindSize(el, (k, v) => { S.project.subStyle[k] = v; });
      };
    }
  }
  el.innerHTML = h;
  el.hidden = !h;
  bind();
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
let beforeMute = 0;
function bindVol(el, get, set) {
  const r = el.querySelector('#vol'), lab = el.querySelector('#volv');
  if (!r) return;
  const mb = el.querySelector('#volm');
  const icon = db => { if (mb) mb.innerHTML = ic(db <= -60 ? 'volumeoff' : 'volume', 20); };
  if (mb) mb.onclick = () => {
    const cur = get();
    let db;
    if (cur > -60) { beforeMute = cur; db = -60; } else db = beforeMute > -60 ? beforeMute : 0;
    live(() => set(db)); r.value = clamp(db, -60, 12); lab.textContent = dbLabel(db); icon(db);
  };
  r.oninput = () => { const db = Math.round(+r.value * 2) / 2; live(() => set(db)); lab.textContent = dbLabel(db); icon(db); };
  r.ondblclick = () => { live(() => set(0)); r.value = 0; lab.textContent = dbLabel(0); icon(0); };
  let lastTap = 0;
  r.addEventListener('pointerup', () => { const n = Date.now(); if (n - lastTap < 400) r.ondblclick(); lastTap = n; });
  lab.onclick = async () => {
    const v = await promptBox('Lautstärke in dB', get() <= -60 ? '-60' : get().toFixed(1), '0 = unverändert, negativ = leiser, positiv = lauter. −60 oder weniger = aus. Den Regler zweimal antippen setzt auf 0 dB zurück.');
    const n = parseFloat(String(v).replace(',', '.'));
    if (v != null && !isNaN(n)) { const db = clamp(n, -60, 24); live(() => set(db)); r.value = clamp(db, -60, 12); lab.textContent = dbLabel(db); icon(db); }
  };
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

export const HELP = 'Vorschau: Tippen startet/stoppt das Video. Zwei Finger (nicht auf dem ausgewählten Element) oder Mausrad zoomen die Ansicht, so siehst du auch Griffe außerhalb der Leinwand. Ein Element schiebst du direkt in der Vorschau; es rastet an Rand, Ecke und Mitte der Leinwand ein. Zwei Finger auf dem ausgewählten Element machen es größer und drehen es. Der Knopf oben rechts in der Vorschau öffnet die Eigenschaften (Zoom, Position, Drehung zum Eintippen).\n\nTimeline: Die 0 sitzt links. Die rote Marke oben (oder das Lineal) ziehen spult, beim Abspielen läuft die Zeitleiste mit. Leere Fläche ziehen oder Mausrad verschiebt die Ansicht.\n\n+ Media: legt Neues auf die erste freie Spur. + Overlay: legt es sofort auf eine neue, höhere Spur darüber.\n\nUntertitel: erzeugt sie automatisch aus der Sprache. Danach kannst du Stil, Größe und Texte ändern.\n\nMit dem (i) neben den Bereichen bekommst du zu jedem Teil eine kurze Erklärung.';
