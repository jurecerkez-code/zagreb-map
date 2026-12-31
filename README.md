# Zagreb, building by building

[Open the map](https://jurecerkez-code.github.io/zagreb-map/) · [Source on GitHub](https://github.com/jurecerkez-code/zagreb-map)

![Zagreb, building by building](web/og.jpg)

An interactive 3D map of Zagreb: buildings, streets, terrain and trams. Built from public data and served as a static page on GitHub Pages.

## Use it

- The map opens **as it is**: facades, roofs from the city's model, shadows, trees by season, rain and snow.
- **Ride a tram** as a passenger. Pick one that is at a stop now, look out at the real streets, and switch a radio on. The tram follows ZET's live positions; without them it follows ZET's timetable for that very date, holidays included, and the screen says so.
- **By year**: move through **1200 to 2026** on the timeline, with **six construction-period classes**. Unknown stays explicitly unknown.
- Click a building for its recorded year or period, source, height, floors and available address details.
- Search streets, addresses, districts and known buildings.
- Switch between English and Croatian, or use `?lang=en` and `?lang=hr`.
- Watch the city grow, open history scenes and monuments, follow live trams, and download a postcard.
- Ride as a passenger: in a tram that is at a stop right now, in the cable car to the top of Sljeme, or in the funicular to the Upper Town.
- Take the **digital tour**: nineteen of the best-known places, from the square to the top of Sljeme, each with its year, its architect, a photograph and its sources. `?tour=katedrala` opens it at one of them.
- Move with drag, turn with Ctrl-drag or right-drag, zoom with the wheel or `+` and `−`, and use arrow keys to pan.

No account or application server is required for normal map use. The viewer is `web/` plus data packs. No frontend build step or bundler is needed.

## Current data

The checked-in build is `web/data/v20261231-town/`: the whole city with 3,823 buildings bounded by the cadastre's two registers (before 1968 and before 2007), plus the compact road, tree and gzip layout. It is ~50 MB on disk. `pipeline/s32_dense.py` packs it: the same bytes in an order that gzip takes a third less of, and the files so cut that the opening picture needs about 10 MB. Everything else follows while the map is already in use.

| Measure | Count |
|---|---:|
| Buildings | 298,675 |
| Records with a year, range, period or bound | 10,927 |
| Bounded before 1968 | 2,769 |
| Built between the City's maps of 2012 and 2018, or after 2018 | 2,701 |
| Bounded 1968 to 2007 | 1,054 |
| Explicitly unknown construction years | 287,748 |
| With a house number | 117,345 (39.3%) |
| With a number or a street reference | 282,995 (94.75%) |

A period is not an exact construction year. Where reliable records are absent, the building is marked **Unknown** instead of inventing one. The city does not record exact construction years for most buildings.

The streets and the ground under the houses have a small version of their own, `web/data/v20261231-rims/`, made by `pipeline/overture.py`, `pipeline/s21_streets.py` and `pipeline/s22_ground.py`. It keeps the city's houses out of the street: a street moves to the middle of the room the houses leave it, a mapped passage is cut through its house, cafe awnings and roofs on posts lose the walls the city model gives them, and houses that are gone today are not drawn. `pipeline/s23_traffic_rules.py` adds who may go where: one-way streets, streets shut to cars and crosswalks, a byte a street, for the cars and people `web/traffic.js` moves. `pipeline/s24_furniture.py` sets out the stops, benches, bins, kiosks and hedges, `pipeline/s25_trees.py` gives every mapped tree the crown the City's photograph shows, `pipeline/s26_model.py` casts the bronze model by Kaptol from the map's own houses, and `pipeline/s27_squares.py` lays the squares' walks and lawns. The ground runs through the lowest corner of every house, at the edges of hills too: where several neighbours agree that it misses them, it is drawn anew, and a fountain there goes up with it. `pipeline/s30_around.py` carries it past the city's border, as far as the City's photograph goes, and `pipeline/s31_around_houses.py` sets the houses the 3D model has not got on it. `pipeline/s35_signs.py` hangs the names over the shops.

Heights come from the city's 3D model and OSM attributes. In the centre the roofs are the model's own. Past it, for 228,056 houses, the City published the model only as steps, slices of a metre or so; `pipeline/s39_roofs.py` fits walls, ridges and wings to them. Tried on 3,477 houses of the centre whose real roofs are known, the height comes out within 0.23 m for half of them and within 0.75 m for nine in ten. Where a house has only one step the slope is the usual one of the city, and which way its ridge runs is a guess.

2,701 houses have their years from the City's own maps (`pipeline/s40_years.py`): not there in 2012 and there in 2018, or not in 2018 and there in the model of 2022. Every one of the second kind was looked at in the photographs of both years. `pipeline/s42_town.py` puts roofs and years into the version. For the film of the city's growth, and only for it, the houses nobody dated come in the order the Landsat satellites saw the quarters fill from 1976 to 2011 (`pipeline/s41_satellite.py`, `pipeline/s36_growth.py`).

## What is real and what is typical

Footprints, heights and roofs are measured. Seen from the air, roofs and ground take their colours from the City's orthophoto of 2022, and show the photograph itself where its tiles are published; in the 19 × 13 km the trams serve each roof is moved back over its house, its shadow is lifted, and the strip of ground it hid is filled in from beside it. That day's passers-by and a building site are taken off the main square. The height of an arch over a passage, the posts under a roof and the tables under an awning are typical. Up close the streets are drawn. No facade is photographed: each building gets walls and windows typical of its age and size, and about a hundred have their colour from a photo. Halls, works and shopping centres are clad in sheet or panels of a typical kind. The stadium Maksimir, the Arena, the airport's terminal and the BIOcentar are modelled from the City's photograph, their published measurements and typical heights; the aircraft at its gates are typical ones. Past the city's border the 3D model ends, and inside it leaves some buildings out: the ground there is the photograph, and the houses are plain ones on their real footprints from OpenStreetMap (some past the border from Microsoft's ML Building Footprints), nearly all of a typical height. The names over the shops round the squares and along the shopping streets are those Overture Maps knows there, lettered plainly, not in the shops' own logos; elsewhere a sign names a trade, and the rooms behind the glass are typical. The Ban's statue, the Manduševac fountain, and the gable and turrets on the square are modelled by eye from the photographs credited on their cards. So are the best-known statues (Zagorka, Matoš, the two St Georges, the Well of Life, Strossmayer, Tesla and others); a statue or bust nobody modelled gets a typical figure of its kind. So are the cathedral, as it stood until the earthquake of March 2020, the column of the Virgin Mary before it, St Mark's Church, the main station, the Hotel Esplanade, and King Tomislav on his horse. On Zrinjevac the music pavilion follows the general type of its time, and the shapes and jets of the two fountains are guesses inside their mapped basins. The windows along the cathedral's sides, its lights at night and the poses of two of the four angels are typical, because no photograph shows them; so are St Mark's west and north sides. The bronze model of the city by Kaptol shows this map's houses, not the sculptor's own cast. At night, streets where OpenStreetMap has no lamps get typical ones. Trees in woods and gardens fill what the map and the photo show as green. People and cars are simulated. Trams are real while ZET's live feed answers.

The tram is a TMK 2200 of the later series, with that series' 41 seats, six doors on the right, seats that face the aisle over the wheels, and cameras in place of mirrors. No drawing says where along the car each seat and pole stands: they are laid out by eye to those numbers, and so are the driver's desk, the colours and the sounds. The map over the doors shows the stops of the very tram you sit in.

The cable car runs where it is mapped, with its 84 cabins, its speed and its some sixteen minutes. How high each tower is, no source says: a rope that clears the ground asks for certain heights, and the lowest that do are drawn (`pipeline/s34_ropeway.py`). Its stations and the television tower are modelled from the City's photograph and 3D model; their insides, the people who wait there and the dishes on the tower are typical. The funicular runs on its two mapped tracks, sixty-four seconds from end to end; its cars are drawn by eye. The woods of Medvednica are a sheet of crowns over the mapped woods, coloured by the photograph, with single trees near the eye.

The City keeps a register of its greenery, and the map stands on it (`pipeline/s38_green.py`): 137,000 trees where they grow, a spruce as a spruce and a poplar as a poplar, 14,000 benches, 14,000 shrubberies and what stands on each of its playgrounds. The register says what a thing is and where; how a swing looks, which way a bench faces, how high a shrub grows and which colour a bed of seasonal flowers has this year are typical. A crown is as wide as the City's photograph of 2022 shows it. Other trees are OpenStreetMap's; where none of them has one, the map plants a crown where the photograph shows one that throws a shade, from the gardens of Trešnjevka to those of Sesvete, and in the woods where it knows a wood, but not on the houses that stand in them. Where the register has no tree, one is drawn only where the City's photograph shows it, and what tells a crown from a dry lawn or a furrow in that photograph is learned from the register itself (`pipeline/crowns.py`): on a quarter of the city kept back from the learning, 98 of 100 of its trees are told as trees, and 7 or 8 of 100 spots on a sports pitch.

The fountains stand where they are measured (`web/fountains.js`): the five before the National Library, the clover on King Tomislav's square, the oval before the Esplanade and five smaller ones. Their outlines come from the City's photographs and OpenStreetMap; how high they throw the water, no source says, and that is typical.

The racecourse with its tracks, stands and white rails, Bundek with its beach and stage and Jarun with its rowers' piers (`web/shores.js`, `web/furniture.js`) lie as the City's photograph and Overture's outlines have them; how high the rows of seats rise is an estimate. So are the towers of the chairlift and the drag lifts on Sljeme (`web/skilifts.js`): their lines are OpenStreetMap's, their towers and seats are typical, and the four-seat chairlift is drawn although it is to open only in January 2027.

The Sabor's two porticoes, the flags on Saint Mark's Square and the President's Office on Pantovčak (`web/government.js`) follow the City's 3D model and its photographs; the sides no photograph shows are typical.

The Art Pavilion, the National Library, the Museum of Contemporary Art, Meštrović's pavilion and the Lotrščak tower are built in the page itself (`web/sights.js`, `web/museums.js`) on the plans and heights of the City's 3D model. What it leaves out, fronts, domes and what is glass and what is stone, is measured on photographs; the sides no photograph shows are like the ones that are seen.

Thirty-nine more great houses stand the same way, all drawn at once as one mesh: the National Theatre, Mimara, the Museum of Arts and Crafts, the Ethnographic Museum, the Academy, the Modern Gallery, the National Bank and the State Archives (`web/theatre.js`, `web/galleries.js`, `web/academy.js`, on the tools of `web/palace.js`), and the Westin, the Lisinski hall, the City Hall, the Hotel Dubrovnik, Vjesnik, Zagrepčanka, Cibona, Eurotower, HOTO, the cube on Prisavlje, Ibler's tower on Martićeva and the bus station (`web/towers.js`), Sky Office, Zagrebtower and the Dražen Petrović hall (`web/skyline.js`), the Orthodox cathedral, the basilica of the Heart of Jesus, Saint Blaise, Saint Catherine, the mosque and Mirogoj with its church and 460 metres of arcades (`web/churches.js`), the Teachers' Home, Starčević's Home and the General Post Office (`web/houses.js`), the glass tower on the square, the Feller-Stern and Kallina houses, the Stone Gate with the way through it, the Evangelical church, Saints Cyril and Methodius and the Sisters' convent in Frankopanska (`web/corners.js`). Plans and heights are the City's 3D model's; storeys, windows, columns, colours and names over the doors are read off the photographs on their cards. Statues on roofs are figures of the right height in the right place, not portraits, and the sides no photograph shows are like the ones that are seen.

Fourteen more of them are in `web/corners.js` and `web/quarters.js` (Richter's towers, the Rudolf barracks, the Vojković palace, the National Home, the Music Institute, the Radovan house and the West Station among them). Eight parish churches out in the quarters, Stenjevec, Granešina, Vrapče, Sesvete, Klara, Gračani, the Holy Family and Saint Nicholas Tavelić (`web/parishes.js`), are a mesh of their own, built when somebody comes within a few kilometres.

The cemeteries stand grave by grave: 141,000 of them in 24 cemeteries, Mirogoj with 52,000 the largest. The City draws the lawns it mows round each grave, and `pipeline/s43_graves.py` reads the graves out of the gaps: where each lies, how large it is and which way it runs. How light a slab is comes from the City's photograph. The headstones, crosses, lanterns and flowers on them (`web/graves.js`) are typical, and bear no name. A cemetery is fetched when somebody comes near it, 2 to 230 KB, and only what stands before the eye is drawn, in one draw.

The City's data end at its border, and the land does not: behind Medvednica lies Zagorje, in the west Samobor's hills, in the south Turopolje. `web/country.js` draws them out to the haze, fifty kilometres off, from Copernicus' heights and one cloudless day of Sentinel-2 in the colours of the City's photograph (`pipeline/s44_country.py`): 0.35 MB, fetched last, one draw. A picture point there is thirty metres and more, so it is a view and no place to walk.

The film "Watch the city grow" shows every house, though the records date only 3,891 of them well enough to say when each came. The others come with their neighbours, a tower outside the centre in the years of the planned estates, and none against what its record does say (`pipeline/s36_growth.py`): that is a guess, the film says so on the screen, and no card, count or filter of the map uses it. The land before the houses is a drawing too, laid from pieces of the City's photograph where fields and orchards still lie today (`pipeline/s37_fields.py`).

## The models

The tram, the facades, the people and the cars are built by scripts in [`blender/`](blender/), with no hand-made step. They run on Blender's Python module (`pip install bpy`), for example:

```bash
python blender/tmk2200.py --out web/models --ao 1024 --samples 64
python blender/tmk_inside.py --out web/models
```

The second is the tram you ride in, seen from its own seats: the light of the day and of its lamps is baked into it, and the page fetches it only when a ride begins. Both read the seats, the poles and the wheels from `web/tram-plan.js`, where the page finds the places of the passengers too.

The statues (`blender/statues.py`) pose and dress the same bodies. The town on a table, for a phone's camera or a headset (`web/table.html`), is cut from the city's own model by `pipeline/s33_table.py`.

The people come from MakeHuman's CC0 data, twelve in summer's clothes and eight in coats for a day on which it snows. So do the bodies under the robes of the column's gilded figures; Blender's cloth simulation lets the robes fall.

## Run the current build locally

```bash
python scripts/serve.py 8643
```

Then open [http://localhost:8643](http://localhost:8643).

The server script serves the static viewer and optional live-vehicle data. If the live endpoint is unavailable, the app uses its stored snapshot and timetable data.

## Rebuild the data packs

Install [uv](https://docs.astral.sh/uv/) first. `uv` installs the project's Python version and dependencies.

```bash
uv sync
uv run python -m pipeline.run --list
HFH_NO_CURRENT=1 uv run python -m pipeline.run s01_zagreb s02_lod2 s02_zagreb_curated s03_tiles s05_zagreb_monuments s04_base s07_labels s14_search s99_validate -- --version vYYYYMMDD-x
```

The pipeline reads source files under `data/`, joins official city geometry with OSM, Wikidata and curated landmark sources, and writes compressed geometry, road, vegetation, terrain, monument and search datasets under `web/data/`.

`HFH_NO_CURRENT=1` keeps the current preview version untouched. After the validation steps pass, review the generated version before selecting it in `web/data/current.json`. Never run `s01_zagreb` alone and skip the following steps when you want a working city: it renumbers building IDs that later sources must join against.

Every fetched file needed by the app must be included in the deployment. `uv run python scripts/checks/site_fetches.py` reports missing resources before that becomes a public 404.

## Verify changes

```bash
uv run pytest -m "not legacy" -q
npm ci
node scripts/web-tests.mjs
```

The web runner uses the repository's explicit upstream-inventory list. Tests written for Stockholm remain marked separately from Zagreb regressions rather than being counted as Zagreb failures.

Real-browser checks require Playwright's Chromium download once:

```bash
npx playwright install chromium
npx playwright test
```

For example, Croatian font coverage has a dedicated self-hosting test:

```bash
npx playwright test e2e/fonts.spec.mjs
```

`node scripts/boot_smoke.mjs` checks a running map for startup errors, missing data packages, counts and basic navigation.

## Sources and licences

The canonical source and licence inventory is [`pipeline/sources.yml`](pipeline/sources.yml). Keep the required attribution with the data. Code has its own MIT licence in [`LICENSE`](LICENSE); datasets do not automatically inherit it.

The rendering lineage is [Amsterdam, building by building](https://github.com/alexbarakov/amsterdam-by-building) and [Hus för hus](https://github.com/amirelion/husforhus), with Three.js. The application data includes **Grad Zagreb**, **OpenStreetMap contributors**, and the other sources listed in the canonical inventory.

Self-hosted font files and their SIL Open Font Licence texts live under [`web/fonts/`](web/fonts/). Croatian diagnostics verify the actual Latin-extended font downloads, not merely the ability to draw those letters with a system fallback.

## Contribute

Use this fork's [issue tracker and pull requests](https://github.com/jurecerkez-code/zagreb-map/issues). Do not add a year by guessing it or present a period as an exact year. New records need a source, a licence and a working join to existing IDs. Run the validators and browser checks before proposing a merge.

For performance, rendering, deployment, geometry and data limitations, see the issue plan in `docs/plan.md` and the active repository branches. What comes next, in order, is in `docs/implementation-plan.md`.
