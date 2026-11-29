// Datenmodell (entspricht Model.kt der Android-App). Alle Zeiten in Millisekunden.
export const ASPECTS = { '9:16': { w: 720, h: 1280 }, '16:9': { w: 1280, h: 720 }, '1:1': { w: 720, h: 720 } };

let _n = 0;
export const uid = () => Date.now() * 1000 + (_n++ % 1000);
export const dbToLin = db => (db <= -60 ? 0 : Math.pow(10, db / 20));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const dbLabel = db => (db <= -60 ? 'Aus' : (db > 0 ? '+' : '') + db.toFixed(1) + ' dB');
// Ein-/Ausblenden (Fade): Overlay-Videos haben fadeMs (beide Seiten), Clips und Ton fadeInMs/fadeOutMs
export const fadeInOf = it => (it.fadeMs != null ? it.fadeMs : it.fadeInMs || 0);
export const fadeOutOf = it => (it.fadeMs != null ? it.fadeMs : it.fadeOutMs || 0);
export function fadeFactor(it, t) {
  const fi = fadeInOf(it), fo = fadeOutOf(it);
  let f = 1;
  if (fi > 0) f = Math.min(f, (t - it.startMs) / fi);
  if (fo > 0) f = Math.min(f, (it.startMs + it.durMs - t) / fo);
  return Math.max(0, Math.min(1, f));
}
// Bild-Ein-/Ausblenden getrennt vom Ton: vIn/vOut; fehlen sie (alte Projekte), folgt das Bild dem Ton
export const picInOf = it => (it.vIn != null ? it.vIn : fadeInOf(it));
export const picOutOf = it => (it.vOut != null ? it.vOut : fadeOutOf(it));
export function picFactor(it, t) {
  const fi = picInOf(it), fo = picOutOf(it);
  let f = 1;
  if (fi > 0) f = Math.min(f, (t - it.startMs) / fi);
  if (fo > 0) f = Math.min(f, (it.startMs + it.durMs - t) / fo);
  return Math.max(0, Math.min(1, f));
}
export function setFadeOn(it, side, ms) {
  // Ziehpunkt: Ton und Bild gemeinsam (Bild folgt wieder dem Ton)
  if (it.fadeMs != null) { it.fadeMs = ms; delete it.vIn; delete it.vOut; } else if (side === 'l') { it.fadeInMs = ms; delete it.vIn; } else { it.fadeOutMs = ms; delete it.vOut; }
}
export function fmtTime(ms) {
  ms = Math.max(0, Math.round(ms));
  return `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`;
}

export const DEFAULT_SUBSTYLE = () => ({
  kind: 'classic', size: 0.05, y: 0.78, x: 0.5, color: '#ffffff', highlight: '#ffd400', outline: '#000000', hidePunct: false
});

export function newProject(name = 'Neues Projekt') {
  return {
    id: String(uid()), name, aspect: '9:16',
    clips: [], videos: [], texts: [], images: [], audios: [], subs: [],
    subStyle: DEFAULT_SUBSTYLE()
  };
}

// Art -> Liste im Projekt, Spurfeld
export const KINDS = {
  clip: { list: 'clips', lane: null, media: true },
  video: { list: 'videos', lane: 'track', media: true },
  text: { list: 'texts', lane: 'lane', media: false },
  image: { list: 'images', lane: 'lane', media: false },
  audio: { list: 'audios', lane: 'lane', media: true },
  sub: { list: 'subs', lane: null, media: false }
};
export const listOf = (p, kind) => p[KINDS[kind].list];
export const find = (p, kind, id) => listOf(p, kind).find(i => i.id === id);
export const laneOf = (kind, it) => (KINDS[kind].lane ? it[KINDS[kind].lane] : 0);
export const setLane = (kind, it, l) => { if (KINDS[kind].lane) it[KINDS[kind].lane] = l; };
// Sub hat startMs/endMs, alle anderen startMs/durMs
export const startOf = it => it.startMs;
export const endOf = it => (it.endMs != null ? it.endMs : it.startMs + it.durMs);

export function totalMs(p) {
  let t = 0;
  for (const k of Object.keys(KINDS)) for (const it of listOf(p, k)) t = Math.max(t, endOf(it));
  return t;
}
export const isEmpty = p => totalMs(p) === 0 && !p.clips.length;

export function evenWords(text, s, e) {
  const parts = text.split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  const step = (e - s) / parts.length;
  return parts.map((t, i) => ({ t, s: Math.round(s + step * i), e: Math.round(s + step * (i + 1)) }));
}

export function allMediaIds(p) {
  const s = new Set();
  [...p.clips, ...p.videos, ...p.images, ...p.audios].forEach(i => i.mid && s.add(i.mid));
  return [...s];
}

export function trackName(kind, lane) {
  return { clip: 'Video 1', video: `Video ${lane + 2}`, sub: 'Untertitel', text: `Text ${lane + 1}`, image: `Bild ${lane + 1}`, audio: `Ton ${lane + 1}` }[kind];
}

// Art einer Datei am Typ bzw. an der Endung erkennen (unabhaengig davon, ueber welchen Menuepunkt sie kam)
const EXT = {
  video: 'mp4 mov m4v webm mkv avi 3gp mpg mpeg ogv',
  audio: 'mp3 wav m4a aac ogg oga flac opus wma weba',
  image: 'png jpg jpeg gif webp bmp heic heif avif'
};
export function kindOfFile(f) {
  const t = f.type || '';
  const ext = (f.name.split('.').pop() || '').toLowerCase();
  if (t.startsWith('image/')) return 'image';
  if (t.startsWith('audio/')) return 'audio';
  if (t.startsWith('video/')) return /^(m4a|mp3|aac|wav|flac|opus|oga|weba)$/.test(ext) ? 'audio' : 'video';
  for (const k of Object.keys(EXT)) if (EXT[k].split(' ').includes(ext)) return k;
  return 'video';
}


// ---- Geometrie von Video-Elementen (Hauptclip und Overlay): Mitte, Groesse, Drehung, Zuschnitt ----
// x/y = Mitte des GANZEN Bildes (Anteil der Bildflaeche), sc (Clip: 1 = einpassen) bzw. scale (Overlay: Breite als Anteil), rot in Grad,
// Zuschnitt cl/ct/cr/cb als Anteil der Quelle. So bleibt das Bild beim Zuschneiden an seiner Stelle.
export function xform(kind, it, w, h, vw, vh) {
  vw = vw || 1; vh = vh || 1;
  let FW, FH;
  if (kind === 'clip') { const s = Math.min(w / vw, h / vh) * (it.sc ?? 1); FW = vw * s; FH = vh * s; }
  else { FW = (it.scale ?? 0.5) * w; FH = FW * vh / vw; }
  const cl = it.cl || 0, ct = it.ct || 0, cr = it.cr || 0, cb = it.cb || 0;
  return {
    cx: (it.x ?? 0.5) * w, cy: (it.y ?? 0.5) * h, rot: (it.rot || 0) * Math.PI / 180, FW, FH, vw, vh, cl, ct, cr, cb,
    l0: -FW / 2 + cl * FW, t0: -FH / 2 + ct * FH, l1: FW / 2 - cr * FW, t1: FH / 2 - cb * FH
  };
}
export function xpt(g, lx, ly) { const c = Math.cos(g.rot), s = Math.sin(g.rot); return { x: g.cx + lx * c - ly * s, y: g.cy + lx * s + ly * c }; }
export function xinv(g, px, py) { const dx = px - g.cx, dy = py - g.cy, c = Math.cos(-g.rot), s = Math.sin(-g.rot); return { x: dx * c - dy * s, y: dx * s + dy * c }; }
export function xbounds(g) {
  const ps = [xpt(g, g.l0, g.t0), xpt(g, g.l1, g.t0), xpt(g, g.l1, g.t1), xpt(g, g.l0, g.t1)];
  return { l: Math.min(...ps.map(p => p.x)), r: Math.max(...ps.map(p => p.x)), t: Math.min(...ps.map(p => p.y)), b: Math.max(...ps.map(p => p.y)), g };
}
export const isXform = kind => kind === 'clip' || kind === 'video';
