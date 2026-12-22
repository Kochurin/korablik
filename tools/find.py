from overpass import ask
n="Волга|Ока|Москва|Клязьма|Кама|Вятка|Белая|Дон|Воронеж|Кубань|Урал|Нева|Волхов|Северная Двина|Сухона|Обь|Иртыш|Тобол|Тура|Исеть|Миасс|Томь|Енисей|Ангара|Лена|Амур|Дунай|Рейн|Темза|Миссисипи|Вычегда|Сура|Чусовая"
d=ask('find',f'[out:json][timeout:250];(relation["type"="waterway"]["name:ru"~"^({n})$"];relation["type"="waterway"]["name"~"^({n})$"];);out tags;')
for e in d['elements']:
    t=e['tags'];print(e['id'],t.get('name'),'|',t.get('name:ru'),'|',t.get('wikidata'),t.get('distance') or t.get('length'),'|',t.get('destination'),t.get('waterway'),t.get('wikipedia'))
