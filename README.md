# Casentino as a strategy map

The real Casentino valley (province of Arezzo, Tuscany) drawn like a Civilization-style map. 12 comuni, 3,814 hexagonal tiles of 500 m, and only public data. Inspired by Andrej Karpathy's [usaciv](https://karpathy.ai/usaciv/); the code and data here were made from scratch.

**Live map: <https://crampaldo.github.io/casentino-civ/>**

## Open it

Use the live map above, or download the files and double-click `index.html`. There is nothing to install and no server to run.

## What is in it

- **Map:** terrain from satellite land cover and real elevation, with rivers, roads, the railway, the national park, and about 400 sites such as castles, churches, springs, vineyards and mountain huts.
- **31 lenses:** population, age, income, empty homes, forest, landslides, earthquakes and more.
- **12 comuni:** yields, districts, jobs, citizens, wonders, notable people, schools and dangers.
- **City View:** each comune's seat as a model you can turn, built from real building outlines on real slopes.
- **8 advisors and an Explorer:** charts and tables linked to the map.
- **Timeline:** population from 1861 to 2026.

The rules behind yields, terrain, districts and wonders are in the Almanac, inside the page.

## Which comuni

Bibbiena, Castel Focognano, Castel San Niccolò, Chitignano, Chiusi della Verna, Montemignaio, Ortignano Raggiolo, Poppi, Pratovecchio Stia and Talla, plus Capolona and Subbiano at the southern gate of the valley. Those two are sometimes counted with Arezzo instead. To leave them out, remove 06 and 37 from the code list in `pipeline/fetch.py` and their rows from `pipeline/manual.py` and the `SEAT` table in `pipeline/build.py`, then rebuild. The page also assumes 12 comuni in a few places in `js/`.

## Limits

- Residents per tile are an estimate: exact census-section counts, spread over mapped homes.
- Temperature and rain are modelled from 25 ERA5 points.
- Site counts depend on what volunteers have mapped in OpenStreetMap.
- Tourism figures leave out short lets. Income is before inflation.
- Sources cover different years. Each chart names its own.

## Files

| Path | What it is |
|---|---|
| `index.html`, `css/`, `js/` | The page. Plain JavaScript, no build step. |
| `data/` | Built data, loaded by the page. Do not edit by hand. |
| `pipeline/fetch.py` | Downloads and clips the raw sources. |
| `pipeline/build.py` | Puts everything on one hex grid and writes `data/`. |
| `pipeline/manual.py` | Data copied by hand: the 1861–1991 censuses and the wonders. |

## Rebuild the data

Use a cache folder outside OneDrive; it grows to about 900 MB.

```powershell
pip install -r pipeline/requirements.txt
```

```powershell
python pipeline/fetch.py C:\casentino-cache
```

```powershell
python pipeline/build.py C:\casentino-cache
```

`build.py` also needs `raw/wd_3.txt` in the cache. It lists people born in the area and is saved by hand from [query.wikidata.org](https://query.wikidata.org), because Wikidata asks scripts to send contact details. Each line is `Qid|name|ISTAT code|sitelinks|born|died|occupations`, for example `Q192488|Paolo Uccello|051041|59|1397|1475|painter`.

Some download links carry a year or a date, so they need updating when new releases come out.

## Sources and licences

The code is under the [MIT licence](LICENSE). It does not cover the files in `data/`, which are built from the sources below and keep their terms.

ISTAT, Ministry of Finance, Ministry of Education, Regione Toscana, ISPRA/SNPA, INGV, Copernicus ERA5 through Open-Meteo, ESA WorldCover, Terrain Tiles, OpenStreetMap and Wikidata. The full list is in the Almanac. OpenStreetMap data is under the [ODbL](https://www.openstreetmap.org/copyright), so keep the credit "© OpenStreetMap contributors" if you publish the map. Check each provider's terms before any commercial use.
