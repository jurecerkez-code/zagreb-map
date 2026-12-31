"""web/data/guide.json: the digital tour's stops (web/guide.js), in the order it visits them.

Where to stand is judged by eye on the map; what a stop says is only what its sources say, and each photograph is one the
map already carries with its author and licence (data/<version>/cards.json, web/data/facts.json). Run: python -m scripts.build_guide
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WIKI, HR = "https://en.wikipedia.org/wiki/", "https://hr.wikipedia.org/wiki/"

# id, what to look at (metres east and south of the square, and over the ground), the camera (metres away, from which side
# in degrees clockwise from the south, how far it goes round, how high), the photograph (a card's building or a fact's id)
STOPS = [
    dict(id="trg", at=(4, -3, 5), dist=106, az=62, sweep=30, el=24, photo="jelacic-1947", act="tram",
         hr=("Trg bana Jelačića", "kip od 1866.", "", "Srce grada. Kip bana Jelačića postavljen je 1866., vlasti su ga uklonile 1947., a na trg se vratio 1990. Prvi konjski tramvaj prošao je ovuda 5. rujna 1891."),
         en=("Ban Jelačić Square", "statue since 1866", "", "The heart of the city. The statue of Ban Jelačić was put up in 1866, taken away in 1947 and brought back in 1990. The first horse tram came through on 5 September 1891."),
         src=[HR + "Kip_bana_Josipa_Jela%C4%8Di%C4%87a_u_Zagrebu", "https://zgh.hr/aktualnosti-10/novosti-170/120-obljetnica-organiziranoga-javnog-gradskog-prijevoza/895"]),
    dict(id="dolac", at=(4, -108, 4), dist=112, az=20, sweep=-34, el=27, photo="dolac-1930",
         hr=("Dolac", "1930.", "", "Gradska tržnica pod crvenim suncobranima, jedan kat iznad trga. Otvorena je 1. rujna 1930. na mjestu starih gradskih zidina."),
         en=("Dolac", "1930", "", "The city’s market under its red parasols, a storey above the square. It opened on 1 September 1930 where the old town walls had stood."),
         src=[HR + "Dolac_(Zagreb)"]),
    dict(id="katedrala", at=(200, -162, 50), dist=248, az=-60, sweep=44, el=12, photo=92547,
         hr=("Katedrala", "biskupija od 1094.", "Hermann Bollé, obnova nakon 1880.", "Biskupija na Kaptolu postoji od 1094. Potres 1880. srušio je svodove, a neogotičko lice s dva tornja dala joj je Bolléova obnova. Potres 2020. oštetio je vrh južnog tornja."),
         en=("The cathedral", "a see since 1094", "Hermann Bollé, rebuilding after 1880", "Kaptol has been a bishop’s see since 1094. The earthquake of 1880 brought down the vaults, and Bollé’s rebuilding gave the church its two Gothic spires. The one of 2020 broke the tip of the southern spire."),
         src=[WIKI + "Zagreb_Cathedral", HR + "Potres_u_Zagrebu_1880."]),
    dict(id="kamenita-vrata", at=(-152, -291, 5), dist=37, az=-106, sweep=20, el=17, photo=89872,
         hr=("Kamenita vrata", "13. st., nakon požara 1731.", "", "Sagrađena su između 1242. i 1266. na ulazu u Gradec. U pepelu velikog požara od 31. svibnja 1731. nađena je neoštećena slika Majke Božje, izgorio je samo okvir. Pred njom u prolazu i danas gore svijeće."),
         en=("Stone Gate", "13th century, after the fire of 1731", "", "Built between 1242 and 1266 at the way into Gradec. In the ashes of the great fire of 31 May 1731 a picture of the Virgin was found unharmed; only its frame had burned. Candles still burn before it inside the gate."),
         src=[WIKI + "Stone_Gate", "https://total-croatia-news.com/destinations/destination-zagreb/zagreb-blog/zagreb-in-history-our-lady-of-the-stone-gate/"]),
    dict(id="markov-trg", at=(-268, -362, 11), dist=118, az=-14, sweep=40, el=30, photo=89286,
         hr=("Markov trg", "crkva iz 13. st., krov iz obnove 1876.–1882.", "Friedrich von Schmidt i Hermann Bollé", "Na krovu crkve svetoga Marka složeni su od crijepa grb Trojedne Kraljevine i grb Zagreba. Na istom su trgu Hrvatski sabor i Banski dvori, sjedište Vlade."),
         en=("St Mark’s Square", "church from the 13th century, roof from 1876–1882", "Friedrich von Schmidt and Hermann Bollé", "The tiles of St Mark’s roof show the arms of the Triune Kingdom and those of Zagreb. The same square holds the parliament and Banski dvori, the seat of the government."),
         src=[WIKI + "St._Mark%27s_Church,_Zagreb", "https://vlada.gov.hr/banski-dvori-14972/14972"]),
    dict(id="lotrscak", at=(-311, -146, 11), dist=112, az=-18, sweep=46, el=20, photo="uspinjaca-1890", act="funicular",
         hr=("Lotrščak i uspinjača", "top od 1877., uspinjača od 1890.", "", "Iz kule Lotrščak svaki dan u podne opali grički top, prvi put 1. siječnja 1877. Ispod nje je od 1890. uspinjača, duga samo 66 metara."),
         en=("Lotrščak and the funicular", "gun since 1877, funicular since 1890", "", "At noon every day a gun is fired from Lotrščak tower, as it first was on 1 January 1877. Below it runs the funicular of 1890, only 66 metres long."),
         src=[HR + "Gri%C4%8Dki_top", "https://magazin.hrt.hr/zanimljivosti/zagrebacka-uspinjaca-slavi-136-godina-12946574"]),
    dict(id="hnk", at=(-560, 402, 11), dist=128, az=150, sweep=52, el=18, photo=53482,
         hr=("Hrvatsko narodno kazalište", "1895.", "Fellner i Helmer", "Otvoreno je 14. listopada 1895. Projektirao ga je bečki ured Fellner i Helmer, a otvorio car Franjo Josip I. udarcem srebrnog čekića."),
         en=("Croatian National Theatre", "1895", "Fellner & Helmer", "It opened on 14 October 1895, to a design by the Viennese office of Fellner & Helmer. Emperor Franz Joseph I opened it with a stroke of a silver hammer."),
         src=[HR + "Hrvatsko_narodno_kazali%C5%A1te_u_Zagrebu"]),
    dict(id="mimara", at=(-768, 560, 10), dist=158, az=60, sweep=-40, el=22, photo=52749,
         hr=("Muzej Mimara", "muzej od 1987.", "Ludwig i Hülssner; prenamjena Kuno Waidmann", "Neorenesansna školska palača na Rooseveltovu trgu. Muzej s darovanom zbirkom Ante Topića Mimare otvoren je u njoj 17. srpnja 1987."),
         en=("Mimara Museum", "a museum since 1987", "Ludwig and Hülssner; conversion by Kuno Waidmann", "A neo-Renaissance school palace on Roosevelt Square. The museum with the collection given by Ante Topić Mimara opened in it on 17 July 1987."),
         src=[WIKI + "Mimara_Museum"]),
    dict(id="kolodvor", at=(118, 915, 10), dist=185, az=190, sweep=-32, el=15, photo=52207,
         hr=("Glavni kolodvor", "1892.", "Ferenc Pfaff", "Pročelje je dugo 186,5 metara, a prvi su vlakovi stigli 1892. Pred njim je Tomislavac, početak niza parkova koji ide sve do Zrinjevca."),
         en=("Main railway station", "1892", "Ferenc Pfaff", "Its front is 186.5 metres long, and the first trains came in 1892. Before it lies King Tomislav Square, where the row of parks up to Zrinjevac begins."),
         src=[WIKI + "Zagreb_Glavni_kolodvor"]),
    dict(id="umjetnicki", at=(107, 662, 12.5), dist=92, az=-26, sweep=50, el=14, photo=53044,
         hr=("Umjetnički paviljon", "1898.", "Korb i Giergl; Fellner i Helmer", "Željezni kostur stajao je 1896. na Milenijskoj izložbi u Budimpešti, pa je preseljen u Zagreb. Kao izložbena kuća otvoren je 15. prosinca 1898."),
         en=("Art Pavilion", "1898", "Korb and Giergl; Fellner & Helmer", "Its iron frame stood at the Millennium Exhibition in Budapest in 1896 and was then brought to Zagreb. It opened as a house for exhibitions on 15 December 1898."),
         src=[WIKI + "Art_Pavilion,_Zagreb"]),
    dict(id="mestrovic", at=(768, 350, 6), dist=104, az=-152, sweep=46, el=20, photo=54196,
         hr=("Meštrovićev paviljon", "1938.", "Ivan Meštrović; Bilinić, Horvat, Zemljak", "Prsten od 36 kamenih stupova, dom hrvatskih likovnih umjetnika. Građen je od 1934. do 1938., a 1941. pretvoren je u džamiju s minaretima, koji su poslije uklonjeni."),
         en=("Meštrović Pavilion", "1938", "Ivan Meštrović; Bilinić, Horvat, Zemljak", "A ring of 36 stone pillars, the home of Croatia’s artists. It was built from 1934 to 1938; in 1941 it became a mosque with minarets, which were later taken down."),
         src=[WIKI + "Me%C5%A1trovi%C4%87_Pavilion"]),
    dict(id="nsk", at=(20, 1815, 14), dist=205, az=38, sweep=30, el=20, photo=298673,
         hr=("Nacionalna i sveučilišna knjižnica", "1995.", "Neidhardt, Hržić, Krznarić i Mance", "Kocke od kamena i stakla usred zelenila. Gradnja je počela 1988., a zgrada je otvorena 28. svibnja 1995."),
         en=("National and University Library", "1995", "Neidhardt, Hržić, Krznarić and Mance", "Cubes of stone and glass among lawns. Building began in 1988 and it opened on 28 May 1995."),
         src=[WIKI + "National_and_University_Library_in_Zagreb"]),
    dict(id="msu", at=(337, 3820, 8), dist=205, az=-42, sweep=52, el=20, photo=None,
         hr=("Muzej suvremene umjetnosti", "2009.", "Igor Franić", "Zgrada u obliku meandra, dignuta nad otvorenim trgom. Unutra se s kata na kat može i toboganom, djelom Carstena Höllera."),
         en=("Museum of Contemporary Art", "2009", "Igor Franić", "A building in the shape of a meander, raised over an open square. Inside one may also go down by slide, a work by Carsten Höller."),
         src=[WIKI + "Museum_of_Contemporary_Art,_Zagreb", "https://www.archdaily.com/94004/museum-of-contemporary-art-studio-za-arhitekturu-d-o-o/"]),
    dict(id="arena", at=(-2651, 4627, 14), dist=330, az=-58, sweep=60, el=14, photo=None, light="night",
         hr=("Arena Zagreb", "2008.", "", "Osamdeset i šest zakrivljenih betonskih rebara drži krov, a noću dvorana svijetli iznutra. Sagrađena je za Svjetsko rukometno prvenstvo 2009."),
         en=("Arena Zagreb", "2008", "", "Eighty-six curved ribs of concrete hold the roof, and at night the hall glows from within. It was built for the World Handball Championship of 2009."),
         src=[WIKI + "Arena_Zagreb"]),
    dict(id="maksimir", at=(3440, -1262, 9), dist=150, az=25, sweep=50, el=20, photo=98203,
         hr=("Maksimir", "park od 1794.", "", "Otvoren je 1794. na poticaj biskupa Maksimilijana Vrhovca kao prvi veliki javni park u jugoistočnoj Europi. Među hrastovima su jezera, zoološki vrt i Vidikovac s pogledom na aleju."),
         en=("Maksimir", "a park since 1794", "", "Opened in 1794 at the wish of Bishop Maksimilijan Vrhovac, the first large public park in south-eastern Europe. Among its oaks are lakes, the zoo and the look-out over the great avenue."),
         src=[WIKI + "Maksimir_Park", "https://www.infozagreb.hr/en/news/a-two-hundred-year-old-oasis-at-a-stones-throw-from-the-city-center-en"]),
    dict(id="mirogoj", at=(585, -2520, 14), dist=235, az=-72, sweep=48, el=19, photo=84859,
         hr=("Mirogoj", "groblje od 1876., arkade od 1879.", "Hermann Bollé", "Prvo groblje u vlasništvu grada, dotad su groblja držale crkve. Bolléove arkade grade se od 1879., a crkva Krista Kralja dovršena je tek nakon njegove smrti. Potres 2020. teško ih je oštetio. Iza njih je na karti 52 tisuće grobova, svaki na svom mjestu."),
         en=("Mirogoj", "cemetery since 1876, arcades from 1879", "Hermann Bollé", "The first cemetery the city itself owned; until then they were the churches’. Bollé’s arcades were begun in 1879, the church of Christ the King was finished only after his death. The earthquake of 2020 damaged both badly. Behind them the map has 52,000 graves, each in its place."),
         src=[WIKI + "Mirogoj_Cemetery", "https://www.zgh.hr/news/news-5871/144th-anniversary-of-the-mirogoj-city-cemetery/11071"]),
    dict(id="bundek", at=(800, 3225, 2), dist=420, az=30, sweep=44, el=24, photo=None,
         hr=("Bundek", "uređen sredinom 2000-ih", "", "Dva jezera uz Savu u Novom Zagrebu: Veliko, s plažom i pozornicom, i Malo, utočište ptica i biljaka. Park je velik oko 545 tisuća četvornih metara, a uređen je nakon desetljeća zapuštenosti."),
         en=("Bundek", "laid out in the mid-2000s", "", "Two lakes by the Sava in Novi Zagreb: the Big one with its beach and stage, and the Little one, a refuge for birds and plants. The park of some 545,000 square metres was laid out after decades of neglect."),
         src=[WIKI + "Bundek", "https://www.frommers.com/destinations/zagreb/attractions/bundek-park"]),
    dict(id="pantovcak", at=(-1490, -2737, 8), dist=150, az=-20, sweep=50, el=24, photo=None,
         hr=("Ured predsjednika", "1964.", "Vjenceslav Richter i Kazimir Ostrogović", "Vila Zagorje na Pantovčaku, u šumi iznad grada. Građena je od 1963. za Josipa Broza Tita, a od kraja 1991. u njoj radi predsjednik Republike Hrvatske."),
         en=("Office of the President", "1964", "Vjenceslav Richter and Kazimir Ostrogović", "Villa Zagorje on Pantovčak, in the woods above the city. It was built from 1963 for Josip Broz Tito, and since the end of 1991 the President of Croatia has worked here."),
         src=[WIKI + "Presidential_Palace,_Zagreb"]),
    dict(id="sljeme", at=(-2240, -9560, 34), dist=430, az=168, sweep=36, el=13, photo=None, act="sljeme",
         hr=("Sljeme", "žičara od 2022.", "", "Vrh Medvednice, 1033 metra nad morem. Žičara vozi pet kilometara iz Gračanskog Dolja za šesnaestak minuta, a stara je išla od 1963. do 2007."),
         en=("Sljeme", "cable car since 2022", "", "The top of Medvednica, 1,033 metres above the sea. The cable car takes some sixteen minutes over the five kilometres from Gračansko Dolje; the old one ran from 1963 to 2007."),
         src=["https://www.zet.hr/home/cable-car/more-about/7773"]),
]


def main() -> None:
    zagreb = ROOT / "web" / "data"
    cards = {}
    for f in sorted(zagreb.glob("v*-dense"))[-1].glob("cards/*.json"):
        cards |= json.loads(f.read_text())
    facts = {f["id"]: f for f in json.loads((zagreb / "facts.json").read_text())}

    def photo(key):
        if key is None:
            return None
        if isinstance(key, str):
            p = facts[key]["photo"]
            return dict(url=p["url"], by=p["author"], lic=p["licence"], page=p["page"])
        p = cards[str(key)]["photo"]
        assert (zagreb / "photos" / p["key"]).exists(), key
        return dict(url=f"data/photos/{p['key']}", by=p["by"], lic=p["lic"], page=p["page"])

    out = []
    for s in STOPS:
        x, z, up = s["at"]
        row = dict(id=s["id"], x=x, z=z, up=up, dist=s["dist"], az=s["az"], sweep=s["sweep"], el=s["el"], photo=photo(s["photo"]), src=s["src"])
        row |= {k: s[k] for k in ("act", "light") if k in s}
        for lang in ("hr", "en"):
            row[lang] = dict(zip(("name", "when", "who", "text"), s[lang], strict=True))
        out.append(row)
    (zagreb / "guide.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    print(len(out), "stops")


if __name__ == "__main__":
    main()
