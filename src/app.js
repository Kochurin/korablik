import { planOf, positionAt, encodeBoat, decodeBoat, decodeLine, pointAt, km2, startCity, clean, sunAltitude, NOTE_MAX, NAME_MAX } from './route.js';
import { mountMap, drawMap, drawBoat, ripples, shade, prepareMap } from './map.js';
import { CASES, upTo, plural, num, km, span, day, when } from './text.js';
import { makeCard } from './card.js';
import { AD, AD_BOT, AD_LABEL } from './config.js';

const $app = document.getElementById('app');
const SITE = location.origin + location.pathname;
const src = (new URLSearchParams(location.search).get('s') || '').replace(/[^a-z0-9]/gi, '').slice(0, 12);
const adUrl = `${AD_BOT}?start=${AD_LABEL}${src ? '_' + src : ''}`;

/** Узел DOM. Строки всегда вставляются как текст, не как разметка. */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'class') el.className = v; else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x != null && x !== false));
  return el;
}

const adBlock = () => AD && h('aside', { class: 'adbig' },
  h('small', null, 'Реклама'),
  h('div', null, h('img', { src: 'svpn.png', alt: '', width: 72, height: 72 }), h('p', null, h('b', null, 'SkyrimVPN'), h('span', null, '3 дня бесплатно в Telegram'))),
  h('a', { class: 'adbtn wide', href: adUrl, target: '_blank', rel: 'noopener sponsored' }, 'Попробовать'));

const footer = () => h('footer', null,
  AD && h('p', { class: 'adline' }, 'Реклама: проект сделали в ', h('a', { href: adUrl, target: '_blank', rel: 'noopener sponsored' }, 'SkyrimVPN'), ', 3 дня бесплатно в Telegram'),
  h('p', null, 'Скорость кораблика расчётная, это не датчик на воде. Плотины, шлюзы, водохранилища, ветер и ледостав не учитываются'),
  h('p', null, 'Русла © ', h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'участники OpenStreetMap'), ' (ODbL). Суша и озёра — Natural Earth. Города — ', h('a', { href: 'https://www.geonames.org/', target: '_blank', rel: 'noopener' }, 'GeoNames'), ' (CC BY 4.0) и Wikidata. ', h('a', { href: 'https://github.com/Kochurin/korablik', target: '_blank', rel: 'noopener' }, 'Код открыт')));

const json = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };
const indexP = json('data/index.json');
const mapP = json('data/map.json').then(m => prepareMap(m, decodeLine));
const lines = new Map();
const lineOf = id => lines.get(id) || lines.set(id, json(`data/rivers/${id}.json`).then(decodeLine)).get(id);
const logo = new Image(); if (AD) logo.src = 'svpn.png';

let cleanup = [];
const onLeave = f => cleanup.push(f);
function reset(cls) { cleanup.forEach(f => f()); cleanup = []; document.body.className = cls; $app.replaceChildren(); window.scrollTo(0, 0); }

const store = {
  list: () => { try { return JSON.parse(localStorage.getItem('korablik') || '[]'); } catch { return []; } },
  add: code => { try { localStorage.setItem('korablik', JSON.stringify([code, ...store.list().filter(x => x !== code)].slice(0, 20))); } catch {} }
};

/** Участки маршрута как куски линий: [пройдено, всё] */
function pieces(plan, line, pos) {
  const all = [], passed = [];
  plan.legs.forEach((leg, i) => {
    const l = line[i], cut = (a, b) => {
      const p = pointAt(l, a), q = pointAt(l, b);
      return [[p.lon, p.lat], ...l.pts.slice(p.i + 1, q.i + 1), [q.lon, q.lat]];
    };
    all.push(cut(leg.from, leg.to));
    if (pos && i < pos.leg) passed.push(...all[i]);
    if (pos && i === pos.leg && pos.km > leg.from) passed.push(...cut(leg.from, pos.km));
  });
  return { all, passed };
}
const boxOf = routes => {
  let a = 180, b = 90, c = -180, d = -90;
  for (const r of routes) for (const [x, y] of r) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [a, b, c, d];
};

function mapBox(label) {
  const canvas = h('canvas', { role: 'img', 'aria-label': label });
  const box = h('div', { class: 'mapbox' }, canvas);
  return { box, canvas };
}
function zoomButtons(map, extra) {
  return h('div', { class: 'zoom' },
    h('button', { type: 'button', 'aria-label': 'Приблизить', onclick: () => map.zoom(1.6) }, '+'),
    h('button', { type: 'button', 'aria-label': 'Отдалить', onclick: () => map.zoom(1 / 1.6) }, '−'), extra);
}

// ---------- первый экран ----------
async function home() {
  reset('home');
  const { box, canvas } = mapBox('Карта рек');
  const mine = store.list();
  const sheet = h('section', { class: 'sheet' },
    h('h1', null, 'Кораблик'),
    h('p', null, 'Сложи бумажный кораблик с запиской и пусти в реку. Он поплывёт по настоящему руслу к морю, дни и недели в настоящем времени'),
    h('a', { class: 'btn', href: '#new' }, 'Сложить кораблик'),
    mine.length > 0 && h('a', { class: 'btn ghost', href: '#my' }, `Мои кораблики (${mine.length})`));
  box.append(sheet);
  $app.append(box, h('div', { class: 'below' }, howto(), adBlock(), footer()));
  const scene = { map: null, cities: [] };
  let demo = null;
  const fit = () => map.view.center(44, 54, innerWidth < 700 ? 17 : 14);
  const map = mountMap(canvas, {
    base: (c, v) => drawMap(c, v, scene),
    top: (c, v, t) => {
      if (!demo) return;
      // кораблик на картинке: не настоящий, просто покачивается у Казани
      const p = pointAt(demo, demo.cum.at(-1) * .66), x = v.x(p.lon), y = v.y(p.lat) + Math.sin(t / 700) * 1.5;
      ripples(c, x, y, 16, t); drawBoat(c, x, y, 16, Math.sin(t / 900) * .07);
    }
  });
  onLeave(() => map.destroy());
  fit(); map.resized(fit);
  const [index, base, volga] = await Promise.all([indexP, mapP, lineOf('volga')]);
  scene.map = base; demo = volga;
  scene.cities = index.rivers.volga.cities.filter(c => c.pop > 400000).map(c => ({ ...c, name: c.ru }));
  map.redraw();
}
const howto = () => h('section', { class: 'how' },
  h('h2', null, 'Как он плывёт'),
  h('p', null, 'Русла настоящие, из OpenStreetMap. Из Москвы-реки кораблик попадает в Оку, из Оки в Волгу и так до Каспия. Где он сейчас, считается по времени запуска и средней скорости течения'),
  h('p', null, 'Сервера нет: кораблик целиком записан в ссылке, поэтому у всех, кто её откроет, он окажется в одном и том же месте'));

// ---------- запуск ----------
async function compose() {
  reset('page');
  const index = await indexP;
  const state = { river: null, city: null };
  const riverSel = h('select', { id: 'river' }, h('option', { value: '' }, 'Выберите реку'),
    Object.entries(index.rivers).map(([id, r]) => h('option', { value: id }, `${r.ru} — ${upTo(plan0(index, id))}`)));
  const citySel = h('select', { id: 'city', disabled: true }, h('option', { value: '' }, 'Сначала реку'));
  const near = h('p', { class: 'hint', role: 'status' }, 'Место определяется только по кнопке и никуда не отправляется');
  const { box, canvas } = mapBox('Карта выбранной реки');
  box.classList.add('mini'); box.hidden = true;
  const preview = h('p', { class: 'eta' });
  const scene = { map: null, routes: [], cities: [] };
  let route = null, map = null, at = null;
  const ensureMap = async () => {
    if (map) return;
    box.hidden = false;
    map = mountMap(canvas, { base: (c, v) => drawMap(c, v, scene), top: (c, v, t) => { if (at) { const x = v.x(at.lon), y = v.y(at.lat); ripples(c, x, y, 13, t); drawBoat(c, x, y, 13); } } });
    map.resized(() => route && map.view.fit(boxOf(scene.routes), 30));
    onLeave(() => map.destroy());
    scene.map = await mapP; map.redraw();
  };
  const next = h('button', { class: 'btn', type: 'button', disabled: true, onclick: () => fold(state, index) }, 'Дальше: сложить');

  async function pick(riverId, cityIdx) {
    state.river = riverId || null; state.city = null; next.disabled = true; preview.textContent = '';
    if (!riverId) { citySel.disabled = true; return; }
    const r = index.rivers[riverId];
    const cities = r.cities.filter(c => r.into || r.len - c.km > 3);
    citySel.replaceChildren(h('option', { value: '' }, 'Выберите город'), ...cities.map((c, i) => h('option', { value: i }, c.ru)));
    citySel.disabled = false;
    if (cityIdx != null) citySel.value = cityIdx;
    state.city = cities[citySel.value === '' ? -1 : +citySel.value] || null;
    await ensureMap();
    const boat = { river: riverId, km: state.city ? state.city.km : 0, start: Date.now() };
    const plan = planOf(index, boat);
    const ls = await Promise.all(plan.legs.map(l => lineOf(l.river)));
    if (state.river !== riverId) return;
    route = plan; scene.routes = pieces(plan, ls).all;
    scene.cities = state.city ? [{ ...state.city, name: state.city.ru, main: 1 }] : [];
    scene.cities.push(...plan.events.filter(e => e.type === 'city' && e.pop > 300000).map(e => ({ ...cityAt(index, e), name: e.ru })));
    at = state.city ? pointAt(ls[0], state.city.km) : null;
    map.view.fit(boxOf(scene.routes), 30); map.redraw();
    if (state.city) {
      const end = plan.events.at(-1);
      preview.textContent = `${km(plan.total)} ${upTo(end.ru)}. Плыть ${span(plan.end - boat.start)}, до ${day(plan.end)}`;
      next.disabled = false;
    }
  }
  riverSel.addEventListener('change', () => pick(riverSel.value));
  citySel.addEventListener('change', () => pick(riverSel.value, citySel.value));

  const locate = h('button', { class: 'btn ghost', type: 'button', onclick: () => {
    if (!navigator.geolocation) { near.textContent = 'Браузер не умеет определять место, выберите из списка'; return; }
    near.textContent = 'Ищу ближайшую реку…';
    navigator.geolocation.getCurrentPosition(pos => {
      const me = [pos.coords.longitude, pos.coords.latitude];
      let best = null;
      for (const [id, r] of Object.entries(index.rivers)) r.cities.filter(c => r.into || r.len - c.km > 3).forEach((c, i) => { const d = km2(me, [c.lon, c.lat]); if (!best || d < best.d) best = { id, i, d, c, r }; });
      near.textContent = `Ближе всего ${best.c.ru}, река ${best.r.ru}: ${km(best.d)} от вас` + (best.d > 150 ? '. Далековато, но пустить всё равно можно' : '');
      riverSel.value = best.id; pick(best.id, best.i);
    }, () => { near.textContent = 'Место не получилось определить, выберите из списка'; }, { timeout: 10000, maximumAge: 600000 });
  } }, 'Найти ближайшую');

  $app.append(h('div', { class: 'column' },
    h('a', { class: 'back', href: '#' }, '← На главную'),
    h('h1', null, 'Откуда пускаем?'),
    locate, near,
    h('label', { for: 'river' }, 'Река'), riverSel,
    h('label', { for: 'city' }, 'Город'), citySel,
    box, preview, next), footer());
}
const plan0 = (index, id) => { let r = index.rivers[id]; while (r.into) r = index.rivers[r.into]; return r.end; };
const cityAt = (index, e) => index.rivers[e.river].cities.find(c => c.ru === e.ru);

const SVG = 'http://www.w3.org/2000/svg';
function paper(step) {
  const P = [
    ['M40 20H200V180H40Z', 'M40 100H200'],
    ['M40 100H200V180H40Z', 'M120 100V180'],
    ['M120 45L200 135V170H40V135Z', 'M40 135H200M120 45V135'],
    ['M120 40L190 140L120 180L50 140Z', 'M50 140H190M120 40V180'],
    ['M20 120L75 130L120 45L165 130L220 120L180 175H60Z', 'M75 130H165M120 45V175']
  ][step];
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 240 200'); s.setAttribute('class', 'paper'); s.setAttribute('aria-hidden', 'true');
  P.forEach((d, i) => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); p.setAttribute('class', i ? 'crease' : 'sheetp'); s.append(p); });
  return s;
}
const FOLDS = ['Сложите лист пополам', 'Загните углы к середине', 'Сложите в квадрат', 'Потяните за уголки', 'Готов! Осталось написать записку'];

function fold(state, index) {
  reset('page');
  let step = 0;
  const stage = h('div', { class: 'foldstage' }), label = h('p', { class: 'foldlabel', role: 'status' });
  const btn = h('button', { class: 'btn', type: 'button', onclick: () => { if (step === 4) return letter(state, index); step++; draw(); } });
  const draw = () => { stage.replaceChildren(paper(step)); label.textContent = FOLDS[step]; btn.textContent = step === 4 ? 'Написать записку' : 'Сложить'; };
  draw();
  $app.append(h('div', { class: 'column center' }, h('h1', null, 'Складываем'), stage, label, btn,
    h('button', { class: 'link', type: 'button', onclick: () => letter(state, index) }, 'Пропустить')));
}

function letter(state, index) {
  reset('page');
  const note = h('textarea', { id: 'note', maxlength: NOTE_MAX, rows: 5, placeholder: 'Привет тому, кто найдёт' });
  const name = h('input', { id: 'name', maxlength: NAME_MAX, autocomplete: 'off', placeholder: 'Можно не подписывать' });
  const left = h('span', null, String(NOTE_MAX));
  note.addEventListener('input', () => left.textContent = NOTE_MAX - note.value.length);
  $app.append(h('form', { class: 'column', onsubmit: e => {
    e.preventDefault();
    const boat = { river: state.river, km: state.city.km, start: Date.now(), name: clean(name.value, NAME_MAX), note: clean(note.value, NOTE_MAX) };
    const code = encodeBoat(boat); store.add(code); location.hash = 'k=' + code + '&new';
  } },
    h('h1', null, 'Записка'),
    h('label', { for: 'note' }, 'Что написать'), note, h('p', { class: 'hint' }, 'Осталось знаков: ', left),
    h('label', { for: 'name' }, 'Подпись'), name,
    h('p', { class: 'warn' }, 'Записку прочтёт любой, у кого есть ссылка. Не пишите адрес, телефон и чужие тайны. Изменить или выловить кораблик после запуска нельзя'),
    h('p', { class: 'hint' }, `${state.city.ru}, ${index.rivers[state.river].ru}`),
    h('button', { class: 'btn', type: 'submit' }, 'Пустить на воду')));
}

// ---------- мои ----------
async function mine() {
  reset('page');
  const index = await indexP;
  const items = store.list().map(code => {
    const b = decodeBoat(index, code); if (!b) return null;
    const plan = planOf(index, b), pos = positionAt(plan, b, Date.now());
    return h('li', null, h('a', { href: '#k=' + code },
      h('b', null, `${startCity(index, b).ru}, ${day(b.start)}`),
      h('span', null, pos.state === 'arrived' ? 'Доплыл' : `Плывёт ${CASES[pos.river][0]}, ${Math.floor(pos.done * 100)}%`),
      b.note && h('i', null, b.note)));
  });
  $app.append(h('div', { class: 'column' }, h('a', { class: 'back', href: '#' }, '← На главную'), h('h1', null, 'Мои кораблики'),
    h('p', { class: 'hint' }, 'Список хранится только в этом браузере. Сами ссылки сохраните где-нибудь ещё'),
    h('ul', { class: 'mine' }, items), h('a', { class: 'btn', href: '#new' }, 'Сложить ещё один'), adBlock()), footer());
}

// ---------- страница кораблика ----------
async function boatPage(code, isNew) {
  reset('boat');
  const index = await indexP;
  const boat = decodeBoat(index, code);
  if (!boat) {
    document.body.className = 'page';
    $app.append(h('div', { class: 'column' }, h('h1', null, 'Кораблик не нашёлся'), h('p', null, 'Ссылка обрезана или повреждена. Попросите прислать её целиком'), h('a', { class: 'btn', href: '#new' }, 'Пустить свой')), footer());
    return;
  }
  const plan = planOf(index, boat), from = startCity(index, boat);
  const own = store.list().includes(code);
  const url = SITE + '#k=' + code;
  const [base, ...ls] = await Promise.all([mapP, ...plan.legs.map(l => lineOf(l.river))]);
  const lineByRiver = Object.fromEntries(plan.legs.map((l, i) => [l.river, ls[i]]));

  let ahead = null; // null — настоящее время, иначе момент прогноза
  const timeNow = () => ahead ?? Date.now();
  const where = pos => pointAt(lineByRiver[pos.river], pos.km);
  const scene = { map: base, routes: [], passed: [], cities: [] };
  const fillScene = pos => {
    const p = pieces(plan, ls, pos);
    scene.routes = p.all; scene.passed = p.passed;
    scene.cities = plan.events.filter(e => e.type === 'city').map(e => ({ ...cityAt(index, e), name: e.ru, done: e.t <= timeNow(), main: e.ru === from.ru }));
    scene.cities.push({ ...from, name: from.ru, main: 1, done: true });
  };

  const { box, canvas } = mapBox('Карта пути кораблика');
  const badge = h('div', { class: 'badge', hidden: true }, 'Прогноз. Сейчас кораблик не здесь');
  let near = false;
  const map = mountMap(canvas, {
    base: (c, v) => drawMap(c, v, scene),
    top: (c, v, t) => {
      const pos = positionAt(plan, boat, timeNow()), p = where(pos), x = v.x(p.lon), y = v.y(p.lat);
      shade(c, v, p.lon, p.lat, timeNow());
      const s = near ? 24 : 15;
      ripples(c, x, y, s, t);
      c.globalAlpha = ahead ? .6 : 1; drawBoat(c, x, y + (pos.state === 'arrived' ? 0 : Math.sin(t / 600) * 1.6), s, Math.sin(t / 850) * .08); c.globalAlpha = 1;
    }
  });
  onLeave(() => map.destroy());
  const fitAll = () => map.view.fit(boxOf(scene.routes), 34, 46);
  const fitNear = () => { const p = where(positionAt(plan, boat, timeNow())); map.view.center(p.lon, p.lat, .55); };
  const toggle = h('button', { type: 'button', class: 'wide', onclick: () => {
    near = !near; toggle.textContent = near ? 'Весь путь' : 'Крупно';
    map.release(); near ? fitNear() : fitAll(); map.redraw();
  } }, 'Крупно');
  box.append(badge, zoomButtons(map, toggle));

  const head = h('h1'), sub = h('p', { class: 'status' }), bar = h('i'), barText = h('p', { class: 'hint' });
  const facts = h('dl', { class: 'facts' }), list = h('ol', { class: 'way' }), night = h('p', { class: 'hint' });
  const fact = (k, v, note) => [h('dt', null, k), h('dd', null, v, note && h('small', null, note))];
  let lastKey = '';
  function refresh(force) {
    const now = timeNow(), pos = positionAt(plan, boat, now), end = plan.events.at(-1);
    const cities = plan.events.filter(e => e.type === 'city');
    const passed = cities.filter(e => e.t <= now), next = plan.events.find(e => e.t > now && e.type !== 'join'), join = plan.events.find(e => e.t > now && e.type === 'join');
    const last = passed.at(-1);
    head.textContent = pos.state === 'arrived' ? `Доплыл ${upTo(end.ru)}` : `${ahead ? 'Будет плыть' : 'Плывёт'} ${CASES[pos.river][0]}`;
    sub.textContent = pos.state === 'arrived' ? `${day(plan.end)}, ${num(plan.total)} км от города ${from.ru}`
      : last && last.river === pos.river ? `${km(Math.max(0, pos.dist - last.dist))} ниже города ${last.ru}`
      : last ? `Позади город ${last.ru}` : pos.dist < 0.1 ? `Только что отчалил, город ${from.ru}` : `${km(pos.dist)} от города ${from.ru}`;
    bar.style.width = (pos.done * 100).toFixed(2) + '%';
    barText.textContent = `${km(pos.dist)} из ${km(plan.total)} · скорость расчётная, ${index.rivers[pos.river].speed.toLocaleString('ru-RU')} км/ч`;
    facts.replaceChildren(...[
      pos.state !== 'arrived' && next?.type === 'city' && fact('Следующий город', next.ru, `через ${span(next.t - now)}, ${when(next.t)}`),
      join && fact('Впадёт ' + CASES[join.into][1], when(join.t), `через ${span(join.t - now)}`),
      fact(pos.state === 'arrived' ? 'Конец пути' : 'Финиш', end.ru, pos.state === 'arrived' ? when(plan.end) : `через ${span(plan.end - now)}, ${day(plan.end)}`),
      fact('В пути', span(Math.min(now, plan.end) - boat.start), `пущен ${when(boat.start)}`)
    ].filter(Boolean).flat());
    const key = passed.length + ':' + pos.leg + pos.state;
    if (force || key !== lastKey) {
      lastKey = key; fillScene(pos);
      list.replaceChildren(...plan.events.filter(e => e.type !== 'join' || true).map(e => h('li', { class: e.t <= now ? 'done' : e === next ? 'next' : '' },
        h('span', null, e.type === 'join' ? `Впадение ${CASES[e.into][1]}` : e.ru), h('time', null, when(e.t)))));
      list.prepend(h('li', { class: 'done' }, h('span', null, `${from.ru}, запуск`), h('time', null, when(boat.start))));
    } else if (pos.state === 'sailing') scene.passed = pieces(plan, ls, pos).passed;
    if (near) fitNear();
    map.redraw();
    const p = where(pos);
    night.textContent = shadeText(p, now);
  }

  const slider = h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Заглянуть вперёд по времени' });
  const sliderText = h('p', { class: 'hint' }, 'Потяните, чтобы увидеть, где он будет');
  const back = h('button', { class: 'btn ghost', type: 'button', hidden: true, onclick: () => setAhead(0) }, 'Вернуться в настоящее');
  function setAhead(part) {
    const start = Math.max(boat.start, Date.now());
    ahead = part > 0 ? start + (plan.end - start) * part : null;
    slider.value = part * 1000;
    badge.hidden = back.hidden = !ahead;
    document.body.classList.toggle('ahead', !!ahead);
    sliderText.textContent = ahead ? `Прогноз на ${when(ahead)}` : 'Потяните, чтобы увидеть, где он будет';
    refresh();
  }
  slider.addEventListener('input', () => setAhead(slider.value / 1000));

  const said = h('p', { class: 'hint', role: 'status' });
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); said.textContent = 'Ссылка скопирована'; }
    catch { said.textContent = 'Скопируйте ссылку из адресной строки'; }
  };
  const share = () => navigator.share ? navigator.share({ title: 'Мой бумажный кораблик', text: `Плывёт ${CASES[boat.river][0]} из города ${from.ru}. Внутри записка`, url }).catch(() => {}) : copy();
  const card = h('button', { class: 'btn ghost', type: 'button', onclick: async () => {
    card.disabled = true;
    const now = Date.now(), pos = positionAt(plan, boat, now), p = where(pos), pc = pieces(plan, ls, pos), end = plan.events.at(-1);
    const cities = [{ ...from, name: from.ru, main: 1, done: true }, ...plan.events.filter(e => e.type === 'city' && e.pop > 250000).map(e => ({ ...cityAt(index, e), name: e.ru, done: e.t <= now }))];
    const blob = await makeCard({
      scene: { map: base, routes: pc.all, passed: pc.passed, cities }, box: boxOf(pc.all), at: [p.lon, p.lat],
      title: pos.state === 'arrived' ? `Кораблик доплыл ${upTo(end.ru)}` : `Кораблик плывёт ${CASES[pos.river][0]}`,
      sub: `${from.ru}, ${day(boat.start)} · ${num(pos.dist)} из ${num(plan.total)} км · скорость расчётная`, note: boat.note, name: boat.name, logo
    });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'korablik.png' });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    said.textContent = 'Открытка сохранена в загрузки'; card.disabled = false;
  } }, 'Скачать открытку');
  const calendar = () => {
    const ics = t => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, '');
    const next = plan.events.find(e => e.type === 'city' && e.t > Date.now());
    const items = [next && [next.t, `Кораблик проходит город ${next.ru}`], [plan.end, `Кораблик доплыл ${upTo(plan.events.at(-1).ru)}`]].filter(Boolean);
    const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//korablik//RU', ...items.flatMap(([t, s], i) => ['BEGIN:VEVENT', `UID:${boat.start}-${i}@korablik`, `DTSTAMP:${ics(Date.now())}`, `DTSTART:${ics(t)}`, `DTEND:${ics(t + 18e5)}`, `SUMMARY:${s}`, `DESCRIPTION:${url}`, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: 'korablik.ics' });
    document.body.append(a); a.click(); a.remove();
  };

  const letterEl = boat.note && h('figure', { class: 'letter' }, h('blockquote', null, boat.note), boat.name && h('figcaption', null, '— ' + boat.name));
  const panel = h('div', { class: 'panel' },
    isNew && h('p', { class: 'launched', role: 'status' }, 'Кораблик на воде! Сохраните ссылку: другой копии нет'),
    !own && h('p', { class: 'launched' }, 'Вам показали чужой кораблик. Записку написал тот, кто его пустил'),
    head, sub, night, h('div', { class: 'bar' }, bar), barText,
    letterEl,
    h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: share }, 'Поделиться'), h('button', { class: 'btn ghost', type: 'button', onclick: copy }, 'Копировать ссылку'), card,
      Date.now() < plan.end && h('button', { class: 'btn ghost', type: 'button', onclick: calendar }, 'Напомнить в календаре')),
    said,
    !own && h('a', { class: 'btn', href: '#new' }, 'Пустить свой кораблик'),
    facts, adBlock(),
    Date.now() < plan.end && h('section', { class: 'future' }, h('h2', null, 'Заглянуть вперёд'), slider, sliderText, back),
    h('section', null, h('h2', null, 'Путь'), list, h('p', { class: 'hint' }, 'Время у городов расчётное, в вашем часовом поясе')),
    own && h('a', { class: 'btn', href: '#new' }, 'Пустить ещё один'),
    h('a', { class: 'back', href: '#' }, '← На главную'), footer());
  $app.append(box, panel);
  refresh(true);
  fitAll(); map.resized(() => near ? fitNear() : fitAll()); map.redraw();
  const timer = setInterval(() => { if (!ahead) refresh(); }, 20000);
  onLeave(() => clearInterval(timer));
}
function shadeText(p, now) {
  const alt = sunAltitude(p.lon, p.lat, now), rising = sunAltitude(p.lon, p.lat, now + 6e5) > alt;
  return `Там сейчас ${alt < -8 ? 'ночь' : alt < 4 ? (rising ? 'рассвет' : 'сумерки') : 'светло'}`;
}

// ---------- переходы ----------
function router() {
  const hash = location.hash.slice(1);
  const run = hash.startsWith('k=') ? () => boatPage(hash.slice(2).split('&')[0], hash.endsWith('&new')) : hash === 'new' ? compose : hash === 'my' ? mine : home;
  run().catch(e => {
    console.error(e);
    $app.replaceChildren(h('div', { class: 'column' }, h('h1', null, 'Не загрузилось'), h('p', null, 'Проверьте интернет и обновите страницу')));
  });
}
if (AD) document.querySelectorAll('[data-ad]').forEach(el => { el.hidden = false; el.querySelector('[data-adlink]').href = adUrl; });
addEventListener('hashchange', router);
router();
