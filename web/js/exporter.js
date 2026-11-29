// Export: die Vorschau wird in Echtzeit aufgenommen (Bild + Ton) und als Datei gespeichert.
import { S, total } from './state.js';

function pickMime() {
  const c = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return c.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

export async function exportVideo({ onProgress, isCancelled }) {
  if (!window.MediaRecorder) throw new Error('Dieser Browser kann keine Videos aufnehmen.');
  const eng = S.engine, tot = total();
  if (tot <= 0) throw new Error('Das Projekt ist leer.');
  eng.unlock();
  S.playing = false; eng.pauseAll();
  S.exporting = true; S.pos = 0; eng.setSpeaker(false);
  let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch (e) {}
  await new Promise(r => setTimeout(r, 400));          // erstes Bild bereit machen
  const stream = new MediaStream([...eng.canvas.captureStream(30).getVideoTracks(), ...eng.rec.stream.getAudioTracks()]);
  const mime = pickMime();
  const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 192_000 });
  const chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => (rec.onstop = r));
  rec.start(500);
  S.playing = true;
  try {
    await new Promise(res => {
      const iv = setInterval(() => {
        onProgress(Math.min(1, S.pos / tot));
        if (isCancelled() || !S.playing || S.pos >= tot - 20) { clearInterval(iv); res(); }
      }, 200);
    });
    await new Promise(r => setTimeout(r, 400));
  } finally {
    S.playing = false; eng.pauseAll(); S.exporting = false; eng.setSpeaker(true);
    if (rec.state !== 'inactive') rec.stop();
    await stopped;
    try { lock && lock.release(); } catch (e) {}
  }
  if (isCancelled()) return null;
  const type = (mime || 'video/webm').split(';')[0];
  const blob = new Blob(chunks, { type });
  const ext = type.includes('mp4') ? 'mp4' : 'webm';
  const base = String(S.project.name || '').replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Video';
  const name = `${base}_CutLab.${ext}`;
  return { blob, name, type };
}

export async function saveFile({ blob, name, type }) {
  const file = new File([blob], name, { type });
  // Auf dem Handy: ueber das Teilen-Menue speichern (Galerie/Dateien), sonst normaler Download
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: 'CutLab' }); return 'geteilt'; } catch (e) { if (e.name === 'AbortError') return 'abgebrochen'; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return 'heruntergeladen';
}
