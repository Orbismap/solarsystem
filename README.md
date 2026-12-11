# Orbis Sonnensystem

Sonne, Planeten, Zwergplaneten und ihre großen Monde in 3D, zur echten oder einer frei gewählten Zeit.
Teil von [Orbis](https://maps.maltee.dev); läuft auf https://solar.maltee.dev.

```bash
pnpm install
pnpm dev
```

## Was drin ist

- **Echte Bahnen:** Planeten nach den JPL-Näherungselementen (1800–2050), der Mond nach Meeus, die Galileischen
  Monde nach Meeus' Kurztheorie, weitere Monde nach mittleren Bahnelementen in der Äquatorebene ihres Planeten.
- **Echte Drehung:** IAU-Rotationsmodelle (Pol und Nullmeridian), gebundene Rotation für die übrigen Monde. Tag und
  Nacht, Jahreszeiten und Mondphasen stimmen zur gewählten Zeit.
- **Licht und Schatten:** Finsternisse mit Halbschatten (Mond auf Erde, Galileische Monde auf Jupiter), Ringschatten
  auf Saturn und Saturnschatten auf den Ringen, Nachtlichter der Erde, Atmosphären mit Streulicht.
- **Szenen:** von der Übersicht bis zum einzelnen Planeten; Größen und Abstände werden je Szene gestaucht,
  „Maßstabsgetreu“ im Menü zeigt die echten Verhältnisse.
- **Gestalt und Relief:** Merkur, Mond, Mars, Phobos, Ceres, Pluto und Charon tragen ihre gemessenen Höhen (Laser- und
  Stereo-Höhenmodelle der Missionen): Berge und Becken heben die Oberfläche, Krater werfen Licht und Schatten. Erde und
  Mars sind abgeplattet, Monde wie Mimas, Enceladus, Io oder Miranda haben ihre dreiachsige Form aus dem IAU-Bericht.
  „Relief überhöht“ im Menü zeigt die Höhen zehnfach.
- **Raumstationen:** ISS und Tiangong um die Erde, live aus CelesTrak-Bahnelementen (SGP4).
- **Raumsonden:** Voyager 1 und 2, New Horizons, Juno, Perseverance (Mars 2020), Parker Solar Probe, JUICE, Psyche,
  Europa Clipper und Artemis II auf ihren echten Bahnen aus JPL Horizons. Missions-Szenen springen an den passenden
  Zeitpunkt (Artemis II am Mond, Juno am Jupiter, Voyager an den Riesenplaneten …).

## Raumsonden-Bahnen

`node scripts/fetch-trajectories.mjs [id …]` holt die Bahnen aus JPL Horizons und schreibt `public/trajectories/<id>.json`.
Gespeichert sind Zustandsvektoren (Ort und Geschwindigkeit), zwischen denen die App kubisch interpoliert; das Skript
legt Stützstellen nur dort dichter, wo die Bahn sich krümmt (Vorbeiflüge bis auf die Minute, Reiseabschnitte alle
paar Wochen). Innerhalb der Einflusssphäre eines Planeten oder des Mondes ist die Bahn relativ zu diesem Körper
gespeichert: Die App rechnet Planeten mit Näherungselementen (Jupiter liegt dabei bis zu einer Million Kilometer
daneben), so umkreist Juno trotzdem genau den Jupiter, den man sieht. An den Übergängen gleicht die App den
Unterschied über einige Wochen aus.

## Höhenmodelle

`python3 scripts/fetch-relief.py [id …]` (numpy, Pillow) holt die Höhenmodelle von NASA und USGS und schreibt je Körper
`<id>_height` (Verschiebung der Kugel, 1024×512) und `<id>_normal` (Licht und Schatten, 2k und 8k) nach
`public/textures/`. Die großen USGS-Dateien (bis 620 MB) liest das Skript nur zeilenweise über HTTP-Bereiche, so dass je
Körper etwa 100 MB übertragen werden. Es gibt die Werte für `relief` in `src/data/bodies.ts` aus. Gespeichert ist nur,
was die Form (`shape` oder `flattening`) nicht erklärt; Modelle, die den Radius messen (Ceres, Mars), verlieren dabei
ihre Abplattung, die die App über die Form zeichnet.

## Erweitern

| Was | Wo |
|---|---|
| Neuer Körper (Mond, Zwergplanet, Komet) | `src/data/bodies.ts` |
| Neue Ansicht | `src/data/scenes.ts` |
| Raumsonde mit Horizons-Bahn | Eintrag in `src/data/spacecraft.ts` und in `CRAFT` in `scripts/fetch-trajectories.mjs`, Skript laufen lassen |
| Missions-Szene | Szene mit `mission`, `time` und `craft` in `src/data/scenes.ts` |
| Satelliten, Missionspfade, Markierungen | ein Extra in `src/extras/`, in `src/extras/index.ts` eintragen und in der Szene unter `extras` nennen |
| Höhenmodell für einen Körper | Eintrag in `BODIES` in `scripts/fetch-relief.py`, Skript laufen lassen, `relief` in `src/data/bodies.ts` |
| Neues Bahnmodell für Körper | eine weitere Variante von `OrbitModel` in `src/sim/orbits.ts` |

## Quellen

- Texturen: [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0), nach NASA-Daten.
- Bahnelemente: JPL Solar System Dynamics, Meeus „Astronomical Algorithms“, IAU WGCCRE 2015.
- Raumsonden: [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/).
- Höhen: Mond LRO/LOLA ([NASA SVS CGI Moon Kit](https://svs.gsfc.nasa.gov/4720)), Mars MGS/MOLA
  ([PDS Geosciences](https://pds-geosciences.wustl.edu/missions/mgs/megdr.html)), Merkur MESSENGER, Ceres Dawn (DLR),
  Pluto und Charon New Horizons, Phobos Mars Express HRSC (Willner et al.), alle über
  [USGS Astrogeology](https://astrogeology.usgs.gov/). Körperformen: IAU WGCCRE 2015.
- Raumstationen: [CelesTrak](https://celestrak.org/) über den Orbis-Live-Speicher, [satellite.js](https://github.com/shashwatak/satellite-js).
