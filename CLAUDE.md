# Orbis Sonnensystem

- Orbis-App wie Wetter/Find/Bahn/Tanken, eigenes Repo, läuft auf solar.maltee.dev. Menü, Logo, Icons und Tokens kommen
  aus Orbismap/orbis (`src/ui/`): nur diese Bausteine verwenden, nichts nachbauen. Das Menü (OrbisHud) ist auf Desktop
  und Handy da; eingeklappt ist es das Mini-Hub.
- Design nach Orbis DESIGN.md: Systemschrift, tabellarische Ziffern, dunkel. Blau (`--limb`) = Auswahl, Bernstein
  (`--now`) = nur Zeit. Klassen mit Präfix `sol-`.
- Aufbau: `src/sim` rechnet (km, Ekliptik J2000, Float64), `src/render/layout.ts` entscheidet, wie groß und wie weit
  etwas gezeigt wird, `src/render` zeichnet relativ zu einem wandernden Ursprung. Neue Körper → `src/data/bodies.ts`,
  neue Ansichten → `src/data/scenes.ts`, Satelliten/Markierungen → ein Extra in `src/extras/`.
- Relief: `shape`/`flattening` streckt die Kugel (`bodyView.ts`), `relief` lädt `<id>_height` (Verschiebung) und
  `<id>_normal` (Schattierung) aus `scripts/fetch-relief.py`. Höhen relativ zur Form, Mittel 0.
- Raumsonden: Bahn-Tabellen aus JPL Horizons (`scripts/fetch-trajectories.mjs` → `public/trajectories/`), Rechnung in
  `src/sim/trajectory.ts`, Darstellung in `src/render/craftLayer.ts` (eigene Ebene, keine Extras: sie müssen in jedem
  Layout zwischen Sonnen- und Planetenstauchung überblenden). Neue Sonde: `src/data/spacecraft.ts` + Skript.
- Texturen in `public/textures/{2k,8k}` als WebP; Quelle Solar System Scope (CC BY 4.0), Quellenangabe im Menü halten.
- Paketmanager pnpm.
