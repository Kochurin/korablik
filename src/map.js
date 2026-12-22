// Карта на canvas: бумажная суша, чернильная вода, русло и кораблик. Без сторонних библиотек и плиток.
import { pointAt, sunAltitude } from './route.js';

const RAD = Math.PI / 180;
export const INK = '#1f3a4d', WATER = '#9fc3c9', LAND = '#f4ecd8', ROUTE = '#2b6c86', THREAD = '#b4432f';

/** Бумажный кораблик: центр по ватерлинии, s — половина длины. */
export function drawBoat(c, x, y, s, tilt = 0) {
  c.save(); c.translate(x, y); c.rotate(tilt); c.lineJoin = 'round'; c.lineWidth = Math.max(1, s * .06); c.strokeStyle = INK;
  const shape = (pts, fill) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0] * s, p[1] * s) : c.moveTo(p[0] * s, p[1] * s)); c.closePath(); c.fillStyle = fill; c.fill(); c.stroke(); };
  shape([[0, -1.15], [-.62, -.28], [0, -.28]], '#fffdf6');
  shape([[0, -1.15], [.62, -.28], [0, -.28]], '#e8dfc8');
  shape([[-1.15, -.42], [0, -.2], [1.15, -.42], [.62, .22], [-.62, .22]], '#fffaf0');
  shape([[0, -.2], [1.15, -.42], [.62, .22], [0, .22]], '#efe6d0');
  c.restore();
}

export function ripples(c, x, y, s, time) {
  c.save(); c.strokeStyle = '#fff'; c.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    const p = (time / 2600 + i / 3) % 1;
    c.globalAlpha = (1 - p) * .85; c.beginPath(); c.ellipse(x, y + s * .2, s * (1 + p * 1.6), s * (.28 + p * .5), 0, 0, 7); c.stroke();
  }
  c.restore();
}

export class View {
  constructor(w, h) { this.w = w; this.h = h; this.lon = 45; this.lat = 55; this.k = 40; }
  get cos() { return Math.cos(this.lat * RAD); }
  x(lon) { return this.w / 2 + (lon - this.lon) * this.k * this.cos; }
  y(lat) { return this.h / 2 - (lat - this.lat) * this.k; }
  fit(box, pad = 34, padTop = pad) {
    const [a, b, c, d] = box; this.lon = (a + c) / 2; this.lat = (b + d) / 2;
    this.k = Math.min((this.w - pad * 2) / Math.max(.05, (c - a) * this.cos), (this.h - pad - padTop) / Math.max(.05, d - b));
    this.lat += (padTop - pad) / 2 / this.k;
  }
  center(lon, lat, degrees) { this.lon = lon; this.lat = lat; this.k = Math.min(this.w, this.h) / degrees; }
  pan(dx, dy) { this.lon -= dx / this.k / this.cos; this.lat = Math.max(-60, Math.min(82, this.lat + dy / this.k)); }
  zoom(f, px = this.w / 2, py = this.h / 2) {
    const k = Math.max(5, Math.min(9000, this.k * f)); f = k / this.k;
    this.pan((this.w / 2 - px) * (f - 1) / f, (this.h / 2 - py) * (f - 1) / f); this.k = k;
  }
}

function trace(c, v, pts, close) {
  let px = 1e9, py = 1e9;
  for (let i = 0; i < pts.length; i++) {
    const x = v.x(pts[i][0]), y = v.y(pts[i][1]);
    if (i && i < pts.length - 1 && Math.abs(x - px) + Math.abs(y - py) < 1.2) continue;
    i ? c.lineTo(x, y) : c.moveTo(x, y); px = x; py = y;
  }
  if (close) c.closePath();
}

/** Всё, кроме кораблика. scene: { map, routes: [{pts}], passed: [[lon,lat]], cities: [{lon,lat,name,pop,done,main}] } */
export function drawMap(c, v, scene) {
  c.fillStyle = WATER; c.fillRect(0, 0, v.w, v.h);
  if (!scene.map) return;
  const polys = (list, fill, stroke) => {
    for (const rings of list) {
      const b = rings.box;
      if (v.x(b[2]) < 0 || v.x(b[0]) > v.w || v.y(b[1]) < 0 || v.y(b[3]) > v.h) continue;
      c.beginPath(); for (const r of rings) trace(c, v, r, true);
      c.fillStyle = fill; c.fill('evenodd'); if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
    }
  };
  c.save(); c.shadowColor = 'rgba(31,58,77,.28)'; c.shadowBlur = 9; polys(scene.map.land, LAND); c.restore();
  polys(scene.map.lakes, WATER, 'rgba(31,58,77,.25)');
  c.lineCap = c.lineJoin = 'round';
  const line = (pts, width, color, dash) => { c.beginPath(); trace(c, v, pts); c.lineWidth = width; c.strokeStyle = color; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); };
  if (v.k < 260) for (const id in scene.map.rivers) line(scene.map.rivers[id].pts, 1.8, 'rgba(43,108,134,.65)');
  for (const r of scene.routes || []) line(r, 7, 'rgba(159,195,201,.85)');
  for (const r of scene.routes || []) line(r, 3, ROUTE);
  if (scene.passed?.length > 1) line(scene.passed, 3, THREAD, [9, 6]);
  const taken = [], free = b => !taken.some(t => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
  if (scene.keep) taken.push(scene.keep(v));
  const list = [...(scene.cities || [])].sort((a, b) => (b.main || 0) - (a.main || 0) || b.pop - a.pop);
  c.font = '600 12px Golos, system-ui, sans-serif'; c.textBaseline = 'middle';
  for (const t of list) {
    const x = v.x(t.lon), y = v.y(t.lat);
    if (x < -20 || x > v.w + 20 || y < 0 || y > v.h) continue;
    const w = c.measureText(t.name).width;
    let box = [x + 7, y - 8, x + 9 + w, y + 8];
    if (box[2] > v.w - 4) box = [x - 9 - w, y - 8, x - 7, y + 8];
    const label = free(box);
    if (!label && !free([x - 3, y - 3, x + 3, y + 3])) continue;
    c.beginPath(); c.arc(x, y, t.main ? 4.5 : 3, 0, 7); c.fillStyle = t.done ? THREAD : '#fffdf6'; c.fill(); c.lineWidth = 1.5; c.strokeStyle = INK; c.stroke();
    taken.push([x - 4, y - 4, x + 4, y + 4]);
    if (label) { taken.push(box); c.lineWidth = 3.5; c.strokeStyle = LAND; c.strokeText(t.name, box[0] + 1, y); c.fillStyle = INK; c.fillText(t.name, box[0] + 1, y); }
  }
}

/** Ночь там, где сейчас кораблик. */
export function shade(c, v, lon, lat, now) {
  const alt = sunAltitude(lon, lat, now), a = Math.max(0, Math.min(1, (6 - alt) / 14));
  if (!a) return alt;
  c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = a * .5; c.fillStyle = '#5b6f9c'; c.fillRect(0, 0, v.w, v.h); c.restore();
  return alt;
}

/** Готовит map.json и линии к рисованию. */
export function prepareMap(raw, decodeLine) {
  const poly = rings => {
    const r = rings.map(s => decodeLine(s).pts), xs = r[0].map(p => p[0]), ys = r[0].map(p => p[1]);
    r.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    return r;
  };
  return { land: raw.land.map(poly), lakes: raw.lakes.map(poly), rivers: Object.fromEntries(Object.entries(raw.rivers).map(([k, s]) => [k, decodeLine(s)])) };
}

/** Холст под плотность экрана, перетаскивание, щипок и колесо. */
export function mountMap(canvas, onDraw) {
  const c = canvas.getContext('2d'), v = new View(1, 1), base = document.createElement('canvas'), bc = base.getContext('2d');
  let dirty = true, dpr = 1, raf, touched = false, onResize = () => {};
  const size = () => {
    const r = canvas.getBoundingClientRect(); if (!r.width) return;
    dpr = Math.min(2, window.devicePixelRatio || 1); v.w = r.width; v.h = r.height;
    for (const el of [canvas, base]) { el.width = r.width * dpr; el.height = r.height * dpr; }
    dirty = true; onResize();
  };
  const ro = new ResizeObserver(size); ro.observe(canvas);
  const pts = new Map();
  const at = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.addEventListener('pointerdown', e => { pts.set(e.pointerId, at(e)); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId), p = at(e), other = [...pts].find(([id]) => id !== e.pointerId)?.[1];
    if (other) v.zoom(Math.hypot(p[0] - other[0], p[1] - other[1]) / (Math.hypot(prev[0] - other[0], prev[1] - other[1]) || 1), (p[0] + other[0]) / 2, (p[1] + other[1]) / 2);
    else v.pan(p[0] - prev[0], p[1] - prev[1]);
    pts.set(e.pointerId, p); dirty = touched = true;
  });
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => pts.delete(e.pointerId));
  canvas.addEventListener('wheel', e => { e.preventDefault(); v.zoom(Math.exp(-e.deltaY * .0015), ...at(e)); dirty = touched = true; }, { passive: false });
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = time => {
    raf = requestAnimationFrame(frame);
    if (v.w < 2) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (dirty) { bc.setTransform(dpr, 0, 0, dpr, 0, 0); onDraw.base(bc, v); dirty = false; }
    c.drawImage(base, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0); onDraw.top(c, v, still ? 0 : time);
  };
  raf = requestAnimationFrame(frame);
  return {
    view: v, redraw: () => { dirty = true; }, resized: f => { onResize = () => { if (!touched) f(); }; },
    zoom: f => { v.zoom(f); dirty = touched = true; }, release: () => { touched = false; dirty = true; },
    destroy: () => { cancelAnimationFrame(raf); ro.disconnect(); }
  };
}
