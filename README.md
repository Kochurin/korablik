# Кораблик

Бумажный кораблик с запиской плывёт по настоящей реке к морю, дни и недели в настоящем времени

**[Попробовать](https://kochurin.github.io/korablik/)**

[![SkyrimVPN, 3 дня бесплатно в Telegram, кнопка «Попробовать». Реклама](docs/skyrimvpn.png)](https://t.me/SkyrimVPN_bot?start=korablik)

![Первый экран, страница кораблика и прогноз пути](docs/screens.jpg)

## Что внутри

- 30 рек с настоящими руслами: Волга, Ока, Москва-река, Кама, Дон, Обь, Енисей, Лена, Амур, Дунай, Рейн, Миссисипи и другие
- Притоки впадают в главную реку, так что из Москвы кораблик идёт через Оку и Волгу в Каспий
- Сервера нет. Река, место, время запуска, подпись и записка записаны в самой ссылке, после `#`, поэтому у всех кораблик в одном и том же месте
- Где он сейчас, какие города прошёл, когда следующий и когда море. Открытка, напоминание в календарь и отдельный просмотр пути вперёд
- Ночью карта темнеет по настоящему положению солнца там, где плывёт кораблик

## Честно о расчёте

Скорость у каждой реки своя, это прикидка средней скорости течения, а не измерения. Плотины, шлюзы, водохранилища, ветер и ледостав не учитываются. Русла упрощены

Записку прочтёт любой, у кого есть ссылка

## Запустить у себя

Нужны Node.js 22.5 или новее (тесты используют `node:sqlite`) и любой статический сервер

```
npm test
npm run build
python -m http.server 8803 --directory dist
```

Данные уже лежат в `public/data`. Пересобрать их из источников (нужны Python, `shapely`, `numpy`):

```
python tools/fetch.py
curl -Lo data-src/gn/cities1000.zip https://download.geonames.org/export/dump/cities1000.zip
python tools/build_data.py
python tools/build_map.py
```

Для карты нужны ещё файлы Natural Earth `ne_50m_land`, `ne_10m_land`, `ne_10m_lakes`, `ne_10m_lakes_europe` (GeoJSON) в `data-src/ne/`

## Встречи корабликов

В `worker/` лежит заготовка на Cloudflare Worker и D1: чужие записки показываются только после ручного одобрения, есть лимит частоты, фильтр ссылок, телефонов и брани, жалобы и удаление. Она не развёрнута, и сайт ничего о других людях не показывает

## Лицензии и источники

Код под [MIT](LICENSE). Русла © участники [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL. Суша и озёра [Natural Earth](https://www.naturalearthdata.com/). Города [GeoNames](https://www.geonames.org/), CC BY 4.0, названия из Wikidata. Подробно в [public/data/LICENSE.md](public/data/LICENSE.md). Шрифты Golos Text и Bad Script под SIL OFL

---

Реклама: проект сделали в [SkyrimVPN](https://t.me/SkyrimVPN_bot?start=korablik), 3 дня бесплатно в Telegram
