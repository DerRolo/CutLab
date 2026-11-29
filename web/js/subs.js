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

// Ton der ganzen Zeitleiste als 16-kHz-Mono-Daten
async function timelineAudio(p, onStatus) {
  let total = 0;
  [...p.clips, ...p.videos].forEach(i => { total = Math.max(total, i.startMs + i.durMs); });
  const out = new Float32Array(Math.ceil(total * 16) + 16);
  const srcs = [...p.clips, ...p.videos.filter(v => !v.muted)];
  let n = 0;
  for (const it of srcs) {
    onStatus('Ton wird gelesen …', n++ / srcs.length);
    const m = S.engine.media.get(it.mid);
    if (!m) continue;
    let ab;
    try { ab = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await m.blob.arrayBuffer()); } catch (e) { continue; }
    const chs = []; for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
    const from = Math.floor(it.inMs * 16), len = Math.min(Math.floor(it.durMs * 16), ab.length - from), off = Math.floor(it.startMs * 16), g = dbToLin(it.gainDb || 0) || 1;
    for (let i = 0; i < len; i++) {
      let v = 0; for (const c of chs) v += c[from + i];
      out[off + i] += (v / chs.length) * g;
    }
  }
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
