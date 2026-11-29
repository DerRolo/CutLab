// Version und Update-Suche der Web-App
import { VERSION } from '../version.js';
export { VERSION };
export const U = { available: false, latest: null, checking: false, status: '' };

export async function checkUpdate(manual) {
  if (U.checking) return;
  U.checking = true;
  if (manual) U.status = 'Suche nach Updates …';
  try {
    const t = await (await fetch('version.js?' + Date.now(), { cache: 'no-store' })).text();
    const v = (t.match(/VERSION\s*=\s*"([^"]+)"/) || [])[1];
    U.latest = v;
    U.available = !!v && v !== VERSION;
    if (manual) U.status = U.available ? `Update verfügbar: ${v}` : 'Du hast die neueste Version.';
  } catch (e) { if (manual) U.status = 'Suche fehlgeschlagen (offline?).'; }
  U.checking = false;
}

export async function applyUpdate() {
  U.status = 'Aktualisiere …';
  try { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map(r => r.update())); } catch (e) {}
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (e) {}
  location.reload();
}
