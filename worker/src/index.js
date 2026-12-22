// Встречи корабликов. Записка видна чужим только после ручного одобрения.
import index from '../../public/data/index.json' with { type: 'json' };
import { decodeBoat, planOf, positionAt } from '../../src/route.js';
import { reject } from './filter.js';

const MEET_KM = 5, REPORTS_TO_HIDE = 3, MAX_BODY = 2000;

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));

/** IP не хранится: только хеш с солью и номером окна. */
async function limit(env, req, kind, max, ms, now) {
  const key = await sha(`${env.SALT}|${kind}|${Math.floor(now / ms)}|${req.headers.get('cf-connecting-ip') || 'local'}`);
  await env.DB.prepare('DELETE FROM hits WHERE until < ?').bind(now).run();
  const row = await env.DB.prepare('INSERT INTO hits (key, n, until) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET n = n + 1 RETURNING n').bind(key, now + ms).first();
  return row.n <= max;
}

export async function handle(req, env, now = Date.now()) {
  const url = new URL(req.url), path = url.pathname, method = req.method;
  const origin = env.ALLOWED_ORIGIN || 'https://kochurin.github.io';
  const send = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS' } });
  if (method === 'OPTIONS') return send({});
  if (!env.SALT) return send({ error: 'не настроено' }, 503);
  const body = async () => { const t = await req.text(); if (t.length > MAX_BODY) return null; try { return JSON.parse(t); } catch { return null; } };

  if (path === '/boats' && method === 'POST') {
    if (!await limit(env, req, 'add', 3, 3600e3, now)) return send({ error: 'слишком часто, попробуйте через час' }, 429);
    const data = await body(), boat = data && typeof data.code === 'string' && decodeBoat(index, data.code);
    if (!boat) return send({ error: 'это не кораблик' }, 400);
    if (boat.start > now + 60e3) return send({ error: 'кораблик из будущего' }, 400);
    const plan = planOf(index, boat);
    if (plan.end <= now) return send({ error: 'этот кораблик уже доплыл' }, 409);
    const why = reject(boat.name + '\n' + boat.note);
    if (why) return send({ error: 'записку не примем: ' + why }, 422);
    const id = rand(8), secret = rand(16);
    const res = await env.DB.prepare('INSERT OR IGNORE INTO boats (id, code, secret, created, arrives) VALUES (?, ?, ?, ?, ?)').bind(id, data.code, await sha(secret), now, plan.end).run();
    if (!res.meta.changes) return send({ error: 'такой кораблик уже есть' }, 409);
    return send({ id, secret, status: 'pending' }, 201);
  }

  if (path === '/meet' && method === 'GET') {
    if (!await limit(env, req, 'meet', 120, 3600e3, now)) return send({ error: 'слишком часто' }, 429);
    const code = url.searchParams.get('code') || '', me = decodeBoat(index, code);
    if (!me) return send({ error: 'это не кораблик' }, 400);
    const mine = positionAt(planOf(index, me), me, now);
    if (mine.state !== 'sailing') return send({ boats: [] });
    const { results } = await env.DB.prepare("SELECT id, code FROM boats WHERE status = 'approved' AND arrives > ? AND code <> ? ORDER BY created DESC LIMIT 500").bind(now, code).all();
    const boats = [];
    for (const row of results) {
      const b = decodeBoat(index, row.code);
      if (!b) continue;
      const pos = positionAt(planOf(index, b), b, now), away = Math.abs(pos.km - mine.km);
      if (pos.state === 'sailing' && pos.river === mine.river && away <= MEET_KM) boats.push({ id: row.id, code: row.code, km: Math.round(away * 10) / 10 });
    }
    return send({ boats: boats.sort((a, b) => a.km - b.km).slice(0, 10) });
  }

  let m = path.match(/^\/boats\/([0-9a-f]{16})\/report$/);
  if (m && method === 'POST') {
    if (!await limit(env, req, 'report', 10, 3600e3, now)) return send({ error: 'слишком часто' }, 429);
    const who = await sha(`${env.SALT}|who|${req.headers.get('cf-connecting-ip') || 'local'}`);
    await env.DB.prepare('INSERT OR IGNORE INTO reports (boat, who) VALUES (?, ?)').bind(m[1], who).run();
    const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE boat = ?').bind(m[1]).first();
    if (n >= REPORTS_TO_HIDE) await env.DB.prepare("UPDATE boats SET status = 'pending' WHERE id = ? AND status = 'approved'").bind(m[1]).run();
    return send({ ok: true });
  }

  m = path.match(/^\/boats\/([0-9a-f]{16})$/);
  if (m && method === 'DELETE') {
    const data = await body();
    const res = await env.DB.prepare('DELETE FROM boats WHERE id = ? AND secret = ?').bind(m[1], await sha(String(data?.secret))).run();
    return res.meta.changes ? send({ ok: true }) : send({ error: 'не найдено' }, 404);
  }

  if (path.startsWith('/admin/')) {
    // сравниваются хеши, а не сами токены: время ответа не выдаёт совпавшие знаки
    const given = req.headers.get('authorization') || '';
    if (!env.ADMIN_TOKEN || await sha(given) !== await sha('Bearer ' + env.ADMIN_TOKEN)) return send({ error: 'нет доступа' }, 401);
    if (path === '/admin/queue' && method === 'GET') {
      const { results } = await env.DB.prepare("SELECT id, code, created FROM boats WHERE status = 'pending' ORDER BY created LIMIT 100").bind().all();
      return send({ boats: results.map(r => { const b = decodeBoat(index, r.code); return { id: r.id, created: r.created, name: b?.name, note: b?.note }; }) });
    }
    m = path.match(/^\/admin\/([0-9a-f]{16})$/);
    if (m && method === 'POST') {
      const status = (await body())?.status;
      if (!['approved', 'rejected'].includes(status)) return send({ error: 'approved или rejected' }, 400);
      const res = await env.DB.prepare('UPDATE boats SET status = ? WHERE id = ?').bind(status, m[1]).run();
      if (status === 'approved') await env.DB.prepare('DELETE FROM reports WHERE boat = ?').bind(m[1]).run();
      return res.meta.changes ? send({ ok: true }) : send({ error: 'не найдено' }, 404);
    }
  }
  return send({ error: 'нет такого адреса' }, 404);
}

export default { fetch: (req, env) => handle(req, env) };
