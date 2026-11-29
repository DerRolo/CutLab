// Automatische Untertitel direkt im Browser (Whisper ueber transformers.js, laeuft lokal im Geraet)
import { S } from './state.js';
import { dbToLin, uid } from './model.js';

const TF_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.2';
export const MODELS = {
  small: { id: 'onnx-community/whisper-small_timestamped', label: 'Genau (Whisper small)', note: 'empfohlen · einmalig ca. 250 MB laden · braucht länger' },
  base: { id: 'onnx-community/whisper-base_timestamped', label: 'Schnell (Whisper base)', note: 'einmalig ca. 80 MB laden · deutlich schneller, etwas ungenauer' }
};
export const LANGS = [
  ['auto', 'Automatisch erkennen'], ['german', 'Deutsch'], ['english', 'Englisch'], ['french', 'Französisch'], ['spanish', 'Spanisch'],
  ['italian', 'Italienisch'], ['turkish', 'Türkisch'], ['russian', 'Russisch'], ['portuguese', 'Portugiesisch'], ['dutch', 'Niederländisch'],
  ['polish', 'Polnisch'], ['ukrainian', 'Ukrainisch'], ['arabic', 'Arabisch'], ['japanese', 'Japanisch'], ['chinese', 'Chinesisch']
];

export const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function defaultLang() {
  try { const s = localStorage.getItem('cutlab-sublang'); if (s) return s; } catch (e) {}
  const map = { de: 'german', en: 'english', fr: 'french', es: 'spanish', it: 'italian', tr: 'turkish', ru: 'russian', pt: 'portuguese', nl: 'dutch', pl: 'polish', uk: 'ukrainian', ar: 'arabic', ja: 'japanese', zh: 'chinese' };
  return map[(navigator.language || 'de').slice(0, 2).toLowerCase()] || 'auto';
}
let asr = null, asrId = null;

async function getAsr(model, onStatus) {
  const id = MODELS[model].id;
  if (asr && asrId === id) return asr;
  onStatus('Sprachmodell wird geladen …', 0);
  const tf = await import(/* @vite-ignore */ TF_URL);
  tf.env.allowLocalModels = false;
  const files = {};
  asr = await tf.pipeline('automatic-speech-recognition', id, {
    progress_callback: e => {
      if (e.status === 'progress' && e.total) {
        files[e.file] = [e.loaded, e.total];
        const l = Object.values(files).reduce((a, f) => a + f[0], 0), t = Object.values(files).reduce((a, f) => a + f[1], 0);
        onStatus('Sprachmodell wird geladen …', t ? l / t : 0);
      }
    }
  });
  asrId = id;
  return asr;
}

// Dekodiert eine Datei zu Mono-Float-Daten mit 16 kHz. Safari mag nicht jede Abtastrate -> zur Not mit 44,1 kHz dekodieren und selbst umrechnen.
async function decode16k(blob) {
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const buf = await blob.arrayBuffer();
  let ab = null, rate = 16000;
  try { ab = await new AC(1, 1, 16000).decodeAudioData(buf.slice(0)); }
  catch (e) { rate = 44100; ab = await new AC(1, 1, 44100).decodeAudioData(buf.slice(0)); }
  const n = ab.length, chs = []; for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) { let v = 0; for (const c of chs) v += c[i]; mono[i] = v / chs.length; }
  if (rate === 16000) return mono;
  const outLen = Math.floor(n * 16000 / rate), out = new Float32Array(outLen), r = rate / 16000;
  for (let i = 0; i < outLen; i++) {                    // Mittelwert ueber das Quellfenster (einfaches Tiefpassfiltern)
    const a = Math.floor(i * r), b = Math.min(n, Math.max(a + 1, Math.floor((i + 1) * r)));
    let s = 0; for (let j = a; j < b; j++) s += mono[j];
    out[i] = s / (b - a);
  }
  return out;
}

// Ton der ganzen Zeitleiste als 16-kHz-Mono-Daten
async function timelineAudio(p, onStatus) {
  let total = 0;
  [...p.clips, ...p.videos].forEach(i => { total = Math.max(total, i.startMs + i.durMs); });
  const out = new Float32Array(Math.ceil(total * 16) + 16);
  const srcs = [...p.clips, ...p.videos.filter(v => !v.muted)];
  let n = 0, failed = 0;
  for (const it of srcs) {
    onStatus('Ton wird gelesen …', n++ / srcs.length);
    const m = S.engine.media.get(it.mid);
    if (!m) continue;
    let d;
    try { d = await decode16k(m.blob); } catch (e) { failed++; continue; }
    const from = Math.floor(it.inMs * 16), len = Math.min(Math.floor(it.durMs * 16), d.length - from), off = Math.floor(it.startMs * 16), g = dbToLin(it.gainDb || 0) || 1;
    for (let i = 0; i < len; i++) out[off + i] += d[from + i] * g;
  }
  let mx = 0; for (let i = 0; i < out.length; i += 7) { const v = Math.abs(out[i]); if (v > mx) mx = v; }
  if (srcs.length && failed === srcs.length) throw new Error('Der Ton dieses Videos kann in diesem Browser nicht gelesen werden. Versuche es in Chrome am Computer oder mit einem anderen Videoformat (MP4/H.264).');
  if (mx < 0.002) throw new Error('Im Video wurde kein Ton gefunden.');
  return out;
}

function segment(words) {
  const subs = [];
  let cur = [];
  const flush = () => {
    if (!cur.length) return;
    const last = cur[cur.length - 1];
    const text = cur.map(w => w.t).join(' ');
    subs.push({ id: uid(), startMs: cur[0].s, endMs: last.e, text, words: cur });
    cur = [];
  };
  words.forEach((w, i) => {
    if (cur.length) {
      const prev = cur[cur.length - 1];
      const chars = cur.reduce((t, x) => t + x.t.length + 1, 0);
      if (cur.length >= 5 || chars + w.t.length > 30 || w.s - prev.e > 700 || /[.!?…]$/.test(prev.t)) flush();
    }
    cur.push(w);
  });
  flush();
  return subs;
}

// Liefert die Untertitel (ersetzt sie nicht selbst)
export async function generate({ model, lang, onStatus, isCancelled }) {
  const p = S.project;
  if (!p.clips.length && !p.videos.length) throw new Error('Füge zuerst ein Video hinzu.');
  const pipe = await getAsr(model, onStatus);
  if (isCancelled()) return null;
  const audio = await timelineAudio(p, onStatus);
  if (isCancelled()) return null;
  onStatus('Untertitel wird erzeugt …', -1);
  const opt = { task: 'transcribe', return_timestamps: 'word', chunk_length_s: 30, stride_length_s: 5 };
  if (lang !== 'auto') opt.language = lang;
  const res = await pipe(audio, opt);
  if (isCancelled()) return null;
  const raw = (res.chunks || []).map(c => ({ t: String(c.text).trim(), s: Math.round((c.timestamp[0] ?? 0) * 1000), e: c.timestamp[1] == null ? null : Math.round(c.timestamp[1] * 1000) })).filter(w => w.t);
  raw.forEach((w, i) => {
    const next = raw[i + 1];
    let e = w.e == null ? w.s + 400 : w.e;
    e = Math.min(e, w.s + 700);                   // keine langen Standzeiten ueber Stille
    if (next) e = Math.min(e, Math.max(w.s + 80, next.s));
    w.e = Math.max(e, w.s + 80);
  });
  return segment(raw);
}
