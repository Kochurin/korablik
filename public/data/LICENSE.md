# Data sources and licenses

- `rivers/*.json`, river lines in `map.json`, river lengths in `index.json`: derived from **OpenStreetMap**, © OpenStreetMap contributors, available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). This derived database is offered under the same ODbL 1.0. See https://www.openstreetmap.org/copyright
- Land and lakes in `map.json`: **Natural Earth**, public domain
- City coordinates and population in `index.json`: **GeoNames**, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), https://www.geonames.org/
- Russian city names: **Wikidata**, CC0

Changes made: waterway ways were joined into one line from source to mouth, gaps at lakes and reservoirs bridged, lines simplified, cities matched to the nearest point of the river. Flow speeds are rough assumptions of this project, not measurements
