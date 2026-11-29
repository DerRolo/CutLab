// Zeichnet Text, Bilder und Untertitel (Port von OverlayPainter.kt). Gleicher Code fuer Vorschau und Export.
import { evenWords } from './model.js';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const isLetter = ch => /[\p{L}\p{N}]/u.test(ch);

export class Painter {
  constructor(getImage) { this.getImage = getImage; this.bounds = new Map(); }

  shown(s, hide) {
    if (!hide) return s;
    let a = 0, b = s.length;
    while (a < b && !isLetter(s[a])) a++;
    while (b > a && !isLetter(s[b - 1])) b--;
    return a >= b ? s : s.slice(a, b);
  }
  active(t, s, d) { return t >= s && t < s + d; }
  subWords(sub) { return sub.words && sub.words.length ? sub.words : evenWords(sub.text, sub.startMs, sub.endMs); }
  activeIdx(w, t) { let r = 0; w.forEach((x, i) => { if (t >= x.s) r = i; }); return r; }

  popScale(age) {
    const k = Math.min(1, Math.max(0, age / 150));
    const c1 = 1.70158, c3 = c1 + 1;
    const e = 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2;
    return 0.5 + 0.5 * e;
  }

  // Bilder, Texte, Untertitel (Videos zeichnet die Engine)
  draw(c, w, h, t, p) {
    for (const im of [...p.images].sort((a, b) => a.lane - b.lane)) if (this.active(t, im.startMs, im.durMs)) this.drawImage(c, w, h, im);
    for (const tx of [...p.texts].sort((a, b) => a.lane - b.lane)) if (this.active(t, tx.startMs, tx.durMs)) {
      const ws = tx.text.split(/\s+/).filter(Boolean);
      this.block(c, w, h, tx.id, ws, -1, tx.x * w, tx.y * h, tx.size, tx.color, tx.color, tx.outline, 1);
    }
    const sub = p.subs.find(s => t >= s.startMs && t < s.endMs);
    if (!sub) return;
    const words = this.subWords(sub);
    if (!words.length) return;
    const st = p.subStyle;
    const idx = this.activeIdx(words, t);
    const txt = words.map(x => this.shown(x.t, st.hidePunct));
    if (st.kind === 'classic') this.block(c, w, h, sub.id, txt, -1, st.x * w, st.y * h, st.size, st.color, st.highlight, st.outline, 1);
    else if (st.kind === 'karaoke') this.block(c, w, h, sub.id, txt, idx, st.x * w, st.y * h, st.size, st.color, st.highlight, st.outline, 1);
    else this.block(c, w, h, sub.id, [txt[idx]], 0, st.x * w, st.y * h, st.size * 1.35, st.highlight, st.highlight, st.outline, this.popScale(t - words[idx].s));
  }

  drawImage(c, w, h, im) {
    const bmp = this.getImage(im.mid);
    if (!bmp) return;
    const dw = im.scale * w, dh = dw * bmp.naturalHeight / bmp.naturalWidth;
    const x = im.x * w - dw / 2, y = im.y * h - dh / 2;
    c.drawImage(bmp, x, y, dw, dh);
    this.bounds.set(im.id, { l: x, t: y, r: x + dw, b: y + dh });
  }

  hyphenate(c, word, maxW) {
    if (c.measureText(word).width <= maxW) return [word];
    const vowels = 'aeiouyäöüAEIOUÄÖÜ';
    const hy = c.measureText('-').width;
    const out = [];
    let rest = word;
    while (rest.length) {
      if (c.measureText(rest).width <= maxW) { out.push(rest); break; }
      let n = rest.length;
      while (n > 1 && c.measureText(rest.slice(0, n)).width + hy > maxW) n--;
      let k = n;
      while (k > 2 && k > n - 3 && !vowels.includes(rest[k - 1])) k--;
      const cut = vowels.includes(rest[k - 1]) ? k : n;
      out.push(rest.slice(0, cut) + '-');
      rest = rest.slice(cut);
    }
    return out;
  }

  block(c, w, h, id, words, active, cx, cy, size, base, hi, outline, scale) {
    if (!words.length) return;
    const px = size * h;
    c.font = `bold ${px}px ${FONT}`;
    c.textBaseline = 'alphabetic'; c.textAlign = 'left'; c.lineJoin = 'round';
    const space = c.measureText(' ').width;
    const maxW = w * 0.88;
    const pieces = [];
    words.forEach((wd, wi) => this.hyphenate(c, wd, maxW).forEach((part, k) => pieces.push({ text: part, word: wi, glue: k > 0, w: c.measureText(part).width })));
    const lines = [];
    let cur = [], curW = 0;
    pieces.forEach((pc, i) => {
      const add = cur.length === 0 || pc.glue ? pc.w : space + pc.w;
      if (cur.length && curW + add > maxW) { lines.push(cur); cur = []; curW = 0; }
      curW += cur.length === 0 || pc.glue ? pc.w : space + pc.w;
      cur.push(i);
    });
    lines.push(cur);
    const lineW = idxs => idxs.reduce((t, i, k) => t + pieces[i].w + (k > 0 && !pieces[i].glue ? space : 0), 0);
    const lh = px * 1.25, total = lines.length * lh;
    const maxLine = Math.max(...lines.map(lineW));
    const mx = w * 0.03;
    const cx2 = maxLine + 2 * mx < w ? Math.min(Math.max(cx, maxLine / 2 + mx), w - maxLine / 2 - mx) : w / 2;
    const cy2 = total + 0.04 * h < h ? Math.min(Math.max(cy, total / 2 + 0.02 * h), h - total / 2 - 0.02 * h) : h / 2;
    const top = cy2 - total / 2;
    c.save();
    if (scale !== 1) { c.translate(cx2, cy2); c.scale(scale, scale); c.translate(-cx2, -cy2); }
    c.lineWidth = px * 0.2;
    const hasOutline = outline && outline !== 'transparent' && outline !== 'none';
    lines.forEach((idxs, li) => {
      let x = cx2 - lineW(idxs) / 2;
      const y = top + li * lh + px * 0.95;
      idxs.forEach((i, k) => {
        if (k > 0 && !pieces[i].glue) x += space;
        if (hasOutline) { c.strokeStyle = outline; c.strokeText(pieces[i].text, x, y); }
        c.fillStyle = pieces[i].word === active ? hi : base;
        c.fillText(pieces[i].text, x, y);
        x += pieces[i].w;
      });
    });
    c.restore();
    this.bounds.set(id, { l: cx2 - maxLine / 2 - px * 0.2, t: top, r: cx2 + maxLine / 2 + px * 0.2, b: top + total });
  }
}
