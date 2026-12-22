# Кораблик

Бумажный кораблик с запиской плывёт по настоящей реке. Статический сайт, репозиторий `Kochurin/korablik`, живой адрес https://kochurin.github.io/korablik/ . Общие правила семи проектов: `../sem-proektov/ОБЩЕЕ.md`, факты о VPN только из `../ads/SKYRIMVPN.md`

## Решения
- Русла из OpenStreetMap (отношения waterway через api.openstreetmap.org), не HydroRIVERS: лицензия HydroSHEDS не даёт раздавать данные отдельным продуктом и требует своего соглашения с пользователем. Overpass 22.12 не отвечал
- Данные под ODbL, источник указан в подвале и в `public/data/LICENSE.md`
- Кораблик целиком в ссылке: `#k=1.река.сотни_метров.секунды36.base64(имя\nзаписка)`. Формат не ломать: старые ссылки живут неделями. Пересборка русел сдвигает положение уже пущенных, поэтому данные пересобирать только по делу
- Скорости в `tools/rivers.py` — прикидки, везде называть «расчётная»
- Реклама: `src/config.js` (`AD`), метка бота `korablik`, с `?s=own` станет `korablik_own`
- Точные координаты человека никуда не уходят: запуск всегда из города

## Команды
- `npm test` — маршруты и worker; `npm run build` — в `dist/`
- Выкладка: push в `main`, GitHub Actions (`.github/workflows/pages.yml`)
- Просмотр: запись `korablik` в `../.claude/launch.json` (порт 8803)
- `python tools/e2e.py [адрес]` — живой путь в чистых профилях, 375 px и компьютер (нужен Playwright)
- `python tools/pictures.py` — og-картинка, баннер, снимки README
- Данные: `tools/fetch.py` → `tools/build_data.py` (минута) → `tools/build_map.py`
- Worker локально: `cd worker && npx wrangler d1 execute korablik --local --file=schema.sql && npx wrangler dev --local --var SALT:x --var ADMIN_TOKEN:y`

## Не сделано
- Worker не развёрнут, бота нет: только после отдельного «да» владельца. Сайт про встречи молчит
- Английской версии нет, без неё не идти на Hacker News и Reddit
- Версии без рекламы для Хабра и DTF нет, решает владелец

## Скиллы проекта
- `ui-ux-pro-max` — правки интерфейса
- `humanizer-ru` — любой русский текст; точку в конце абзацев, заголовков и пунктов не ставить
- `marketing-plan`, `launch`, `copywriting` — план в `zapusk/ПЛАН.md`
- `run` / Playwright через `tools/e2e.py` — проверка
