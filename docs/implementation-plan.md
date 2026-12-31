# Plan izvedbe: od karte do digitalnog blizanca

Stanje 31. 12. 2026. Za nastavak s bilo kojeg računa. Radi se redom, svaka faza je jedan ili više malih PR-ova, i svaki se
spaja kad je CI zelen. Popis pojedinih zgrada i pravila rada su u
[issueu 76](https://github.com/jurecerkez-code/zagreb-map/issues/76).

**Kako početi:** otvori sesiju na ovom repou i napiši „Pročitaj `docs/implementation-plan.md` i issue 76 i radi redom od faze 1”.
Za pisanje u repo drugi račun mora biti dodan u Settings → Collaborators. Bez toga može čitati, klonirati i napraviti fork.

## Što je već gotovo

- Dva izgleda: Foto (uvijek stvaran prikaz) i Classic.
- Cijeli grad (oko 30 MB) stigne prije otvaranja, na sporoj vezi najviše 45 s čekanja, a ostatak dolazi iza toga. Drugi posjet skida oko 20 KB.
- Karta i na najsporijem uređaju ostavlja dvije trećine vremena gumbima (`web/quality.js`, `restOf`).
- Tura gleda Kamenita vrata, a ne susjedni krov. Suncobrani na Dolcu imaju šestinski uzorak.

## Faza 0: mjerenje na pravim uređajima (prvo, jer određuje ostalo)

Sve dosad je mjereno na stroju bez grafičke kartice. Zato se ne zna koliko karta stvarno trza na računalu i mobitelu.

- Dodati `?perf=1`: mali ispis na ekranu i gumb „Kopiraj” sa slikama u sekundi (medijan i najgorih 1 %), najdužim zastojem,
  gustoćom piksela, brojem crtanja i imenom grafičke kartice. Ništa se ne šalje, vlasnik sam zalijepi rezultat.
- Četiri scenarija od po 20 s: okretanje, let na drugi kraj grada, zumiranje do ulice i natrag, vožnja tramvajem.
- **Gotovo kad:** postoje brojke s jednog računala, jednog iPhonea i jednog Androida, upisane u issue 76.

## Faza 1: glatko kretanje i zumiranje bez gubitka kvalitete

1. **Prvi pogled na novi dio grada.** Datoteke su tu, ali ih grafička kartica prvi put prima tek kad uđu u kadar. Provjeriti fazom 0,
   pa ih poslati kartici iza trake učitavanja, u malim obrocima (`liftCurtain` u `web/app.js`).
2. **Promjena razine detalja** (`updateLods`): najviše nekoliko milisekundi posla po slici, ostatak u sljedećoj.
3. **Snimka iz zraka** (`clipmap`): oštri kvadrati se traže unaprijed u smjeru kretanja, a stari stoje dok novi ne stignu.
4. **Gustoća piksela** (`makeQuality`): na zumiranju se ne spušta dok se ne potvrdi da uređaj stvarno ne stiže.
- **Gotovo kad:** na računalu s grafičkom karticom medijan je 60 slika u sekundi, na mobitelu barem 30, nijedan zastoj nije dulji od 100 ms
  u sva četiri scenarija, a slika se nakon zaustavljanja izoštri unutar pola sekunde.

## Faza 2: AR „Na tvom stolu”

Provjereno 31. 12. 2026. u pregledniku na računalu (`web/table.html`):
- Maketa je krug od samo **1,7 km** (`RADIUS = 850` u `pipeline/s33_table.py`). Sve izvan toga ne postoji, pa nema ni većine grada.
- Sve kuće zajedno imaju oko 255.000 trokuta. Pojednostavljivanje izbliza **kida krovove i zidove**, pa kuće izgledaju razbijeno i kao da fale.
- Na pravom mobitelu nije provjereno. iPhone koristi drugu datoteku (`table.usdz`), koja može izgledati drukčije.

Posao:
1. Prebrojiti kuće u krugu na karti i u maketi, ispisati svaku koja nedostaje i zašto. Taj broj postaje test.
2. Umjesto općeg pojednostavljivanja graditi svaku kuću iz njezina tlocrta i pravog krova (LoD2), tako da zidovi i krov ostanu cijeli.
3. Dodati posebno modelirane zgrade s karte koje sada nisu u maketi (HNK, Mimara, Umjetnički paviljon i ostale u krugu).
4. Ponuditi izbor: središte grada, cijeli grad s manje detalja, ili jedna zgrada velika na stolu (katedrala, HNK, Arena).
5. Isprobati na iPhoneu i Androidu.
- **Gotovo kad:** u maketi je 100 % kuća svog područja, nijedan krov nije pokidan, datoteka ostaje do 15 MB, a vlasnik ju je vidio na svom mobitelu.

## Faza 3: „Watch the city grow” kao film

1. Tijekom cijelog filma se može okretati, micati i zumirati, a film teče dalje. Gumb vraća filmsku kameru.
2. Isti stvarni izgled kao Foto: svjetlo, sjene, pročelja i krovovi i kad kuća padne na mjesto.
3. Režija: nekoliko kadrova po razdobljima (Gradec i Kaptol, Donji grad, tvornice, Novi Zagreb, danas), s mekim prijelazima i svjetlom koje se mijenja.
4. Prašina, sjena i zvuk pri padu kuće, a uz poznate zgrade ime i godina.
5. Kuće bez poznate godine ostaju jasno označene. Godine se ne izmišljaju.
- **Gotovo kad:** film od početka do kraja drži ciljeve iz faze 1 i dok se zumira, i nema skoka slike na početku, pauzi i kraju.

## Faza 4: digitalna tura

1. Kamera sama provjeri da nije u kući i da joj krov ne zaklanja mjesto. Ako je, traži najbliži slobodan kut (`stand` u `web/guide.js`).
2. Test za svih 19 stanica, na početku, sredini i kraju pokreta, za uski, obični i široki ekran. Pantovčak i Sljeme pogledati i okom.
3. Sljedeća stanica se pripremi dok traje sadašnja, pa let nema čekanja.
- **Gotovo kad:** test prolazi za sve stanice i širine, a tura ide od prve do zadnje bez zastoja duljeg od 100 ms.

## Faza 5: tramvaj

1. Usporediti unutrašnjost s fotografijama pravog TMK 2200: sjedala, rukohvati, stakla, ekrani, vozačka kabina.
2. Pogled kroz prozor: pročelja uz prugu u najvećoj kvaliteti, unaprijed pripremljena za sljedećih nekoliko stotina metara.
3. Kretanje i kočenje, zavoji, zvuk i najave stanica bez trzaja kamere.
4. Pravi položaji uživo: ZET-ov poslužitelj odbija GitHubove strojeve, pa objavljena stranica vozi po voznom redu.
   Treba mali posrednik na drugom poslužitelju (odluka vlasnika, traži račun kod nekog pružatelja).
- **Gotovo kad:** vožnja kroz središte drži ciljeve iz faze 1, a usporedba s fotografijama je u PR-u.

## Faza 6: stvarni izgled izbliza

Iz zraka grad izgleda dobro, a s ulice mnoga pročelja su tipska.

1. Zgrade koje imaju fotografiju, a još nisu modelirane (popis u issueu 76).
2. Ulice kojima se najviše prolazi: Ilica, Trg, Tkalčićeva, Zrinjevac, Praška, Savska.
3. Sudovi i hoteli za koje nema slobodne fotografije: treba ih snimiti.
4. Pravi krovovi i zračne snimke: u postavkama okruženja dopustiti domene navedene u issueu 76.

## Što vrijedi u svakoj fazi

- Ništa se ne izmišlja: što je tipsko ili nepoznato, tako i piše.
- Svaka promjena izgleda ima usporednu sliku prije i poslije u PR-u.
- Granice u `scripts/perf-budget.json` i `scripts/load-gates.mjs` dižu se samo uz objašnjenje u PR-u.
- Snimke Google Eartha ne ugrađuju se (licenca). Objavljene mape verzija u `web/data/` ne mijenjaju se i ne brišu.
