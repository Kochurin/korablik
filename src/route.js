// Расчёт пути. Без сети и состояния: одинаково работает в браузере, в worker и в тестах.
// Время в миллисекундах, расстояния в километрах, скорость в км/ч.
export const DATA_VERSION = 1;
export const NOTE_MAX = 200;
export const NAME_MAX = 24;
const HOUR = 3600e3;

/** Участки пути от точки запуска до конца: Москва, Ока, Волга. */
export function legsOf(index, riverId, startKm) {
  const legs = [];
  let id = riverId, km = startKm, hours = 0, dist = 0;
  while (id) {
    const r = index.rivers[id];
    if (!r || legs.length > 8) throw new Error('Неизвестная река: ' + id);
    const len = Math.max(0, r.len - km);
    legs.push({ river: id, from: km, to: r.len, speed: r.speed, startHours: hours, startDist: dist, len });
    hours += len / r.speed;
    dist += len;
    km = r.into ? r.join : 0;
    id = r.into;
  }
  return legs;
}

/** Все события пути по порядку: города, впадения, конец. */
export function planOf(index, boat) {
  const legs = legsOf(index, boat.river, boat.km);
  const events = [];
  legs.forEach((leg, i) => {
    const r = index.rivers[leg.river];
    const at = km => boat.start + (leg.startHours + (km - leg.from) / leg.speed) * HOUR;
    const push = (type, km, extra) => events.push({ type, river: leg.river, km, dist: leg.startDist + km - leg.from, t: at(km), ...extra });
    for (const c of r.cities) if (c.km > leg.from + 0.05) push('city', c.km, { ru: c.ru, en: c.en, pop: c.pop });
    if (r.into) push('join', r.len, { into: r.into });
    else push('end', r.len, { ru: r.end, en: r.endEn });
  });
  const last = legs[legs.length - 1];
  const hours = last.startHours + last.len / last.speed;
  return { legs, events, total: last.startDist + last.len, hours, end: boat.start + hours * HOUR };
}

/** Где кораблик в момент now. */
export function positionAt(plan, boat, now) {
  const h = (now - boat.start) / HOUR;
  if (h <= 0) return { state: 'waiting', leg: 0, river: boat.river, km: boat.km, dist: 0, done: 0 };
  if (h >= plan.hours) {
    const i = plan.legs.length - 1, l = plan.legs[i];
    return { state: 'arrived', leg: i, river: l.river, km: l.to, dist: plan.total, done: 1 };
  }
  let i = 0;
  while (i + 1 < plan.legs.length && plan.legs[i + 1].startHours <= h) i++;
  const l = plan.legs[i], run = (h - l.startHours) * l.speed;
  const dist = l.startDist + run;
  return { state: 'sailing', leg: i, river: l.river, km: l.from + run, dist, done: dist / plan.total };
}

/** Город, откуда пустили: запуск всегда из города, точные координаты человека не хранятся. */
export function startCity(index, boat) {
  let best = null;
  for (const c of index.rivers[boat.river].cities) if (!best || Math.abs(c.km - boat.km) < Math.abs(best.km - boat.km)) best = c;
  return best;
}

// ---- геометрия ----
const R = 6371.0088, rad = Math.PI / 180;
export function km2(a, b) {
  const s1 = Math.sin((b[1] - a[1]) * rad / 2), s2 = Math.sin((b[0] - a[0]) * rad / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s1 * s1 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * s2 * s2)));
}
/** Распаковка линии: разности координат, шаг 0,0001 градуса. Возвращает [[lon,lat]...] и накопленные километры. */
export function decodeLine(s) {
  const pts = []; let i = 0, x = 0, y = 0;
  const num = () => { let r = 0, sh = 0, b; do { b = s.charCodeAt(i++) - 63; r |= (b & 31) << sh; sh += 5; } while (b >= 32); return r & 1 ? ~(r >> 1) : r >> 1; };
  while (i < s.length) { x += num(); y += num(); pts.push([x / 1e4, y / 1e4]); }
  const cum = new Float64Array(pts.length);
  for (let k = 1; k < pts.length; k++) cum[k] = cum[k - 1] + km2(pts[k - 1], pts[k]);
  return { pts, cum };
}
/** Точка на линии на заданном километре и направление течения (градусы от севера по часовой). */
export function pointAt(line, km) {
  const { pts, cum } = line, n = cum.length;
  km = Math.max(0, Math.min(cum[n - 1], km));
  let a = 0, b = n - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= km) a = m; else b = m; }
  const f = cum[b] > cum[a] ? (km - cum[a]) / (cum[b] - cum[a]) : 0, p = pts[a], q = pts[b];
  const lon = p[0] + (q[0] - p[0]) * f, lat = p[1] + (q[1] - p[1]) * f;
  return { lon, lat, i: a, bearing: (Math.atan2((q[0] - p[0]) * Math.cos(lat * rad), q[1] - p[1]) / rad + 360) % 360 };
}

/** Высота солнца в градусах: нужна, чтобы у кораблика был настоящий день или ночь. */
export function sunAltitude(lon, lat, now) {
  const d = now / 864e5 - 10957.5, g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, e = 23.439 * rad;
  const dec = Math.asin(Math.sin(e) * Math.sin(L)), ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const ha = ((18.697374558 + 24.06570982441908 * d) * 15 + lon) * rad - ra;
  return Math.asin(Math.sin(lat * rad) * Math.sin(dec) + Math.cos(lat * rad) * Math.cos(dec) * Math.cos(ha)) / rad;
}

// ---- ссылка ----
const enc = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const dec = s => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));
export const clean = (s, max) => [...String(s ?? '').normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')].slice(0, max).join('').trim();

/** Кораблик целиком живёт в ссылке: версия.река.сотни метров.секунды.имя и записка */
export function encodeBoat(b) {
  return [DATA_VERSION, b.river, Math.round(b.km * 10), Math.round(b.start / 1000).toString(36), enc(clean(b.name, NAME_MAX).replace(/\n/g, ' ') + '\n' + clean(b.note, NOTE_MAX))].join('.');
}
export function decodeBoat(index, s) {
  try {
    const [v, river, km, t, text, extra] = String(s).split('.');
    const r = Object.hasOwn(index.rivers, river) && index.rivers[river];
    if (+v !== DATA_VERSION || !r || extra !== undefined || !/^\d{1,6}$/.test(km) || !/^[0-9a-z]{1,8}$/.test(t)) return null;
    const start = parseInt(t, 36) * 1000, k = +km / 10;
    if (k > r.len || start < Date.UTC(2026, 11, 1) || start > Date.UTC(2100, 0, 1)) return null;
    const [name, ...note] = dec(text || '').split('\n');
    return { river, km: k, start, name: clean(name, NAME_MAX), note: clean(note.join('\n'), NOTE_MAX) };
  } catch { return null; }
}
