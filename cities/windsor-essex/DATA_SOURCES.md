# Data sources

Generated 2026-12-14 04:11 UTC by `npm run registry` from the registry files and a running server. Do not edit by hand; edit the registry.

**22 sources investigated.** 19 integrated with no credentials, 3 integrated but waiting for a key, 0 baked into the city, 0 verified but not integrated, 0 restricted by terms or access, 0 unavailable, 0 rejected. At generation time 19 adapters were healthy and 0 were failing.

Classes: *live*, *near-real-time*, *scheduled*, *historical*, *static*, *simulated*. "Age" is how old the newest observation was when we last heard from the source. Full fields (endpoints, limits, licenses, caveats) are in the registry files and in the app under data sources.

## Waiting for a key

| Source | What it adds | To activate |
|---|---|---|
| Birds | JSON | EBIRD_API_KEY |
| AIS Stream | AIS position and static messages over websocket | AISSTREAM_API_KEY (free at aisstream.io) |
| AISHub data exchange | Latest vessel positions JSON | AISHUB_USERNAME (run and share an AIS receiver) |

## Integrated (19)

| Source | Provider | Class | State | Age | Response | License | Known limitations |
|---|---|---|---|---|---|---|---|
| [Live aircraft positions (adsb.fi, fallback adsb.lol)](https://github.com/adsbfi/opendata) | adsb.fi / adsb.lol | live | ok | 0 s | 187 ms | adsb.fi: personal, non-commercial use, must cite and link a… | PIA, LADD, military, government, police, medical and unowned rotorcraft are withheld. Private aircraft carry a salted id and no registratio… |
| [What's on in Windsor-Essex](https://docs.theeventscalendar.com/apis/rest-api/) | Tourism Windsor Essex Pelee Island | scheduled | ok | 4 d | 1910 ms | Website content; terms not read yet, read before going publ… | Pins only for venues in the adapter's table (positions from OpenStreetMap); other venues are listed by name. Only what the tourism office l… |
| [Earthquakes](https://earthquake.usgs.gov/fdsnws/event/1/) | USGS | live | ok | – | 0.29 s | US Government work, public domain | Small events can appear hours later, after review. |
| [Air Quality Health Index](https://api.weather.gc.ca/) | Environment and Climate Change Canada | live | ok | 58 min | – | Environment and Climate Change Canada Data Servers End-use … | Only Windsor has stations; nothing for the county outside the city. |
| [Wildlife seen in the last 48 h](https://api.inaturalist.org/v2/docs/) | iNaturalist | near-real-time | ok | 6 h | 0.69 to 1.2 s | per observation, mostly CC BY-NC | People excluded by taxon. Positions rounded to 100 m, obscured ones to 0.1 degree and kept obscured. No observer names; photos only when CC… |
| [Border wait times into Canada](https://www.cbsa-asfc.gc.ca/bwt-taf/menu-eng.html) | Canada Border Services Agency | near-real-time | ok | 56 min | 82 ms | Government of Canada website terms (not read in this test; … | Canada-bound only: CBSA leaves the U.S.-bound columns empty. Times are estimates posted by officers. |
| [Border wait times into the U.S.](https://bwt.cbp.gov/) | U.S. Customs and Border Protection | near-real-time | ok | 71 min | 163 ms | U.S. government work, public domain | U.S.-bound only. Markers sit on the Windsor side, since the U.S. plazas are off the map. Times are estimates posted by officers. |
| [Highway construction, closures and collisions](https://511on.ca/developers/doc) | Ontario Ministry of Transportation (Ont… | live | ok | 30 d | 153 ms | Ontario 511 developer terms: not read yet; read before goin… | MTO highways only; city and county road works are not in it. Many entries repeat one work zone lane by lane. |
| [Ontario 511 traffic cameras](https://511on.ca/developers/doc) | Ontario Ministry of Transportation (Ont… | live | ok | 0 s | – | Ontario 511 developer terms: not read yet; read before goin… | Some cameras have no enabled view at times. |
| [Asteroid close approaches](https://ssd-api.jpl.nasa.gov/doc/cad.html) | NASA JPL CNEOS | scheduled | ok | 88 min | 0.36 to 0.64 s | US Government work, public domain | Sizes are a range inferred from brightness. |
| [Moon, planets, meteor showers, eclipses](https://www.imo.net/) | Computed (Meeus; JPL approximate elemen… | scheduled | ok | 0 s | – | own computation | Moon 0.02 degree, planets a few arcminutes; planet magnitudes rough. |
| [Satellites overhead and ISS/Tiangong/Hubble passes](https://celestrak.org/NORAD/documentation/gp-data-formats.php) | CelesTrak + local SGP4 | live | ok | 0 s | 0.46 to 3.8 s | free, credit CelesTrak (as commonly published by the provid… | Basis is estimated. Near-Earth orbits only. Elements refreshed every 6 h (limit 1 per 2 h). Reboosts shift passes by seconds to minutes unt… |
| [Transit Windsor buses](https://www.citywindsor.ca/residents/transitwindsor) | Transit Windsor | live | ok | 30 s | 51 ms | City of Windsor open data terms (not read in this test; rea… | The feed is served by the city's vendor host, mapstrat.com. |
| [VIA Rail trains and Windsor station](https://www.viarail.ca/en/plan/train-status) | VIA Rail Canada | live | ok | 0 s | 67 ms | No published terms: this is the unpublished data behind VIA… | Unofficial and undocumented, so it can change or stop without notice. Positions come about once a minute. |
| [Open Waters AIS](https://openwaters.io/api/ais/) | Open Waters | live | ok | 27 s | 433 ms | Free personal use, beta, no SLA. Volunteer-receiver data CC… | Depends on volunteer receivers near the harbor; one station supplies most positions. Aids to navigation and base stations are dropped. Boat… |
| [Creek and river levels](https://api.weather.gc.ca/) | Environment and Climate Change Canada | live | ok | 16 min | 58 ms | Environment and Climate Change Canada Data Servers End-use … | Levels are above each station's own datum, so they cannot be compared between creeks. Data are provisional. Some stations report level only. |
| [Detroit River level](https://api.tidesandcurrents.noaa.gov/api/prod/) | NOAA CO-OPS | live | ok | 11 min | 131 ms | U.S. government work, public domain | The gauge is on the Detroit bank. Readings are provisional until NOAA verifies them. |
| [Current weather at the city's centre](https://open-meteo.com/en/docs) | Open-Meteo | near-real-time | ok | 8 min | – | CC BY 4.0, non-commercial free tier | A weather model, not a station: readings are marked estimated. A city with its own weather service replaces this feed with one of the same … |
| [Weather warnings](https://api.weather.gc.ca/) | Environment and Climate Change Canada | live | ok | – | 274 ms | Environment and Climate Change Canada Data Servers End-use … | Public forecast regions only, no marine warnings for Lake Erie. |
