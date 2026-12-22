// Открытка 1080×1350: карта пути, кораблик, записка и крупная плашка рекламы.
import { View, drawMap, drawBoat } from './map.js';
import { AD } from './config.js';

function wrap(c, text, max, lines) {
  const out = [];
  for (const par of text.split('\n')) {
    let row = '';
    for (const word of par.split(' ')) {
      const next = row ? row + ' ' + word : word;
      if (c.measureText(next).width <= max) { row = next; continue; }
      if (row) out.push(row);
      row = word;
      while (c.measureText(row).width > max) { let n = row.length; while (c.measureText(row.slice(0, n)).width > max) n--; out.push(row.slice(0, n)); row = row.slice(n); }
    }
    out.push(row);
  }
  if (out.length > lines) { out.length = lines; out[lines - 1] += '…'; }
  return out;
}

export async function makeCard({ scene, box, at, title, sub, note, name, logo }) {
  await Promise.all([document.fonts.load('44px "Bad Script"'), document.fonts.load('600 40px Golos')]);
  const W = 1080, H = 1350, el = document.createElement('canvas'); el.width = W; el.height = H;
  const c = el.getContext('2d');
  c.fillStyle = '#fbf6e9'; c.fillRect(0, 0, W, H);
  const mh = 700, m = document.createElement('canvas'); m.width = W / 2; m.height = mh / 2;
  const mc = m.getContext('2d'), v = new View(W / 2, mh / 2); v.fit(box, 36);
  drawMap(mc, v, scene); drawBoat(mc, v.x(at[0]), v.y(at[1]), 17);
  c.save(); c.drawImage(m, 0, 0, W, mh); c.restore();
  c.fillStyle = '#1f3a4d'; c.textBaseline = 'alphabetic';
  c.font = '600 46px Golos, sans-serif';
  let y = mh + 78;
  for (const l of wrap(c, title, W - 140, 2)) { c.fillText(l, 70, y); y += 58; }
  c.font = '32px Golos, sans-serif'; c.fillStyle = '#4c6476';
  for (const l of wrap(c, sub, W - 140, 2)) { c.fillText(l, 70, y); y += 44; }
  if (note) {
    y += 34; c.fillStyle = '#26466d'; c.font = '44px "Bad Script", cursive';
    const room = Math.floor(((AD ? 1090 : 1250) - y) / 62);
    for (const l of wrap(c, `«${note}»` + (name ? ' — ' + name : ''), W - 160, Math.max(1, room))) { c.fillText(l, 80, y); y += 62; }
  }
  if (AD) {
    const py = 1140; c.fillStyle = '#172f40'; c.beginPath(); c.roundRect(40, py, W - 80, 170, 30); c.fill();
    if (logo?.naturalWidth) c.drawImage(logo, 68, py + 25, 120, 120);
    c.fillStyle = '#fff'; c.font = '700 58px Golos, sans-serif'; c.fillText('SkyrimVPN', 216, py + 76);
    c.font = '34px Golos, sans-serif'; c.fillStyle = '#ffd9bd'; c.fillText('@SkyrimVPN_bot · 3 дня бесплатно', 216, py + 128);
    c.font = '24px Golos, sans-serif'; c.fillStyle = '#b9cbd6'; c.textAlign = 'right'; c.fillText('Реклама', W - 72, py + 44); c.textAlign = 'left';
  }
  return new Promise(ok => el.toBlob(ok, 'image/png'));
}
