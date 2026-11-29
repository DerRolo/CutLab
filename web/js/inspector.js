// Eigenschaften-Fenster (wie bei DaVinci): Zoom, Position X/Y, Drehung, Zuschnitt des ausgewaehlten Elements zum Ablesen und Eintippen
import { S, live, selectedItem } from './state.js';
import { isXform, clamp } from './model.js';
import { ic } from './ui.js';

export function initInspector(host, btn, engine, onChange, onFitView) {
  let open = false, key = '';
  try { open = localStorage.getItem('cutlab-insp') === '1'; } catch (e) {}
  const W = () => engine.canvas.width, H = () => engine.canvas.height;
  const num = (v, d = 0) => String(Math.round(v * 10 ** d) / 10 ** d);

  // Zeilen je nach Elementart
  function rowsFor(kind) {
    const tgt = it => (kind === 'sub' ? S.project.subStyle : it);
    const rows = [];
    if (kind === 'clip') rows.push({ id: 'zoom', l: 'Zoom', u: '×', get: it => it.sc ?? 1, set: (it, v) => { it.sc = clamp(v, 0.05, 8); }, d: 2 });
    else if (kind === 'video') rows.push({ id: 'zoom', l: 'Größe', u: '×', get: it => it.scale, set: (it, v) => { it.scale = clamp(v, 0.05, 4); }, d: 2 });
    else if (kind === 'image') rows.push({ id: 'zoom', l: 'Größe', u: '×', get: it => it.scale, set: (it, v) => { it.scale = clamp(v, 0.05, 1.5); }, d: 2 });
    else if (kind === 'text') rows.push({ id: 'zoom', l: 'Größe', u: '%', get: it => it.size * 100, set: (it, v) => { it.size = clamp(v / 100, 0.02, 0.2); }, d: 1 });
    else if (kind === 'sub') rows.push({ id: 'zoom', l: 'Größe', u: '%', get: () => S.project.subStyle.size * 100, set: (it, v) => { S.project.subStyle.size = clamp(v / 100, 0.025, 0.15); }, d: 1 });
    rows.push({ id: 'x', l: 'Pos. X', u: 'px', get: it => ((tgt(it).x ?? 0.5) - 0.5) * W(), set: (it, v) => { tgt(it).x = v / W() + 0.5; }, d: 0 });
    rows.push({ id: 'y', l: 'Pos. Y', u: 'px', get: it => -((tgt(it).y ?? 0.5) - 0.5) * H(), set: (it, v) => { tgt(it).y = 0.5 - v / H(); }, d: 0 });
    if (isXform(kind)) {
      rows.push({ id: 'rot', l: 'Drehung', u: '°', get: it => it.rot || 0, set: (it, v) => { it.rot = clamp(v, -360, 360); }, d: 1 });
      for (const [k, l] of [['cl', 'Links'], ['cr', 'Rechts'], ['ct', 'Oben'], ['cb', 'Unten']])
        rows.push({ id: k, l: 'Zuschnitt ' + l.toLowerCase(), u: '%', sec: k === 'cl' ? 'Zuschneiden' : null, get: it => (it[k] || 0) * 100, set: (it, v) => { it[k] = clamp(v / 100, 0, 0.9); }, d: 1 });
    }
    return rows;
  }

  const ICON = { zoom: 'zoomin', x: 'swaph', y: 'swapv', rot: 'rotate' };
  const cats = { tf: true, crop: false };
  try { Object.assign(cats, JSON.parse(localStorage.getItem('cutlab-cats') || '{}')); } catch (e) {}
  let rows = [];
  function build() {
    const sel = S.sel, it = sel && selectedItem();
    key = sel ? sel.kind + ':' + sel.id : '';
    if (!it) { host.innerHTML = '<h4>Eigenschaften</h4><div class="none">Wähle ein Element aus (in der Zeitleiste oder durch Antippen in der Vorschau).</div><button class="rs ico" data-view title="Ansicht einpassen">' + ic('fit', 18) + '</button>'; rows = []; return; }
    rows = rowsFor(sel.kind);
    const names = { clip: 'Video', video: 'Overlay-Video', image: 'Bild', text: 'Text', sub: 'Untertitel' };
    let h = `<h4>${names[sel.kind] || 'Element'}</h4>`, cur = null;
    const closeCat = () => { if (cur) h += '</div></div>'; cur = null; };
    for (const r of rows) {
      const cr = /^c[ltrb]$/.test(r.id), cat = cr ? 'crop' : 'tf';
      if (cat !== cur) { closeCat(); cur = cat; const shut = cats[cat] === false; h += `<div class="cat${shut ? ' shut' : ''}" data-cat="${cat}"><button class="ch" data-cath="${cat}"><span class="car">▾</span> ${cat === 'crop' ? 'Zuschneiden' : 'Transformieren'}</button><div class="cb">`; }
      h += `<label class="ir${cr ? ' crop' : ''}"><span class="il" title="${r.l}">${ICON[r.id] ? ic(ICON[r.id], 16) : ''}${cr ? ({ cl: '⇤ ', cr: '⇥ ', ct: '⤒ ', cb: '⤓ ' }[r.id]) + r.l.replace('Zuschnitt ', '') : ''}</span><input type="number" inputmode="decimal" step="${r.d === 2 ? 0.01 : r.d ? 0.1 : 1}" data-r="${r.id}"><i>${r.u}</i></label>`;
    }
    closeCat();
    h += '<div class="cat" data-cat="act"><div class="cb acts">';
    if (isXform(sel.kind)) h += `<button class="rs ico" data-reset title="Zurücksetzen">${ic('reset', 18)}</button>`;
    h += `<button class="rs ico" data-view title="Ansicht einpassen">${ic('fit', 18)}</button></div></div>`;
    host.innerHTML = h;
  }

  function refresh() {
    if (!open) return;
    const sel = S.sel, k = sel ? sel.kind + ':' + sel.id : '';
    if (k !== key || (sel && !host.querySelector('input') && selectedItem())) build();
    const it = sel && selectedItem(); if (!it) return;
    for (const r of rows) {
      const inp = host.querySelector(`[data-r="${r.id}"]`);
      if (inp && document.activeElement !== inp) { const v = num(r.get(it), r.d); if (inp.value !== v) inp.value = v; }
    }
  }

  host.addEventListener('input', e => {
    const inp = e.target.closest('[data-r]'); if (!inp) return;
    const r = rows.find(x => x.id === inp.dataset.r), v = parseFloat(inp.value.replace(',', '.'));
    if (!r || !Number.isFinite(v)) return;
    const it = selectedItem(); if (!it) return;
    live(() => r.set(it, v));
    onChange && onChange();
  });
  host.addEventListener('click', e => {
    const ch = e.target.closest('[data-cath]');
    if (ch) { const k = ch.dataset.cath, box = ch.parentElement; box.classList.toggle('shut'); cats[k] = !box.classList.contains('shut'); try { localStorage.setItem('cutlab-cats', JSON.stringify(cats)); } catch (er) {} return; }
    if (e.target.closest('[data-view]')) { onFitView && onFitView(); return; }
    if (!e.target.closest('[data-reset]')) return;
    const it = selectedItem(); if (!it) return;
    live(() => { if (S.sel.kind === 'clip') it.sc = 1; else it.scale = 0.5; it.x = 0.5; it.y = 0.5; it.rot = 0; it.cl = it.ct = it.cr = it.cb = 0; });
    onChange && onChange();
  });
  host.addEventListener('pointerdown', e => e.stopPropagation());
  host.addEventListener('wheel', e => e.stopPropagation());

  function setOpen(v) {
    open = v; host.hidden = !v; btn.classList.toggle('on', v); host.parentElement.classList.toggle('insp-open', v);
    try { localStorage.setItem('cutlab-insp', v ? '1' : '0'); } catch (e) {}
    if (v) { key = '\u0000'; refresh(); }
  }
  btn.onclick = () => setOpen(!open);
  btn.addEventListener('pointerdown', e => e.stopPropagation());
  setOpen(open);
  return { refresh };
}
