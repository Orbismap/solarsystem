# Ideen aus anderen Sonnensystem- und Globus-Viewern

Stand 2026-12-11. Angesehen: [3dsolarsystem.online](https://3dsolarsystem.online/viewer/#/moon) (Voidmode),
[solAR](https://apps.apple.com/ch/app/solar-sonnensystem-in-ar/id1286558019) (das Vorbild),
[NASA Eyes on the Solar System](https://eyes.nasa.gov/apps/solar-system/),
[Planetarium 3D](https://apps.apple.com/app/id1062340434) (Mac), [Solar System Scope](https://www.solarsystemscope.com/).
Globus-Viewer (Google Earth, CesiumJS, NASA Worldview, Windy/earth.nullschool, Stellarium) aus eigener Kenntnis.

Spalte **Wo** sagt, wo es bei uns hingehört: `Körper` = `src/data/bodies.ts`, `Szene` = `src/data/scenes.ts`,
`Extra` = `src/extras/`, `Sim` = `src/sim/`, `Render` = `src/render/`, `UI` = `src/app/`, `Daten` = über
Orbismap/data. **Prio**: A = bald, passt direkt; B = lohnt sich; C = später/groß.

## Schon da

Echte Bahnen und Drehung zur Zeit, Szenen-Chips, gestauchter und maßstabsgetreuer Modus, Zeitleiste mit Tempo,
Infokarte, Finsternis- und Ringschatten, Atmosphären, Nachtlichter, ISS und Tiangong live. Seit 2026-12-11:
zehn Raumsonden auf JPL-Horizons-Bahnen und Missions-Szenen (Artemis II, Perseverance, Juno, Voyager, Parker).

## Zeit und Ereignisse

| Idee | Gesehen bei | Wo | Prio |
|---|---|---|---|
| **Ereignis-Sprünge**: „Nächste Sonnenfinsternis“, „Vollmond“, „Neumond“, „Sonnenwende“, Konjunktionen, Merkur-/Venus-Transit; Kamera fliegt hin und stellt die Zeit | 3dsolarsystem (Space Events, Zeitknöpfe Solstice/Full Moon/Eclipse), NASA Eyes (Featured Stories) | Sim (Ereignissuche über unsere Bahnen) + UI | A |
| **Datum direkt wählen** (Datumsfeld) und Datum/Zeit/Szene in der URL teilen | NASA Eyes (Links mit Zeit, Ziel, Tempo), solAR-Rezension wünscht es | UI + `#earth?t=…` | A |
| **„Mein Geburtstag“**: Planetenstand an einem Tag, Zeitraffer bis heute, als Video speichern | Planetarium 3D (Orbitprint), 3dsolarsystem (Birthday) | Szene + UI (MediaRecorder) | B |
| Zeitleiste ±1 Woche ziehen, Tempo-Stufen 0,01×…1000× | 3dsolarsystem | UI | erledigt ähnlich |
| Kurze **Ereignis-Liste „Demnächst am Himmel“** | 3dsolarsystem, NASA Eyes | UI + Sim | B |

## Missionen und Raumfahrt

| Idee | Gesehen bei | Wo | Prio |
|---|---|---|---|
| **Raumsonden mit echten Flugbahnen** (Voyager, New Horizons, Juno, Europa Clipper, JUICE, Parker, Psyche, Artemis II) aus JPL-Horizons-Tabellen | NASA Eyes | `src/sim/trajectory.ts`, `src/render/craftLayer.ts` | erledigt |
| **Marsmission-Rekonstruktion**: Start, Transfer, Landung (Perseverance/Curiosity), dann Rover-Fahrtweg auf dem Mars | NASA Eyes (Missionen), 3dsolarsystem (Launches) | Szene + Extra; Landeplatz/Fahrtweg als Oberflächen-Extra | A |
| **Bahnansicht einer Mission**: ganze Flugbahn aus einem passenden Bezugssystem (z. B. Erde–Mond-rotierend für Artemis) | NASA Eyes (Trajectory View) | Render (rotierendes Bezugssystem) | B |
| **Mehr Satelliten um die Erde**: Gruppen (Starlink, GPS, Galileo, Wetter), Farbe nach Höhe, Bodenspur | 3dsolarsystem (Satellites), Orbis Karten (Satelliten-Layer) | Extra, Daten schon im Live-Speicher | A |
| **Satelliten um andere Körper** (Mars Reconnaissance Orbiter, LRO um den Mond) | NASA Eyes | Extra mit Anker `mars`/`moon` | B |
| **Raketenstarts** als Ereignis mit Aufstiegsbahn | 3dsolarsystem (Launches, Rocketry) | Extra + Daten | C |
| Selbst fliegen (Tastatur, Umlauf-Assistent) | Planetarium 3D, 3dsolarsystem (Fly Mode) | Render (Kamera-Modus) | C |

## Mehr Himmelskörper

| Idee | Gesehen bei | Wo | Prio |
|---|---|---|---|
| **Asteroidengürtel und Kuipergürtel** als Punktwolke, erdnahe Asteroiden einzeln | 3dsolarsystem (Asteroids), NASA Eyes (Asteroid Watch) | Render (Instanzen) + Daten (MPC) | A |
| **Kometen** mit Schweif (immer von der Sonne weg), z. B. 3I/ATLAS | NASA Eyes | Körper + Render | B |
| Weitere Zwergplaneten/Asteroiden: Vesta, Pallas, Hygiea, Eris, Makemake, Haumea, Sedna | Planetarium 3D | Körper | B |
| **Sternbilder** mit Linien und Namen, helle Sterne als echte Punkte statt nur Textur | 3dsolarsystem (Constellations), Stellarium | Render + Daten (HYG-Katalog) | B |
| Tiefer Himmel: Milchstraße von außen, nahe Sterne, Messier-Objekte | 3dsolarsystem (Deep Space), Solar System Scope | Szene | C |

## Wissen und Lernen

| Idee | Gesehen bei | Wo | Prio |
|---|---|---|---|
| **Größenvergleich**: Körper nebeneinander stellen (Erde neben Jupiter, Mond neben Europa) | NASA Eyes, solAR (Maßstab) | Szene mit eigenem Layout | A |
| **Messwerkzeug**: Entfernung zwischen zwei Körpern, Lichtlaufzeit | Solar System Scope (Distance Meter), solAR (Lineal-Knopf) | UI + Sim | A |
| Live-Telemetrie in der Infokarte: Phasenwinkel, Beleuchtung %, scheinbarer Durchmesser von der Erde, Elongation | 3dsolarsystem (Science Mode) | UI + Sim | A |
| **Geführte Touren / Geschichten** („Wie entsteht eine Finsternis?“, „Warum Jahreszeiten?“) | NASA Eyes (Stories), 3dsolarsystem (Documentary, For teachers) | Szene + Texte | B |
| Ausführliche Artikel je Körper (Aufbau, Missionen, Geschichte) | Solar System Scope (Spacepedia) | Körper `info` erweitern | B |
| Berühmte Fotos am richtigen Ort und zur richtigen Zeit (Pale Blue Dot, Earthrise) | 3dsolarsystem (Famous Photos) | Extra | C |
| Magnetosphäre, Sonnenwind | 3dsolarsystem (Magnetosphere) | Render | C |

## Auf der Oberfläche (Globus-Teil)

| Idee | Gesehen bei | Wo | Prio |
|---|---|---|---|
| **Auf dem Mond / Mars laufen** (Ich-Perspektive auf Gelände) | 3dsolarsystem (Walk on the Moon/Mars) | Render; Orbis hat schon „Laufen“ auf der Karte | B |
| **Echtes Gelände**: Höhendaten für Mond (LOLA), Mars (MOLA), Erde; Kacheln statt einer Kugeltextur beim Heranzoomen | Google Earth, CesiumJS, NASA Trek | Render (Kachel-Globus) + Daten | B (Grundlage für alles Nahe). Globale Höhen und Körperformen seit 2026-12-11 (`relief`, `shape`); offen: Kacheln beim Heranzoomen, Erde, Venus ohne Wolken, Deimos und die übrigen Monde |
| **Orte und Landeplätze**: Apollo-Landestellen, Rover, Krater/Vulkane mit Namen (IAU-Gazetteer) | NASA Trek, Google Earth | Extra (Oberflächen-Marker) | A |
| **Himmel vom Standort**: auf einen Ort der Erde stellen und den Himmel sehen | Stellarium, solAR-Rezension, 3dsolarsystem (Look at the sky) | Szene + Kamera | B |
| **Live-Erdbilder**: Wolken von heute (GOES/Himawari/Meteosat), Wetter und Wind auf dem Globus | NASA Worldview, Windy, earth.nullschool | Extra; Daten liegen in Orbis Wetter/Karten | B |
| Tag-Nacht-Grenze und Sonnenstand als Overlay mit Uhrzeit pro Ort | Google Earth, Zeitzonen-Karten | Render | B |
| Polarlichter-Vorhersage als Oval | Orbis Karten (Polarlichter-Layer) | Extra | C |

## Darstellung und Bedienung

| Idee | Gesehen bei | Wo | Prio |
|---|---|---|---|
| **Suche** nach jedem Objekt (Taste `/`) | 3dsolarsystem, NASA Eyes, Solar System Scope | UI | A |
| **Ebenen-Schalter**: Bahnen, Beschriftungen, Satelliten, Sternbilder, Asteroiden, Milchstraße | 3dsolarsystem (Show in the scene), NASA Eyes (Layers) | UI | A (teils da) |
| **Lichtmodus**: Nachtseite aufhellen („Taschenlampe“) | NASA Eyes (Light modes) | Render | A |
| **Foto-Modus**: UI ausblenden, Bild speichern | 3dsolarsystem (Photo Mode), Planetarium 3D | UI | B |
| Ruhige Musik / Klangteppich | 3dsolarsystem (Ambient, Music) | UI | C |
| VR / AR (Sonnensystem ins Zimmer stellen) | solAR, 3dsolarsystem (VR) | WebXR | C |
| Bildschirmschoner-/Kiosk-Modus mit Kamerafahrten | 3dsolarsystem, Planetarium 3D (Touren) | Szene | C |
| Ladebildschirm mit Fakten, schrittweises Nachladen | 3dsolarsystem | UI | erledigt ähnlich (2k → 8k) |

## Vorschlag für die nächsten Schritte

1. ~~**Tabellen-Bahnmodell + Raumsonden**~~ erledigt; als Nächstes darauf: Marsmission mit Landeplatz und Rover-Fahrtweg.
2. **Ereignis-Sprünge** (Finsternisse, Mondphasen, Konjunktionen) und **Datum/Szene in der URL**.
3. **Suche, Ebenen-Schalter, Lichtmodus, Messwerkzeug**: kleine Dinge, große Wirkung.
4. **Satellitengruppen** um die Erde aus den schon vorhandenen TLE-Daten.
5. **Größenvergleich** als eigene Szene.
6. Danach der Globus-Teil: Kachel-Gelände für Mond und Mars, Landeplätze, Laufen.
