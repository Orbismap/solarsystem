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

## Erweitern

| Was | Wo |
|---|---|
| Neuer Körper (Mond, Zwergplanet, Komet) | `src/data/bodies.ts` |
| Neue Ansicht | `src/data/scenes.ts` |
| Raumsonde mit Horizons-Bahn | Eintrag in `src/data/spacecraft.ts` und in `CRAFT` in `scripts/fetch-trajectories.mjs`, Skript laufen lassen |
| Missions-Szene | Szene mit `mission`, `time` und `craft` in `src/data/scenes.ts` |
| Satelliten, Missionspfade, Markierungen | ein Extra in `src/extras/`, in `src/extras/index.ts` eintragen und in der Szene unter `extras` nennen |
| Neues Bahnmodell für Körper | eine weitere Variante von `OrbitModel` in `src/sim/orbits.ts` |

## Quellen

- Texturen: [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0), nach NASA-Daten.
- Bahnelemente: JPL Solar System Dynamics, Meeus „Astronomical Algorithms“, IAU WGCCRE 2015.
- Raumsonden: [NASA/JPL Horizons](https://ssd.jpl.nasa.gov/horizons/).
- Raumstationen: [CelesTrak](https://celestrak.org/) über den Orbis-Live-Speicher, [satellite.js](https://github.com/shashwatak/satellite-js).
