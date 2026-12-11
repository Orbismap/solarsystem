/**
 * Spacecraft with real trajectories. The path of each one is a table in public/trajectories/<id>.json, written by
 * scripts/fetch-trajectories.mjs from JPL Horizons (add the Horizons id and span there, then run the script).
 * Adding a craft = an entry here and one in the script.
 */
export interface Spacecraft {
  id: string;
  name: string;
  /** Label colour (not blue: blue marks the selection; not amber: amber is time). */
  color: string;
  agency: string;
  /** Shown under the name; default "Raumsonde". */
  kind?: string;
  /** Launch, ISO date. */
  launch: string;
  text: string;
}

export const SPACECRAFT: Spacecraft[] = [
  {
    id: 'voyager-1',
    name: 'Voyager 1',
    color: '#e9eef6',
    agency: 'NASA',
    launch: '1977-09-05',
    text: 'Flog 1979 an Jupiter und 1980 an Saturn vorbei und verließ 2012 als erste Sonde die Heliosphäre. Das am weitesten entfernte Objekt, das Menschen gebaut haben.',
  },
  {
    id: 'voyager-2',
    name: 'Voyager 2',
    color: '#cdbdff',
    agency: 'NASA',
    launch: '1977-08-20',
    text: 'Die einzige Sonde, die alle vier Riesenplaneten besucht hat: Jupiter 1979, Saturn 1981, Uranus 1986 und Neptun 1989. Seit 2018 im interstellaren Raum.',
  },
  {
    id: 'new-horizons',
    name: 'New Horizons',
    color: '#ffb7a6',
    agency: 'NASA',
    launch: '2006-01-19',
    text: 'Holte sich 2007 Schwung an Jupiter, flog 2015 als erste Sonde an Pluto und Charon vorbei und 2019 am Kuipergürtel-Objekt Arrokoth.',
  },
  {
    id: 'juno',
    name: 'Juno',
    color: '#7fe0c4',
    agency: 'NASA',
    launch: '2011-08-05',
    text: 'Erreichte Jupiter im Juli 2016. Auf langgestreckten Bahnen über die Pole streift sie bei jedem Umlauf die Wolken in wenigen tausend Kilometern Höhe.',
  },
  {
    id: 'mars-2020',
    name: 'Perseverance',
    color: '#ff9a72',
    agency: 'NASA, Mars 2020',
    launch: '2020-07-30',
    text: 'Brachte den Rover Perseverance und den Hubschrauber Ingenuity zum Mars. Landung im Jezero-Krater am 18. Februar 2021; die Bahn endet kurz vor dem Eintritt in die Atmosphäre.',
  },
  {
    id: 'parker',
    name: 'Parker Solar Probe',
    color: '#ff7aa2',
    agency: 'NASA',
    launch: '2018-08-12',
    text: 'Kommt der Sonne näher als je eine Sonde zuvor: seit Ende 2024 bis auf 6,1 Mio. km an die Oberfläche, mit fast 700.000 km/h. Sieben Vorbeiflüge an der Venus haben die Bahn dafür verkleinert.',
  },
  {
    id: 'juice',
    name: 'JUICE',
    color: '#b8e68f',
    agency: 'ESA',
    launch: '2023-04-14',
    text: 'Jupiter Icy Moons Explorer: holt sich Schwung an Mond, Erde und Venus, erreicht Jupiter 2031 und soll später als erste Sonde einen fremden Mond umkreisen, Ganymed.',
  },
  {
    id: 'psyche',
    name: 'Psyche',
    color: '#d9aaff',
    agency: 'NASA',
    launch: '2023-10-13',
    text: 'Fliegt mit Ionenantrieb zum Metall-Asteroiden (16) Psyche, vielleicht dem Kern eines zerbrochenen Kleinplaneten. Schwung am Mars 2026, Ankunft 2029.',
  },
  {
    id: 'europa-clipper',
    name: 'Europa Clipper',
    color: '#f7c4e2',
    agency: 'NASA',
    launch: '2024-10-14',
    text: 'Fliegt über Mars (2025) und Erde (2026) zu Jupiter, Ankunft 2030. Soll dann fast 50-mal nah an Europa vorbeifliegen und den Ozean unter ihrem Eis untersuchen.',
  },
  {
    id: 'artemis-2',
    name: 'Artemis II',
    color: '#ffffff',
    agency: 'NASA',
    kind: 'Raumschiff Orion',
    launch: '2026-04-01',
    text: 'Der erste bemannte Flug zum Mond seit 1972: vier Astronauten umrundeten in der Orion-Kapsel den Mond und kehrten nach knapp zehn Tagen zur Erde zurück.',
  },
];

export const CRAFT = new Map(SPACECRAFT.map((c) => [c.id, c]));
