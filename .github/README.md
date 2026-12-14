# Living Windsor-Essex

**A miniature Windsor-Essex that runs on the region's real data.** Buses, trains, ships and planes move where they really are.
Border waits update at both bridges, the river and creeks rise with their gauges, and dusk falls when the sun sets over the Detroit River.

By [Anshul Karande](https://www.anshul.site). Built on [Living Boston](https://github.com/RealMithrandir/living-boston) by Philip Anderson,
and part of [Living World](https://world.pja.fyi), a globe of places other people have built.

![The Ambassador Bridge and the Windsor riverfront at dusk](../cities/windsor-essex/static/media/poster.jpg)

| | |
|---|---|
| ![The Gordie Howe International Bridge](../cities/windsor-essex/media/gordie-howe.jpg) | ![Caesars Windsor and the riverfront at dusk](../cities/windsor-essex/media/riverfront-dusk.jpg) |
| ![Downtown Windsor at night](../cities/windsor-essex/media/downtown-night.jpg) | |

The map covers Windsor and Essex County, from Amherstburg to Point Pelee and Lakeshore. Nothing on the US side is modelled except the
two bridges that reach it.

## What's in it

- **The place.** Every building in the county from OpenStreetMap and Overture, with landmarks in their real materials: Caesars Windsor's
  two hotel towers over its casino, Assumption Church, Dillon Hall, the Walkerville distillery buildings, the Bois Blanc lighthouse.
- **Both bridges, modelled.** The Ambassador Bridge as a suspension bridge and the Gordie Howe International Bridge with its stay fans.
- **Real motion.** Transit Windsor buses from their live feed, VIA Rail trains on the Chatham Subdivision line into Windsor station,
  ships on the Detroit River from Open Waters AIS, and aircraft overhead.
- **The border.** Wait times both ways at the Ambassador Bridge, the Gordie Howe Bridge and the Detroit-Windsor Tunnel, from the CBSA and US CBP.
- **Roads.** Construction, closures and collisions on the provincial highways, and the 59 Ministry of Transportation traffic cameras
  with their latest stills (Ontario 511).
- **Water and air.** The Detroit River level, creek levels from Environment Canada's gauges, the Air Quality Health Index and weather warnings.
- **What's on.** Concerts at the Caesars Colosseum, games and shows at the WFCU Centre, the Capitol Theatre, festivals and markets for
  the coming week, from Tourism Windsor Essex Pelee Island's calendar.
- **Notes on what it sees.** Rules watch the feeds and say so when, for example, a VIA train is running late or a creek rises fast.
  Each note says whether it is observed, a correlation or an inference.

22 sources are recorded, with what each covers, its limits and its license: [DATA_SOURCES.md](../cities/windsor-essex/DATA_SOURCES.md).

## Run it

Needs Node 22.12 or newer, [Yarn](https://yarnpkg.com) and, to build the map, [uv](https://docs.astral.sh/uv/).

```sh
git clone https://github.com/anshuldotsite/living-windsor-essex && cd living-windsor-essex
yarn install
echo CITY=windsor-essex > .env
yarn bake        # builds the county from OpenStreetMap, Overture and elevation data
yarn dev         # http://localhost:5173
```

Most sources need no key. One free key adds more: put `ONTARIO_511_KEY=` in `.env` with a key from
[511on.ca](https://511on.ca/developers/doc) for highway events and traffic cameras. `.env` is never committed.

To put it online, follow [docs/DEPLOY.md](../docs/DEPLOY.md): one small server with Docker, and Cloudflare in front.
`tools/pack-city.sh` packs the built map for `deploy/push.sh` to send.

### On Coolify

The built map is published as a release (the file and tag named in `cities/windsor-essex/tiles.env`), and the
image downloads it while building. In Coolify, add a public repository resource for this repo, branch `main`:

- Build pack **Dockerfile**, port **8787**, and your domain.
- Variables: `CITY=windsor-essex` and `FETCH_CITY=1` (tick "build variable" on both), `TRUST_PROXY=proxy`,
  `PUBLIC_URL=https://your.domain`, and `ONTARIO_511_KEY` if you have one.
- Persistent storage at `/app/data`, so history survives a redeploy.

After a new `yarn bake`, run `tools/pack-city.sh`, attach the new file to a release with a matching tag
(`city-<hash>`), update `CITY_URL` in `tiles.env`, and push.

## How it fits together

Everything about Windsor-Essex is in [cities/windsor-essex/](../cities/windsor-essex): the city's settings, the feeds (one small file each in
`adapters/`), the rules that write the notes, the bridge and rail models the build adds, and the tests. The engine around it is
Living Boston's and names no place: [ARCHITECTURE.md](../ARCHITECTURE.md) and [Living Boston's README](../README.md) explain it.

```sh
yarn test        # the engine's tests and Windsor-Essex's
yarn typecheck
```

## Known limits

- Ontario 511 covers provincial highways only. Road works on E.C. Row and city and county streets are not in it.
- Events get a pin only at venues the map knows; others are listed by name without one.
- Street cars and lit windows are simulated. Where OpenStreetMap maps a building's towers but not its base, the base is drawn at four storeys.
- Ships are heard by volunteer receivers on shore, so a vessel can drop out for a while.

Code is [MIT](../LICENSE). Data keeps its own licenses. An independent experiment, not affiliated with or endorsed by any data provider.
Not for navigation, safety or travel decisions.
