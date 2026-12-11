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

## Erweitern

| Was | Wo |
|---|---|
| Neuer Körper (Mond, Zwergplanet, Komet) | `src/data/bodies.ts` |
| Neue Ansicht | `src/data/scenes.ts` |
| Satelliten, Raumsonden, Missionspfade, Markierungen | ein Extra in `src/extras/`, in `src/extras/index.ts` eintragen und in der Szene unter `extras` nennen |
| Neues Bahnmodell (Ephemeriden-Tabelle, Horizons) | eine weitere Variante von `OrbitModel` in `src/sim/orbits.ts` |

## Quellen

- Texturen: [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0), nach NASA-Daten.
- Bahnelemente: JPL Solar System Dynamics, Meeus „Astronomical Algorithms“, IAU WGCCRE 2015.
- Raumstationen: [CelesTrak](https://celestrak.org/) über den Orbis-Live-Speicher, [satellite.js](https://github.com/shashwatak/satellite-js).
