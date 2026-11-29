// Mehrspur-Timeline mit festem Playhead in der Mitte, Verschieben, Kuerzen, Andocken
import { S, emit, snap, select, selectTrack, deleteTrack, overwrite, compactLanes, maxLane, total, trackItems } from './state.js';
import { listOf, find, laneOf, setLane, endOf, trackName, KINDS, fmtTime, clamp, dbToLin, fadeInOf, fadeOutOf, setFadeOn } from './model.js';
import { esc, confirmBox, vibrate } from './ui.js';

const ROW = 30, STRIDE = 32, RULER = 20, LABEL = 58;
const COLORS = { clip: '#3d6fd8', sub: '#e0a526', text: '#8e55d6', image: '#2fa36b', audio: '#d64f86' };
const colorFor = (kind, lane) => (kind === 'video' ? (lane % 2 === 0 ? '#2e9cca' : '#5c6bc0') : COLORS[kind]);

export const ui = { guide: null, edge: null };   // gelbe Einrastlinie, rote Kantenmarkierung

function buildRows(p) {
  const rows = [];
  const lanes = (list, key) => [...new Set(list.map(i => i[key]))];
  lanes(p.videos, 'track').sort((a, b) => b - a).forEach(l => rows.push({ kind: 'video', lane: l }));
  rows.push({ kind: 'clip', lane: 0 });
  if (p.subs.length) rows.push({ kind: 'sub', lane: 0 });
  lanes(p.texts, 'lane').sort((a, b) => b - a).forEach(l => rows.push({ kind: 'text', lane: l }));
  lanes(p.images, 'lane').sort((a, b) => b - a).forEach(l => rows.push({ kind: 'image', lane: l }));
  lanes(p.audios, 'lane').sort((a, b) => a - b).forEach(l => rows.push({ kind: 'audio', lane: l }));
  return rows;
}

// Tonkurve und Ein-/Ausblenden auf dem Element zeichnen
function drawWave(cv, { kind, it, m }) {
  if (!cv) return;
  const c = cv.getContext('2d'), W = cv.width, H = cv.height;
  const dur = it.durMs, pk = m && m.peaks;
  if (pk) {
    const gain = Math.min(2, dbToLin(it.gainDb || 0) * (it.muted ? 0 : 1));
    const inMs = it.inMs || 0, per = m.peakMs;
    const mid = kind === 'audio' ? H / 2 : H * 0.72, amp = kind === 'audio' ? H * 0.46 : H * 0.26;
    c.fillStyle = kind === 'audio' ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.85)';
    for (let x = 0; x < W; x++) {
      const a = Math.floor((inMs + (x / W) * dur) / per), b = Math.max(a + 1, Math.floor((inMs + ((x + 1) / W) * dur) / per));
      let mx = 0;
      for (let i = a; i < b && i < pk.length; i++) if (pk[i] > mx) mx = pk[i];
      const h = Math.min(1, Math.pow(Math.min(1, mx * gain), 0.75)) * amp;
      if (h > 0.4) c.fillRect(x, mid - h, 1, h * 2);
    }
  }
  // Fade-Rampen wie bei DaVinci: dunkles Dreieck + Linie
  const fi = Math.min(fadeInOf(it), dur), fo = Math.min(fadeOutOf(it), dur);
  c.fillStyle = 'rgba(0,0,0,.45)'; c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 1.5;
  if (fi > 0) { const x = (fi / dur) * W; c.beginPath(); c.moveTo(0, 0); c.lineTo(x, 0); c.lineTo(0, H); c.closePath(); c.fill(); c.beginPath(); c.moveTo(0, H); c.lineTo(x, 0); c.stroke(); }
  if (fo > 0) { const x = W - (fo / dur) * W; c.beginPath(); c.moveTo(W, 0); c.lineTo(x, 0); c.lineTo(W, H); c.closePath(); c.fill(); c.beginPath(); c.moveTo(W, H); c.lineTo(x, 0); c.stroke(); }
}

export function initTimeline(root) {
  root.innerHTML = `<div class="tl-labels"><div class="tl-labels-in"></div></div><div class="tl-scroll"><div class="tl-inner"></div></div><div class="tl-playhead"></div>`;
  const labels = root.querySelector('.tl-labels-in'), labelsBox = root.querySelector('.tl-labels');
  const scroll = root.querySelector('.tl-scroll'), inner = root.querySelector('.tl-inner');
  const head = root.querySelector('.tl-playhead');
  let rows = [], half = 100, lastSet = -1, g = null;
  const ppm = () => S.zoom / 1000;

  function layout() {
    half = Math.max(50, scroll.clientWidth / 2);
    head.style.left = LABEL + half + 'px';
  }

  function rebuild() {
    layout();
    const p = S.project, k = ppm();
    rows = buildRows(p);
    const rowIdx = new Map(rows.map((r, i) => [r.kind + ':' + r.lane, i]));
    const W = half * 2 + total() * k, H = RULER + STRIDE * rows.length;
    // Ruler
    const dps = S.zoom;
    const step = dps < 4 ? 60 : dps < 10 ? 30 : dps < 25 ? 10 : dps < 40 ? 5 : dps > 200 ? 0.25 : 1;
    const labelStep = dps < 25 ? step : dps > 200 ? 1 : step;
    let h = `<div class="ruler" style="width:${W}px"></div>`;
    for (let t = 0; t * 1000 <= total() + 1000; t += labelStep) {
      const x = half + t * 1000 * k;
      const txt = t >= 60 ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : (Number.isInteger(t) ? t + 's' : t.toFixed(2) + 's');
      h += `<span class="tick" style="left:${x}px">${txt}</span>`;
    }
    rows.forEach((r, i) => { h += `<div class="rowbg" style="top:${RULER + STRIDE * i}px;width:${W}px"></div>`; });
    const items = [], waves = [];
    p.clips.slice().sort((a, b) => a.startMs - b.startMs).forEach((c, i) => items.push({ kind: 'clip', it: c, label: `Clip ${i + 1}` }));
    p.videos.forEach(v => items.push({ kind: 'video', it: v, label: 'Overlay' }));
    p.subs.forEach(s => items.push({ kind: 'sub', it: s, label: s.text }));
    p.texts.forEach(t => items.push({ kind: 'text', it: t, label: t.text }));
    p.images.forEach(i => items.push({ kind: 'image', it: i, label: 'Bild' }));
    p.audios.forEach(a => items.push({ kind: 'audio', it: a, label: a.name }));
    for (const { kind, it, label } of items) {
      const ri = rowIdx.get(kind + ':' + laneOf(kind, it));
      if (ri == null) continue;
      const left = half + it.startMs * k, width = Math.max(12, (endOf(it) - it.startMs) * k);
      const sel = S.sel && S.sel.kind === kind && S.sel.id === it.id;
      let thumbs = '';
      const m = it.mid && S.engine.media.get(it.mid);
      if (m && m.kind === 'video') {
        S.engine.ensureThumbs(it.mid);
        if (m.thumbs.length) {
          const n = Math.min(80, Math.ceil(width / 48));
          for (let i = 0; i < n; i++) {
            const src = (it.inMs || 0) + (i * 48 + 24) / k;
            let best = m.thumbs[0];
            for (const t of m.thumbs) if (Math.abs(t.ms - src) < Math.abs(best.ms - src)) best = t;
            thumbs += `<i style="left:${i * 48}px;background-image:url(${best.url})"></i>`;
          }
        }
      }
      const hw = Math.max(6, Math.min(24, width / 2.4));
      const hasSound = kind === 'clip' || kind === 'video' || kind === 'audio';
      let wave = '', knobs = '';
      if (hasSound) {
        wave = `<canvas class="wave" data-wid="${it.id}" width="${Math.min(3000, Math.max(8, Math.ceil(width)))}" height="30"></canvas>`;
        waves.push({ id: it.id, kind, it, m });
        if (sel) {
          const fi = fadeInOf(it), fo = fadeOutOf(it);
          knobs = `<i class="fk fl" data-side="l" style="left:${clamp(fi * k, hw + 3, Math.max(hw + 3, width / 2))}px"></i><i class="fk fr" data-side="r" style="right:${clamp(fo * k, hw + 3, Math.max(hw + 3, width / 2))}px"></i>`;
        }
      }
      h += `<div class="item k-${kind}${sel ? ' sel' : ''}" data-k="${kind}" data-id="${it.id}" style="left:${left}px;top:${RULER + STRIDE * ri}px;width:${width}px;background-color:${colorFor(kind, laneOf(kind, it))}">`
        + (thumbs ? `<span class="thumbs">${thumbs}</span>` : '') + wave
        + `<span class="lbl${thumbs ? ' on-thumb' : ''}" style="${sel ? 'padding-left:' + (hw + 2) + 'px' : ''}">${esc(label)}</span>`
        + knobs + (sel ? `<div class="handle hl" data-side="l" style="width:${hw}px">‹</div><div class="handle hr" data-side="r" style="width:${hw}px">›</div>` : '')
        + `</div>`;
    }
    if (ui.guide != null) h += `<div class="guide" style="left:${half + ui.guide * k}px"></div>`;
    if (ui.edge != null) h += `<div class="edge" style="left:${half + ui.edge * k}px"><b>${fmtTime(ui.edge)}</b></div>`;
    inner.style.width = W + 'px'; inner.style.height = Math.max(H, 10) + 'px';
    inner.innerHTML = h;
    for (const w of waves) drawWave(inner.querySelector(`canvas[data-wid="${w.id}"]`), w);
    const ruler = inner.querySelector('.ruler');
    if (ruler) { ruler.style.setProperty('--tickw', step * 1000 * k + 'px'); ruler.style.backgroundPosition = `${half}px 0`; }
    labels.style.height = H + 'px';
    labels.innerHTML = '<div style="height:' + RULER + 'px"></div>' + rows.map(r =>
      `<div class="lab${S.trackSel && S.trackSel.kind === r.kind && S.trackSel.lane === r.lane ? ' on' : ''}" data-k="${r.kind}" data-l="${r.lane}" style="height:${STRIDE}px;color:${colorFor(r.kind, r.lane)}">${trackName(r.kind, r.lane)}</div>`).join('');
    labelsBox.scrollTop = scroll.scrollTop;
    sync(true);
  }

  // Scrollposition <-> Abspielposition
  function sync(force) {
    const target = Math.round(S.pos * ppm());
    if (force || Math.abs(scroll.scrollLeft - target) > 0.5) { lastSet = target; scroll.scrollLeft = target; lastSet = scroll.scrollLeft; }
  }
  scroll.addEventListener('scroll', () => {
    labelsBox.scrollTop = scroll.scrollTop;
    if (Math.abs(scroll.scrollLeft - lastSet) <= 1.5) return;
    lastSet = scroll.scrollLeft;
    S.pos = clamp(scroll.scrollLeft / ppm(), 0, total());
    // Selbst spulen waehrend der Wiedergabe: anhalten (sonst schiebt der Abspieltakt die Position sofort wieder weg, vor allem auf iPhone/iPad)
    if (S.playing) { S.playing = false; emit('pause'); }
    emit('seek');
  }, { passive: true });

  // ---- Zoom ----
  function setZoom(z) { S.zoom = clamp(z, 2, 400); rebuild(); }
  scroll.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); setZoom(S.zoom * (e.deltaY < 0 ? 1.15 : 0.87)); } }, { passive: false });
  let pinch = null;
  scroll.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), z: S.zoom }; }, { passive: true });
  scroll.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && pinch) {
      e.preventDefault();
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      const nz = clamp(pinch.z * d / pinch.d, 2, 400);
      if (Math.abs(nz - S.zoom) / S.zoom > 0.03) setZoom(nz);
    } else if (g && g.mode === 'drag') e.preventDefault();      // beim Verschieben nicht scrollen
  }, { passive: false });
  scroll.addEventListener('touchend', () => { pinch = null; }, { passive: true });

  // ---- Andocken ----
  function snapPoints(kind, id) {
    const pts = [0, S.pos];
    for (const k of Object.keys(KINDS)) for (const it of listOf(S.project, k)) {
      if (k === kind && it.id === id) continue;
      pts.push(it.startMs, endOf(it));
    }
    return pts;
  }
  function setGuide(v) { if (v != null && ui.guide == null) vibrate(8); ui.guide = v; }

  // ---- Zeigerereignisse ----
  scroll.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (!e.isPrimary || (pinch)) return;
    const handle = e.target.closest('.handle'), itEl = e.target.closest('.item'), knob = e.target.closest('.fk');
    g = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, id: e.pointerId, mode: 'bg', moved: false, scrollTop0: scroll.scrollTop };
    if (knob && itEl) {
      const kind = itEl.dataset.k, it = find(S.project, kind, +itEl.dataset.id);
      g.mode = 'fade'; g.kind = kind; g.itemId = it.id; g.side = knob.dataset.side;
      g.o = { s: it.startMs, dur: it.durMs, f: g.side === 'l' ? fadeInOf(it) : fadeOutOf(it), other: g.side === 'l' ? fadeOutOf(it) : fadeInOf(it), sym: it.fadeMs != null };
      snap(); scroll.setPointerCapture(e.pointerId); vibrate(10);
    } else if (handle && itEl) {
      const kind = itEl.dataset.k, it = find(S.project, kind, +itEl.dataset.id);
      g.mode = 'trim'; g.kind = kind; g.itemId = it.id; g.side = handle.dataset.side;
      g.o = { s: it.startMs, e: endOf(it), i: it.inMs, src: it.srcMs };
      snap(); scroll.setPointerCapture(e.pointerId); vibrate(10);
    } else if (itEl) {
      g.mode = 'pending'; g.kind = itEl.dataset.k; g.itemId = +itEl.dataset.id;
      g.timer = setTimeout(() => startDrag(), 380);
    }
  });
  function startDrag() {
    if (!g || g.mode !== 'pending') return;
    const it = find(S.project, g.kind, g.itemId);
    if (!it) { g = null; return; }
    g.mode = 'drag';
    S.sel = { kind: g.kind, id: g.itemId }; S.trackSel = null;
    snap();
    g.o = { s: it.startMs, lane: laneOf(g.kind, it), dur: endOf(it) - it.startMs };
    g.x0 = g.x; g.y0 = g.y;
    try { scroll.setPointerCapture(g.id); } catch (e) {}
    vibrate(15);
    emit('sel');
  }
  scroll.addEventListener('pointermove', e => {
    if (!g || e.pointerId !== g.id) return;
    g.x = e.clientX; g.y = e.clientY;
    if (Math.hypot(g.x - g.x0, g.y - g.y0) > 8) g.moved = true;
    if (g.mode === 'pending' && g.moved) { clearTimeout(g.timer); g.mode = 'scrolling'; return; }
    if (g.mode === 'drag') { e.preventDefault(); doDrag(); }
    else if (g.mode === 'trim') { e.preventDefault(); doTrim(); }
    else if (g.mode === 'fade') { e.preventDefault(); doFade(); }
  });
  function doDrag() {
    const p = S.project, it = find(p, g.kind, g.itemId), k = ppm();
    if (!it) return;
    const dx = g.x - g.x0, dy = g.y - g.y0 + (scroll.scrollTop - g.scrollTop0);
    let start = g.o.s + dx / k;
    const dur = g.o.dur, pts = snapPoints(g.kind, g.itemId), thr = 12 / k;
    let best = null;
    for (const pt of pts) {
      const d1 = Math.abs(start - pt), d2 = Math.abs(start + dur - pt);
      if (d1 < thr && (!best || d1 < best.d)) best = { d: d1, start: pt, guide: pt };
      if (d2 < thr && (!best || d2 < best.d)) best = { d: d2, start: pt - dur, guide: pt };
    }
    if (best) start = best.start;
    setGuide(best ? best.guide : null);
    start = Math.max(0, Math.round(start));
    if (it.endMs != null) { it.startMs = start; it.endMs = start + dur; } else it.startMs = start;
    const key = KINDS[g.kind].lane;
    if (key) {
      const delta = Math.round(dy / STRIDE);
      const nl = g.kind === 'audio' ? g.o.lane + delta : g.o.lane - delta;
      it[key] = clamp(nl, 0, maxLane(p, g.kind, it.id) + 1);
    }
    emit('drag');
  }
  function doFade() {
    const it = find(S.project, g.kind, g.itemId), k = ppm();
    if (!it) return;
    const dx = (g.x - g.x0) / k, o = g.o;
    const maxF = o.sym ? o.dur / 2 : Math.max(0, o.dur - o.other);
    const v = Math.round(clamp(o.f + (g.side === 'l' ? dx : -dx), 0, maxF) / 50) * 50;
    setFadeOn(it, g.side, v);
    ui.edge = null;
    emit('drag');
  }
  function doTrim() {
    const p = S.project, it = find(p, g.kind, g.itemId), k = ppm();
    if (!it) return;
    const dx = (g.x - g.x0) / k, thr = 10 / k, o = g.o, pts = snapPoints(g.kind, g.itemId);
    let edge = (g.side === 'l' ? o.s : o.e) + dx, hit = null;
    for (const pt of pts) if (Math.abs(edge - pt) < thr && (!hit || Math.abs(edge - pt) < Math.abs(edge - hit))) hit = pt;
    if (hit != null) edge = hit;
    setGuide(hit);
    if (g.side === 'l') {
      const minS = o.i != null ? o.s - o.i : 0;
      edge = clamp(edge, Math.max(0, minS), o.e - 200);
      it.startMs = Math.round(edge);
      if (o.i != null) it.inMs = Math.round(o.i + (edge - o.s));
      if (it.endMs == null) it.durMs = o.e - it.startMs;
    } else {
      let maxE = Infinity;
      if (o.i != null && o.src) maxE = o.s + (o.src - o.i);
      edge = clamp(edge, o.s + 200, maxE);
      if (it.endMs != null) it.endMs = Math.round(edge); else it.durMs = Math.round(edge - o.s);
    }
    ui.edge = edge;
    emit('drag');
  }
  function finish(e) {
    if (!g || (e && e.pointerId !== g.id)) return;
    clearTimeout(g.timer);
    const gg = g; g = null;
    if (gg.mode === 'fade') { emit(); }
    else if (gg.mode === 'drag' || gg.mode === 'trim') {
      if (gg.mode === 'drag') { overwrite(S.project, gg.kind, gg.itemId); compactLanes(S.project); }
      else { overwrite(S.project, gg.kind, gg.itemId); }
      ui.guide = null; ui.edge = null;
      emit();
    } else if (gg.mode === 'pending' && !gg.moved) select({ kind: gg.kind, id: gg.itemId });
    else if (gg.mode === 'bg' && !gg.moved) { if (S.sel || S.trackSel) select(null); }
  }
  scroll.addEventListener('pointerup', finish);
  scroll.addEventListener('pointercancel', e => { if (g && (g.mode === 'pending' || g.mode === 'bg')) { clearTimeout(g.timer); g = null; } else finish(e); });
  scroll.addEventListener('contextmenu', e => e.preventDefault());

  // ---- Spurnamen ----
  let lt = null, lpress = false;
  labels.addEventListener('pointerdown', e => {
    const lab = e.target.closest('.lab'); if (!lab) return;
    lpress = false;
    lt = setTimeout(async () => {
      lpress = true;
      const kind = lab.dataset.k, lane = +lab.dataset.l;
      if (await confirmBox(`Ganze Spur „${trackName(kind, lane)}“ mit ${trackItems(kind, lane).length} Element(en) löschen?`, 'Löschen')) deleteTrack(kind, lane);
    }, 550);
  });
  const cancelLabel = () => clearTimeout(lt);
  labels.addEventListener('pointermove', cancelLabel);
  labels.addEventListener('pointerup', e => {
    cancelLabel();
    const lab = e.target.closest('.lab');
    if (lab && !lpress) selectTrack(lab.dataset.k, +lab.dataset.l);
  });
  labels.addEventListener('pointercancel', cancelLabel);
  labels.addEventListener('contextmenu', e => e.preventDefault());

  new ResizeObserver(() => rebuild()).observe(scroll);
  return { rebuild, sync: () => sync(false), setZoom };
}
