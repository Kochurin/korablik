import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { legsOf, planOf, positionAt, decodeLine, pointAt, km2, encodeBoat, decodeBoat, sunAltitude } from '../src/route.js';

const load = p => JSON.parse(readFileSync(new URL('../public/data/' + p, import.meta.url), 'utf8'));
const index = load('index.json');
const ids = Object.keys(index.rivers);
const lines = Object.fromEntries(ids.map(id => [id, decodeLine(load(`rivers/${id}.json`))]));
const T0 = Date.UTC(2026, 11, 22, 12);
const first = l => l.pts[0], last = l => l.pts.at(-1);

// Где на самом деле кончаются реки: долгота, широта
const MOUTHS = {
  volga: [47.9, 45.7], don: [39.3, 47.1], kuban: [37.4, 45.35], ural: [51.6, 46.9], neva: [30.23, 59.98], volkhov: [32.33, 60.13],
  sdvina: [40.1, 64.9], ob: [71.6, 66.55], yenisei: [82.8, 71.83], lena: [122.7, 72.85], amur: [141.2, 52.92], danube: [29.62, 44.88],
  rhine: [4.09, 51.98], thames: [0.68, 51.5], mississippi: [-89.25, 29.16]
};
// Прямые отрезки до 50 км — это озёра и водохранилища (Зайсан на Иртыше)
// Города по течению сверху вниз
const ORDER = {
  volga: ['Тверь', 'Ярославль', 'Нижний Новгород', 'Казань', 'Самара', 'Волгоград', 'Астрахань'], oka: ['Калуга', 'Серпухов', 'Рязань', 'Муром', 'Нижний Новгород'],
  moskva: ['Можайск', 'Звенигород', 'Москва', 'Коломна'], kama: ['Пермь', 'Сарапул', 'Набережные Челны'], don: ['Воронеж', 'Ростов-на-Дону', 'Азов'],
  irtysh: ['Павлодар', 'Омск', 'Тобольск', 'Ханты-Мансийск'], lena: ['Усть-Кут', 'Ленск', 'Якутск'], danube: ['Ульм', 'Вена', 'Будапешт', 'Белград'],
  rhine: ['Базель', 'Кёльн', 'Роттердам'], mississippi: ['Миннеаполис', 'Сент-Луис', 'Мемфис', 'Новый Орлеан'], yenisei: ['Кызыл', 'Красноярск', 'Дудинка']
};

test('рек от 15 до 30, у каждой есть города и скорость', () => {
  assert.ok(ids.length >= 15 && ids.length <= 30, ids.length);
  for (const [id, r] of Object.entries(index.rivers)) {
    assert.ok(r.cities.length >= 3, id);
    assert.ok(r.speed > 0.5 && r.speed < 8, id);
  }
});

test('русло непрерывно: без скачков между соседними точками', () => {
  for (const id of ids) {
    const { pts } = lines[id];
    for (let i = 1; i < pts.length; i++) assert.ok(km2(pts[i - 1], pts[i]) < 50, `${id}: скачок ${km2(pts[i - 1], pts[i]).toFixed(1)} км у ${pts[i]}`);
  }
});

test('длина в данных совпадает с линией и близка к справочной', () => {
  for (const id of ids) {
    const r = index.rivers[id], len = lines[id].cum.at(-1);
    assert.ok(Math.abs(len - r.len) < 0.5, `${id}: ${len} против ${r.len}`);
    assert.ok(len / r.ref > 0.8 && len / r.ref < 1.2, `${id}: ${len.toFixed(0)} км, по справочнику ${r.ref}`);
  }
});

test('приток доходит до главной реки в точке впадения', () => {
  for (const id of ids) {
    const r = index.rivers[id];
    if (!r.into) continue;
    const p = pointAt(lines[r.into], r.join);
    assert.ok(km2(last(lines[id]), [p.lon, p.lat]) < 0.5, `${id} → ${r.into}: ${km2(last(lines[id]), [p.lon, p.lat])} км`);
    assert.ok(r.join >= 0 && r.join < index.rivers[r.into].len); // 0: Сухона начинает Северную Двину
  }
});

test('любой путь кончается в устье, море или озере', () => {
  for (const id of ids) {
    const legs = legsOf(index, id, 0), end = legs.at(-1).river;
    assert.ok(MOUTHS[end], `${id} кончается в ${end}`);
    assert.ok(km2(last(lines[end]), MOUTHS[end]) < 15, `${end}: конец ${last(lines[end])}`);
    assert.ok(km2(first(lines[end]), MOUTHS[end]) > km2(last(lines[end]), MOUTHS[end]));
    assert.ok(index.rivers[end].end);
  }
});

test('линии идут по течению: города в правильном порядке', () => {
  for (const [id, names] of Object.entries(ORDER)) {
    const at = names.map(n => { const c = index.rivers[id].cities.find(c => c.ru === n); assert.ok(c, `${id}: нет города ${n}`); return c.km; });
    assert.deepEqual(at, [...at].sort((a, b) => a - b), id);
  }
});

test('города стоят у своего километра русла', () => {
  for (const id of ids) for (const c of index.rivers[id].cities) {
    const p = pointAt(lines[id], c.km);
    assert.ok(km2([c.lon, c.lat], [p.lon, p.lat]) < 27, `${id} ${c.ru}: ${km2([c.lon, c.lat], [p.lon, p.lat]).toFixed(1)} км`);
  }
});

test('из Москвы: Москва-река, Ока, Волга, Каспий', () => {
  const moscow = index.rivers.moskva.cities.find(c => c.ru === 'Москва');
  const boat = { river: 'moskva', km: moscow.km, start: T0 };
  const plan = planOf(index, boat);
  assert.deepEqual(plan.legs.map(l => l.river), ['moskva', 'oka', 'volga']);
  assert.equal(plan.events.at(-1).ru, 'Каспийское море');
  assert.ok(plan.total > 2500 && plan.total < 3500, plan.total);
  const days = (plan.end - T0) / 864e5;
  assert.ok(days > 30 && days < 70, days);
});

test('положение зависит только от времени и идёт вперёд', () => {
  for (const id of ids) {
    const boat = { river: id, km: index.rivers[id].cities[0].km, start: T0 }, plan = planOf(index, boat);
    assert.equal(positionAt(plan, boat, T0 - 1000).state, 'waiting');
    let prev = -1;
    for (let i = 1; i < 200; i++) {
      const pos = positionAt(plan, boat, T0 + (plan.end - T0) * i / 200);
      assert.equal(pos.state, 'sailing');
      assert.ok(pos.dist > prev, id); prev = pos.dist;
      assert.ok(pos.km >= 0 && pos.km <= index.rivers[pos.river].len + 0.01, id);
    }
    const done = positionAt(plan, boat, plan.end + 1);
    assert.equal(done.state, 'arrived'); assert.equal(done.done, 1);
    let t = T0;
    for (const e of plan.events) {
      assert.ok(e.t >= t - 1, `${id}: события по порядку`); t = e.t;
      const pos = positionAt(plan, boat, e.t + 1);
      assert.ok(Math.abs(pos.dist - e.dist) < 0.1, `${id} ${e.ru}`);
    }
  }
});

test('скорость: за час кораблик проходит расчётные километры', () => {
  const boat = { river: 'volga', km: 100, start: T0 }, plan = planOf(index, boat);
  assert.ok(Math.abs(positionAt(plan, boat, T0 + 10 * 3600e3).dist - index.rivers.volga.speed * 10) < 1e-6);
});

test('ссылка хранит кораблик целиком', () => {
  const boat = { river: 'oka', km: index.rivers.oka.cities[2].km, start: T0, name: 'Маша 🚢', note: 'Привет <b>Каспию</b>!\nВторая строка' };
  const back = decodeBoat(index, encodeBoat(boat));
  assert.deepEqual(back, boat);
  assert.match(encodeBoat(boat), /^[A-Za-z0-9._-]+$/);
  const long = decodeBoat(index, encodeBoat({ ...boat, note: 'я'.repeat(999), name: 'a'.repeat(99) }));
  assert.equal([...long.note].length, 200); assert.equal([...long.name].length, 24);
});

test('битые и чужие ссылки отклоняются', () => {
  const good = encodeBoat({ river: 'oka', km: 10, start: T0, name: '', note: '' });
  assert.ok(decodeBoat(index, good));
  for (const bad of ['', 'xxx', good + '.z', good.replace('oka', 'styx'), good.replace('oka', 'constructor'), good.replace('1.', '9.'), '1.oka.999999.' + good.split('.')[3] + '.Cg', '1.oka.1.0.Cg', '1.oka.1.' + good.split('.')[3] + '.%%%'])
    assert.equal(decodeBoat(index, bad), null, bad);
});

test('солнце: в Москве летом в полдень светло, зимой в полночь темно', () => {
  assert.ok(sunAltitude(37.6, 55.75, Date.UTC(2027, 5, 22, 9)) > 50);
  assert.ok(sunAltitude(37.6, 55.75, Date.UTC(2026, 11, 22, 21)) < -30);
});
