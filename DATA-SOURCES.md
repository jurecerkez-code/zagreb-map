# Data sources

Hus för hus uses only openly licensed data, and one register used with its publisher's written permission. Every source is credited in one form, whatever its licence:

> **Dataset: publisher, licence**, plus "processed" (Swedish: "bearbetad") when the map changes the data.

Where a source prescribes its own wording, that wording goes inside the same pattern, such as "© Lantmäteriet" or "© OpenStreetMap contributors". Every source below is processed: footprints are simplified, years are chosen between sources, heights are fixed to the terrain, and so on.

The machine-readable list is [`pipeline/sources.yml`](pipeline/sources.yml). Its `attribution` lines are what the map shows, and `s99_validate` fails a build whose sources lack a licence or a credit.

## Datasets

| Dataset | Publisher | Licence | Used for | Credit |
|---|---|---|---|---|
| SBK 3D-Byggnader (LOD1) generaliserade | Stockholms stad, Stadsbyggnadskontoret | CC BY 4.0 | Building footprints, heights, building types | SBK 3D-Byggnader (LOD1) generaliserade: © Stockholms stad, Stadsbyggnadskontoret, CC BY 4.0, bearbetad / processed |
| Stadsdelar | Stockholms stad, Stadsbyggnadskontoret | CC BY 4.0 | The 117 districts and the municipal boundary | Stadsdelar: © Stockholms stad, Stadsbyggnadskontoret, CC BY 4.0, bearbetad / processed |
| Stadskarta | Stockholms stad, Stadsbyggnadskontoret | CC BY 4.0 | Water, land, street names, 2 m contour lines | Stadskarta: © Stockholms stad, Stadsbyggnadskontoret, CC BY 4.0, bearbetad / processed |
| Bebyggelseregistret (Bebyggelse, kulturhistoriskt inventerad) | Riksantikvarieämbetet | CC0 1.0 | Construction years, area years, heritage rating, protection, architects | Bebyggelseregistret: Riksantikvarieämbetet, CC0, bearbetad / processed |
| Bebyggelseregistret, older register file | Riksantikvarieämbetet | CC0 1.0 | Years the current register dropped | Bebyggelseregistret, older file: Riksantikvarieämbetet, CC0, bearbetad / processed |
| Wikidata | Wikidata contributors | CC0 1.0 | Years, building names, photo and article links | Wikidata: Wikidata contributors, CC0, bearbetad / processed |
| OpenStreetMap | OpenStreetMap contributors | ODbL 1.0 | Years, floor counts | OpenStreetMap: © OpenStreetMap contributors, ODbL, bearbetad / processed |
| Markhöjdmodell Nedladdning (1 m terrain model) | Lantmäteriet | CC BY 4.0 | Terrain, when the build has a login for it | Markhöjdmodell Nedladdning: © Lantmäteriet, CC BY 4.0, bearbetad / processed |
| Laserdata Nedladdning, skog (laser point cloud) | Lantmäteriet | CC BY 4.0 | Towers and spires that rise above a building's flat LOD1 roof, when the build has a login for it | Laserdata Nedladdning, skog: © Lantmäteriet, CC BY 4.0, bearbetad / processed |
| Wikipedia (Swedish and English) | Wikipedia contributors | CC BY-SA 4.0 | Short excerpts on building cards; the citations behind the curated landmarks | Wikipedia: © Wikipedia contributors, CC BY-SA 4.0, bearbetad / processed |
| Stads- och byggnadsarkeologiskt register, with its reports in Digitala Stadsmuseet | Stadsmuseet i Stockholm | Written permission from Stadsmuseet, 2026-10-19: free use with the source credited | The "Building archaeology" section on a pinned card in Gamla stan and on Riddarholmen: medieval walls, timber dated by tree rings, the investigations' years and their reports | Stads- och byggnadsarkeologiskt register: Stadsmuseet i Stockholm, används med tillstånd / used with permission, bearbetad / processed |
| Wikimedia Commons photos | Each photographer | Per file (CC BY-SA, CC BY, CC0 or public domain) | One photo on a notable building's card | Each photo is credited on the card with its author and licence |

Notes:

- The Lantmäteriet terrain model is optional. Without a login, the terrain comes from the Stadskarta contour lines, and the Lantmäteriet credit is not shown.
- The laser points are optional too. They are read only around landmarks, churches and tall buildings, never around private houses, and stay on the build machine: Lantmäteriet's terms note that the points may contain personal data, so only the derived tower outlines and heights are published. Without them, or when a build draws no tower, their credit is not shown.
- Only photos under licences that allow reuse are used, and each is credited where it appears.
- Excerpts are cut from the article's introduction and link back to it, so the share-alike terms carry with them.
- The City Museum's building-archaeology register is used with its written permission, not an open licence. The card states the register's facts in the map's own words, from its structured fields, and links each report; it never copies the museum's descriptions or shows a property designation. The register dates building parts and investigations, not the house, so it never changes a building's year or colour. In Swedish: Stadsmuseets byggnadsarkeologiska register används med museets skriftliga tillstånd. Kortet återger registrets uppgifter med egna ord och länkar till rapporterna; det ändrar aldrig husets byggår eller färg.

## The City of Zagreb's orthophoto

Ortofoto 2022 is used with the City's permission: an email of 29 October 2026 from opendata@zagreb.hr answers the project's request. The imagery may be the texture of roofs and ground, credited "Grad Zagreb"; local JPEG tiles are allowed; there are no other conditions.

[Issue #36](https://github.com/jurecerkez-code/zagreb-map/issues/36) asked a person to say whether that covers publishing tiles cut from the orthophoto, and not only showing colours sampled from it. The project's owner confirmed on 26 December 2026 that it does.

The tiles made for publishing are a modified copy (`pipeline/true_ortho.py`). Over all the ground the trams serve, 19 × 13 km, every roof is moved back over its house, the strips of ground the buildings hid are filled with the colours beside them, and the buildings' shadows are lifted, because the map casts its own. It is 1 m a pixel there, finer in the centre, and 4 m over the rest of the city, where the photograph lies as it was taken; at the stadium Maksimir, the Dinamo grounds, the zoo, the Borongaj campus, the Arena, Jarun's sports park and the airport it is 25 to 50 cm. Along the cable car to Sljeme it is 50 cm, and 1 m over the slopes beside it. The hills were flown on another day through more haze: `pipeline/flights.py` gives the woods there the colour of those beside them, so what they show is a corrected colour. The tiles are in `web/data/ortho/`, some 104 MB, and a visitor fetches only those of the place in view. The picture over the stadium's stands (`web/models/maksimir.webp`, `pipeline/s28_maksimir.py`) and the colours of the pitches (`web/models/sport.json.gz`, `pipeline/s29_sport.py`) are made from the same photograph; where the pitches lie comes from OpenStreetMap by way of Overture Maps.

## Buildings the city's model has not got

The city's 3D model ends at the administrative border. The houses round it, and those it leaves out inside (`web/models/around.bin.gz`, made by `pipeline/s31_around_houses.py`) come from Overture Maps' buildings (ODbL): OpenStreetMap's footprints, © OpenStreetMap contributors, and past the border, where nobody has drawn a house yet, some 7,900 that Microsoft's ML Building Footprints read off aerial pictures. Each is kept as the rectangles that fit it. 36,254 of them stand past the border, on the land the City's photograph covers, and 1,799 inside it where the model has nothing. 328 have a height or a number of storeys in the source, the others a typical height for their size. The same footprints say which of the city's own buildings are halls (`hall` in `web/models/wall-kinds.json`).

## The names over the shops

Which business stands where (`signs.json.gz` in the streets' version, made by `pipeline/s35_signs.py`) comes from Overture Maps' places of 16 December 2026: 5,078 signs with 4,186 names. The places come from Meta, Microsoft and AllThePlaces under CDLA-Permissive 2.0 and CC0; what comes from Foursquare alone is left out, and so are offices and businesses that carry a person's full name. A place's point is an address, seldom a door, so the wall a name hangs on is worked out from the map's own houses and streets, and may be a door or two off. The lettering is plain. Only some chains have their two best-known colours, and none has its logo.

## Who came when, in the film

The records date 3,891 buildings well enough to say when each came, and the cadastre says of 3,824 others only "before 1968" or "1968 to 2007". The film of the city's growth lets the rest come with their neighbours (`growth.bin.gz`, `pipeline/s36_growth.py`). That order is a guess, made for the film alone. The film says so while it plays, and the guess is in no card, no count and no filter. That the estates over the Sava were begun in 1957, with Savski Gaj and Zapruđe first, is from [a paper on their planning](https://hrcak.srce.hr/file/327988); that most of the others came from 1968 on is from [the City's own study](https://www.zagreb.hr/UserDocsImages/gu%20za%20strategijsko%20planiranje/07%20Novi%20Zagreb%20zapad.pdf); both were read only as a search engine quotes them. The land before the houses (`fields.avif`, `pipeline/s37_fields.py`) is laid from pieces of the City's orthophoto where fields, orchards and woods still lie today: a drawing, not a survey.

## The tram's inside

The numbers in `web/tram-plan.js` come from what is written about the TMK 2200, read in search results, for the pages themselves were not reachable from where the map was built: 32 m long and 2.3 m wide, five sections, a floor at 350 mm and 300 mm at the doors, two series of seventy, of which the later (from car 2271 on) has 41 seats and room for 161 to stand, with the seats over the wheels turned to the aisle ([Wikipedia](https://en.wikipedia.org/wiki/TMK_2200), [the maker's leaflet of 2010](https://www.trampicturebook.de/tram/europ_ne/kroatien/zagreb/pics-zet2200/1Letak_TMK_2200_eng_07_10.pdf), [ZET](https://www.zgh.hr/aktualnosti-10/novosti-170/636)). Where each seat, pole and button is, and what the desk and the sounds are like, is by eye. No sign, logo, photograph or recording of the operator or the maker is used.

## The cable car and the funicular

Where the cable car's line, its stations and its towers are (`web/data/ropeway.json`, `pipeline/s34_ropeway.py`) comes from OpenStreetMap through Overture Maps (ODbL). Its top end is turned by a third of a degree, some four metres, so that it meets the station's hall in the City's 3D model. The numbers are the operator's and the trade's, read in search results: 84 cabins of ten seats, 6 m/s at most, a bit over sixteen minutes, 5,017 m, a rise of 754 m, 34 towers at 29 places between 6.05 and 43.51 m high, open since February 2022 ([ZET](https://www.zet.hr/home/cable-car/more-about/7773), [lift-world.info](https://www.lift-world.info/en/lifts/20486/datas.htm), [Doppelmayr](https://www.doppelmayr.com/en/reference-projects/reference-project-10-mgd-zicara-sljeme/)). Each tower's own height is an estimate. The stations and the television tower (`web/sljeme.js`) are modelled from the City's orthophoto and 3D model; the floors' heights are read off those, to a metre or so. No sign or logo of the operator or the maker is used.

The funicular's two tracks are OpenStreetMap's. That it opened on 8 October 1890, is 66 m long and takes 64 seconds is from [HRT](https://magazin.hrt.hr/zanimljivosti/zagrebacka-uspinjaca-slavi-136-godina-12946574) and the operator. The cars are by eye.

## Coordinate systems

The City's data uses SWEREF 99 18 00 (EPSG:3011), which the pipeline works in. Lantmäteriet and RAÄ publish in SWEREF 99 TM (EPSG:3006); the pipeline reprojects them.

## Adding a source

A new source needs an entry in `pipeline/sources.yml` with its URL, publisher, licence and an `attribution` line in the form above. See [Contributing](CONTRIBUTING.md).
