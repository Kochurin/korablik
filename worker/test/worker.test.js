import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handle } from '../src/index.js';
import { reject } from '../src/filter.js';
import { dueNotices } from '../src/notify.js';
import { encodeBoat, planOf } from '../../src/route.js';
import index from '../../public/data/index.json' with { type: 'json' };

// D1 поверх встроенного SQLite
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  return { prepare: sql => { const st = db.prepare(sql); let a = []; return {
    bind(...v) { a = v; return this; },
    async run() { const r = st.run(...a); return { meta: { changes: Number(r.changes) } }; },
    async first() { return st.get(...a) ?? null; },
    async all() { return { results: st.all(...a) }; }
  }; } };
}
const env = () => ({ DB: d1(), SALT: 'test-salt', ADMIN_TOKEN: 'test-admin' });
const NOW = Date.UTC(2026, 11, 22, 12);
const call = async (e, method, path, body, { ip = '1', auth } = {}) => {
  const r = await handle(new Request('http://x' + path, { method, body: body && JSON.stringify(body), headers: { 'cf-connecting-ip': ip, ...(auth && { authorization: 'Bearer ' + auth }) } }), e, NOW);
  return { ...await r.json(), status: r.status };
};
const code = (note = 'привет', km = 500, hoursAgo = 1) => encodeBoat({ river: 'volga', km, start: NOW - hoursAgo * 3600e3, name: '', note });
const approve = (e, id) => call(e, 'POST', '/admin/' + id, { status: 'approved' }, { auth: 'test-admin' });

test('записка не видна чужим до одобрения', async () => {
  const e = env(), add = await call(e, 'POST', '/boats', { code: code('чужая') });
  assert.equal(add.status, 201);
  const me = '/meet?code=' + code('моя', 501);
  assert.deepEqual((await call(e, 'GET', me)).boats, []);
  assert.equal((await approve(e, add.id)).status, 200);
  const met = await call(e, 'GET', me);
  assert.equal(met.boats.length, 1); assert.equal(met.boats[0].id, add.id);
});

test('далёкий кораблик не встречается', async () => {
  const e = env(), add = await call(e, 'POST', '/boats', { code: code('далеко', 900) });
  await approve(e, add.id);
  assert.deepEqual((await call(e, 'GET', '/meet?code=' + code('моя', 500))).boats, []);
});

test('фильтр: ссылки, телефоны, почта, брань', async () => {
  for (const bad of ['пиши t.me/abc', 'заходи на сайт.рф', '+7 900 123-45-67', 'a@b.ru', 'ну ты и мудак', 'сyка', '@somebody']) assert.ok(reject(bad), bad);
  for (const ok of ['Привет Каспию! Нам по 7 лет', 'Не хлебом единым, а корабликом', 'Ни рубля не жалко', 'Застрахуйте мой кораблик']) assert.equal(reject(ok), null, ok);
  assert.equal((await call(env(), 'POST', '/boats', { code: code('см. http://x.ru') })).status, 422);
});

test('лимит частоты, повтор и мусор', async () => {
  const e = env();
  assert.equal((await call(e, 'POST', '/boats', { code: 'мусор' })).status, 400);
  assert.equal((await call(e, 'POST', '/boats', { code: code('раз') })).status, 201);
  assert.equal((await call(e, 'POST', '/boats', { code: code('раз') })).status, 409);
  assert.equal((await call(e, 'POST', '/boats', { code: code('два') })).status, 429);
  assert.equal((await call(e, 'POST', '/boats', { code: code('два') }, { ip: '2' })).status, 201);
});

test('три жалобы с разных адресов прячут записку, удалить можно только со своим ключом', async () => {
  const e = env(), add = await call(e, 'POST', '/boats', { code: code('спорная') });
  await approve(e, add.id);
  for (const ip of ['a', 'a', 'b']) await call(e, 'POST', `/boats/${add.id}/report`, null, { ip });
  const me = '/meet?code=' + code('моя', 500);
  assert.equal((await call(e, 'GET', me)).boats.length, 1);
  await call(e, 'POST', `/boats/${add.id}/report`, null, { ip: 'c' });
  assert.equal((await call(e, 'GET', me)).boats.length, 0);
  assert.equal((await call(e, 'DELETE', '/boats/' + add.id, { secret: 'чужой' })).status, 404);
  assert.equal((await call(e, 'DELETE', '/boats/' + add.id, { secret: add.secret })).status, 200);
});

test('очередь модерации закрыта без токена', async () => {
  assert.equal((await call(env(), 'GET', '/admin/queue')).status, 401);
  assert.equal((await call({ ...env(), ADMIN_TOKEN: '' }, 'GET', '/admin/queue', null, { auth: '' })).status, 401);
  assert.equal((await call(env(), 'GET', '/admin/queue', null, { auth: 'test-admin' })).status, 200);
});

test('уведомления приходят по одному разу', () => {
  const plan = planOf(index, { river: 'moskva', km: 200, start: NOW });
  const all = dueNotices(plan, NOW, plan.end);
  assert.ok(all.includes('Кораблик впал в Оку')); assert.equal(all.at(-1), 'Кораблик доплыл до Каспийского моря');
  const mid = (NOW + plan.end) / 2;
  assert.equal(dueNotices(plan, NOW, mid).length + dueNotices(plan, mid, plan.end).length, all.length);
});
