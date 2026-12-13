"""Data that could not be fetched by script, transcribed once and checked by eye."""
import re

# ISTAT, "Popolazione residente dei comuni. Censimenti dal 1861 al 1991", table 3, p. 351 (1991 boundaries).
# Read from the page image, because the PDF's OCR layer is wrong in places (Montemignaio 1911: OCR 1161, page 1761).
CENSUS_YEARS = [1861, 1871, 1881, 1901, 1911, 1921, 1931, 1936, 1951, 1961, 1971, 1981, 1991]
CENSUS = {
    51004: [5439, 5884, 6296, 7445, 8016, 9041, 10037, 10214, 10185, 9862, 10313, 10663, 10969],
    51006: [2488, 2772, 2817, 3266, 3510, 3695, 3684, 3771, 3696, 3169, 3228, 4013, 4344],
    51008: [3182, 3495, 3590, 4223, 4691, 4721, 5027, 5003, 4718, 3783, 3412, 3259, 3343],
    51010: [5969, 5999, 5815, 7097, 7209, 7305, 7424, 7125, 6477, 4494, 3344, 3043, 2859],
    51014: [1170, 1255, 1319, 1723, 1731, 1792, 1658, 1627, 1570, 961, 841, 806, 817],
    51015: [2529, 2718, 2843, 3382, 3746, 3795, 3939, 4048, 4018, 3103, 2424, 2292, 2223],
    51023: [1002, 1254, 1379, 1554, 1761, 1774, 2006, 2035, 1825, 1171, 599, 514, 532],
    51027: [1826, 1972, 1905, 2227, 2261, 2304, 2316, 2307, 2029, 1422, 966, 818, 804],
    51031: [6177, 6578, 6832, 7973, 8446, 8604, 9341, 9235, 9043, 7002, 5975, 5713, 5601],
    # Pratovecchio + Stia, merged into one comune in 2014
    51041: [a + b for a, b in zip(
        [4972, 5125, 5318, 5733, 6141, 6497, 5544, 5695, 5195, 4025, 3218, 3028, 3068],
        [3196, 3361, 3564, 3915, 4077, 4119, 5309, 5279, 4522, 3550, 3109, 3030, 3017])],
    51037: [3242, 3839, 4007, 4751, 4794, 5007, 4892, 5015, 5199, 4256, 3941, 4048, 4442],
    51038: [2513, 2741, 2692, 2932, 3061, 3184, 3013, 2984, 2687, 1961, 1370, 1279, 1237],
}

# Wonders. Rule: a monument in Wikidata located in one of the 12 comuni, with 3+ sitelinks (settlements, stations and
# war-crime sites excluded). Columns: name, comune, lon, lat, sitelinks, icon, blurb (blurbs are hand-written).
WONDERS = [
    ("Santuario della Verna", 51015, 11.93077, 43.70729, 8, "monastery", "The Franciscan sanctuary on Monte Penna where, by tradition, St Francis received the stigmata in 1224."),
    ("Museo Archeologico del Casentino", 51004, 11.818175, 43.694189, 6, "museum", "Bibbiena's archaeological museum, with finds from the Etruscan votive site at the Lago degli Idoli on Monte Falterona."),
    ("Santuario di Santa Maria del Sasso", 51004, 11.829475, 43.700214, 5, "church", "A Renaissance sanctuary just outside Bibbiena, built around a rock and long in the care of the Dominicans."),
    ("Castello dei Conti Guidi", 51031, 11.767144, 43.722397, 4, "castle", "The castle of the Guidi counts that crowns Poppi, home to the Rilliana library and its manuscripts."),
    ("Pieve di San Pietro a Romena", 51041, 11.716361, 43.774333, 3, "church", "A 12th-century Romanesque parish church below the ruined castle of Romena."),
    ("Castello di Porciano", 51041, 11.699163, 43.809687, 3, "castle", "A Guidi tower-house above Stia, near the head of the Arno valley."),
    ("Castello di Montemignaio", 51023, 11.6297, 43.7431, 3, "castle", "The remains of the medieval castle above the village of Montemignaio."),
    ("Monastero di Camaldoli", 51031, 11.820589, 43.793489, 3, "monastery", "The mother house of the Camaldolese monks, founded by St Romuald in the early 11th century and for centuries keeper of the forests."),
    ("Madonna del Morbo", 51031, 11.76593, 43.72288, 3, "church", "The domed oratory in Poppi dedicated to the Madonna who protects from the plague (morbo)."),
    ("Santi Margherita e Matteo", 51027, 11.74908, 43.67703, 3, "church", "The parish church of Ortignano."),
]

# Added by hand: the creator of this map, listed first in Bibbiena. Not from Wikidata, so it has no sitelink count.
CREATOR = (51004, dict(n="Luca Rampini", o="creator of this map, PhD in AI", creator=True))


def people(path):
    """Wikidata people born in the area, from a results table saved off query.wikidata.org."""
    out = {}
    for line in open(path, encoding="utf8"):
        m = re.match(r'.*?(Q\d+)\|([^|]+)\|0(\d{5})\|(\d+)\|(-?\d*)\|(-?\d*)\|(.*)$', line.strip())
        if m and int(m[4]) >= 3:
            out.setdefault(int(m[3]), []).append(dict(q=m[1], n=m[2], s=int(m[4]), b=m[5], d=m[6], o=m[7].split('/')[0]))
    return out
