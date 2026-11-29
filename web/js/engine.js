// Vorschau-Engine: spielt Videos/Ton synchron zur Zeitleiste und zeichnet alles auf eine Canvas.
import { dbToLin, kindOfFile, fadeFactor } from './model.js';
import { Painter } from './painter.js';

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
    this.media = new Map();     // mid -> {mid, blob, url, kind, dur, w, h, name, img, thumbs}
    this.els = new Map();       // item.id -> {el, node, gain}
    this.ac = null;
    this.painter = new Painter(mid => this.media.get(mid)?.img || null);
    this.onThumbs = () => {};
    this.thumbQueue = Promise.resolve();
    this.peakQueue = Promise.resolve();
    this.master = 1;          // Gesamtlautstaerke der Wiedergabe (nur zum Hoeren, nicht im Export)
    this.spkOn = true;
  }

  // ---- Medien ----
  async addMedia(mid, blob, name) {
    const kind = kindOfFile(blob);
    const m = { mid, blob, name: name || '', kind, dur: 0, w: 0, h: 0, url: URL.createObjectURL(blob), thumbs: [] };
    if (kind === 'image') {
      const img = new Image();
      img.src = m.url;
      await img.decode();
      m.img = img; m.w = img.naturalWidth; m.h = img.naturalHeight;
    } else {
      const el = document.createElement(kind === 'video' ? 'video' : 'audio');
      el.preload = 'metadata'; el.src = m.url;
      await new Promise((res, rej) => { el.onloadedmetadata = res; el.onerror = () => rej(new Error('Datei nicht lesbar')); });
      if (!isFinite(el.duration)) {   // manche Dateien melden zuerst Infinity
        el.currentTime = 1e9;
        await new Promise(r => { el.ontimeupdate = r; setTimeout(r, 2000); });
      }
      m.dur = Math.round(el.duration * 1000);
      if (kind === 'video') { m.w = el.videoWidth; m.h = el.videoHeight; }
    }
    this.media.set(mid, m);
    if (kind !== 'image') this.ensurePeaks(mid);
    return m;
  }
  removeMedia(mid) { const m = this.media.get(mid); if (m) { URL.revokeObjectURL(m.url); this.media.delete(mid); } }

  // Tonkurve (Peaks) fuer die Zeitleiste: pro 50 ms der groesste Ausschlag, im Hintergrund berechnet
  ensurePeaks(mid) {
    const m = this.media.get(mid);
    if (!m || m.peaksState) return;
    m.peaksState = 'queued';
    this.peakQueue = this.peakQueue.then(() => this.makePeaks(m)).catch(() => {});
  }
  async makePeaks(m) {
    m.peaksState = 'running';
    try {
      if (m.blob.size > 600e6) throw new Error('zu gross');
      const ab = await new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 8000).decodeAudioData(await m.blob.arrayBuffer());
      const chs = []; for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
      const B = 400, n = Math.ceil(ab.length / B), pk = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let mx = 0; const e = Math.min(ab.length, (i + 1) * B);
        for (const ch of chs) for (let j = i * B; j < e; j++) { const v = Math.abs(ch[j]); if (v > mx) mx = v; }
        pk[i] = mx;
      }
      m.peaks = pk; m.peakMs = 50;
    } catch (e) { m.peaks = null; }
    m.peaksState = 'done';
    this.onThumbs();
  }

  // Vorschaubilder fuer die Zeitleiste (im Hintergrund, nacheinander)
  ensureThumbs(mid) {
    const m = this.media.get(mid);
    if (!m || m.kind !== 'video' || m.thumbsState) return;
    m.thumbsState = 'queued';
    this.thumbQueue = this.thumbQueue.then(() => this.makeThumbs(m)).catch(() => {});
  }
  async makeThumbs(m) {
    m.thumbsState = 'running';
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = m.url;
    await new Promise(r => { v.onloadeddata = r; v.onerror = r; });
    const n = Math.max(1, Math.min(40, Math.ceil(m.dur / 1000)));
    const cv = document.createElement('canvas');
    const th = 60, tw = Math.max(20, Math.round(th * (m.w / m.h || 0.5625)));
    cv.width = tw; cv.height = th;
    const g = cv.getContext('2d');
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * (m.dur / 1000);
      v.currentTime = t;
      await new Promise(r => { v.onseeked = r; setTimeout(r, 1500); });
      try { g.drawImage(v, 0, 0, tw, th); m.thumbs.push({ ms: t * 1000, url: cv.toDataURL('image/jpeg', 0.6) }); } catch (e) {}
      if (i % 4 === 3) this.onThumbs();
    }
    m.thumbsState = 'done';
    this.onThumbs();
  }

  // ---- Audio-Graph ----
  unlock() {
    if (!this.ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ac = new AC();
      this.bus = this.ac.createGain();
      this.speaker = this.ac.createGain();
      this.rec = this.ac.createMediaStreamDestination();
      this.bus.connect(this.speaker); this.speaker.connect(this.ac.destination);
      this.bus.connect(this.rec);
      this.els.forEach(e => this.hook(e));
      this.applySpeaker();
    }
    if (this.ac.state !== 'running') this.ac.resume();
  }
  hook(e) {
    if (e.node || !this.ac) return;
    try {
      e.node = this.ac.createMediaElementSource(e.el);
      e.gain = this.ac.createGain();
      e.node.connect(e.gain); e.gain.connect(this.bus);
    } catch (err) {}
  }
  setSpeaker(on) { this.spkOn = on; this.applySpeaker(); }
  setMaster(v) { this.master = v; this.applySpeaker(); }
  applySpeaker() { if (this.speaker) this.speaker.gain.value = this.spkOn ? this.master * this.master : 0; }

  entry(item, kind) {
    let e = this.els.get(item.id);
    const m = this.media.get(item.mid);
    if (!m) return null;
    if (e && e.mid !== item.mid) { e.el.pause(); this.els.delete(item.id); e = null; }
    if (!e) {
      const el = document.createElement(kind === 'audio' ? 'audio' : 'video');
      el.playsInline = true; el.setAttribute('playsinline', ''); el.setAttribute('webkit-playsinline', ''); el.preload = 'auto'; el.src = m.url;
      e = { el, node: null, gain: null, mid: item.mid };
      this.els.set(item.id, e);
      this.hook(e);
    }
    return e;
  }

  // Elemente aufraeumen, die es nicht mehr gibt
  prune(p) {
    const ids = new Set();
    ['clips', 'videos', 'audios'].forEach(l => p[l].forEach(i => ids.add(i.id)));
    for (const [id, e] of this.els) if (!ids.has(id)) { e.el.pause(); e.el.removeAttribute('src'); this.els.delete(id); }
  }

  // ---- Takt ----
  tick(pos, playing, p) {
    const items = [['clip', p.clips], ['video', p.videos], ['audio', p.audios]];
    for (const [kind, arr] of items) for (const it of arr) {
      const e = this.entry(it, kind === 'audio' ? 'audio' : 'video');
      if (!e) continue;
      const on = pos >= it.startMs && pos < it.startMs + it.durMs;
      const g = (kind === 'video' && it.muted ? 0 : dbToLin(it.gainDb || 0)) * fadeFactor(it, pos);
      if (e.gain) e.gain.gain.value = g;
      if (!on) { if (!e.el.paused) e.el.pause(); continue; }
      const target = (it.inMs + (pos - it.startMs)) / 1000;
      if (playing) {
        if (Math.abs(e.el.currentTime - target) > 0.35) e.el.currentTime = target;
        if (e.el.paused) e.el.play().catch(() => {});
      } else {
        if (!e.el.paused) e.el.pause();
        if (Math.abs(e.el.currentTime - target) > 0.03 && !e.el.seeking) e.el.currentTime = target;
      }
    }
  }
  pauseAll() { this.els.forEach(e => { if (!e.el.paused) e.el.pause(); }); }

  videoAlpha(v, t) { return fadeFactor(v, t); }

  // ---- Zeichnen ----
  size(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } }

  render(pos, p, sel, ui) {
    const c = this.c, w = this.canvas.width, h = this.canvas.height;
    this.painter.bounds.clear();
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    // Hauptspur
    const clip = p.clips.find(x => pos >= x.startMs && pos < x.startMs + x.durMs);
    if (clip) {
      const e = this.els.get(clip.id);
      if (e && e.el.readyState >= 2) {
        const vw = e.el.videoWidth || 1, vh = e.el.videoHeight || 1;
        const s = Math.min(w / vw, h / vh);
        c.drawImage(e.el, (w - vw * s) / 2, (h - vh * s) / 2, vw * s, vh * s);
        const f = fadeFactor(clip, pos);
        if (f < 1) { c.fillStyle = `rgba(0,0,0,${1 - f})`; c.fillRect(0, 0, w, h); }     // Ein-/Ausblenden ueber Schwarz
      }
    }
    // Overlay-Videos
    for (const v of [...p.videos].sort((a, b) => a.track - b.track)) {
      if (!(pos >= v.startMs && pos < v.startMs + v.durMs)) continue;
      const dw = v.scale * w, dh = dw / (v.aspect || 0.5625);
      const x = v.x * w - dw / 2, y = v.y * h - dh / 2;
      this.painter.bounds.set(v.id, { l: x, t: y, r: x + dw, b: y + dh });
      const e = this.els.get(v.id);
      if (e && e.el.readyState >= 2) {
        c.globalAlpha = this.videoAlpha(v, pos);
        c.drawImage(e.el, x, y, dw, dh);
        c.globalAlpha = 1;
      }
    }
    this.painter.draw(c, w, h, pos, p);
    if (ui) this.drawSelection(c, w, h, sel);
  }

  // Auswahlrahmen mit Stift, Papierkorb und Schliessen-Knopf
  handles(sel, w, h) {
    const r = sel && this.painter.bounds.get(sel.id);
    if (!r) return null;
    const rad = 14 * w / 360, cl = (v, a, b) => Math.min(b, Math.max(a, v));
    const pt = (x, y) => ({ x: cl(x, rad, w - rad), y: cl(y, rad, h - rad) });
    return { r, rad, pen: pt(r.r, r.t), del: pt(r.l, r.t), close: pt(r.r, r.b) };
  }
  drawSelection(c, w, h, sel) {
    const H = this.handles(sel, w, h);
    if (!H) return;
    c.strokeStyle = '#fff'; c.lineWidth = 2 * w / 360;
    c.strokeRect(H.r.l, H.r.t, H.r.r - H.r.l, H.r.b - H.r.t);
    if (this.hideHandles) return;
    const dot = (p, col, glyph) => {
      c.fillStyle = col; c.beginPath(); c.arc(p.x, p.y, H.rad, 0, 7); c.fill();
      c.fillStyle = col === '#fff' ? '#000' : '#fff'; c.font = `bold ${H.rad * 1.2}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(glyph, p.x, p.y + 1);
    };
    if (sel.kind === 'text' || sel.kind === 'sub') dot(H.pen, '#fff', '✎');
    dot(H.del, '#ff5252', '🗑');
    dot(H.close, '#616161', '✕');
  }
}
