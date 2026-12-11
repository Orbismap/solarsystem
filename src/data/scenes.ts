import type { Layout } from '../render/layout';

/**
 * A scene is a view onto the one simulated solar system: which body the camera circles, which bodies it frames,
 * how sizes and distances are drawn, how fast time runs, and which extras (satellites, mission paths …) are mounted.
 * Adding a scene – say a Mars mission replay – means adding an entry here and, if needed, an extra in src/extras/.
 */
export interface Scene {
  id: string;
  name: string;
  /** Body the camera orbits. */
  focus: string;
  /** Bodies that must fit in the first view (besides the focus). */
  frame: string[];
  /** Bodies shown in the chip preview, in order. */
  chip: string[];
  layout: Layout;
  /** Planets whose moons are shown (in the overviews moons would crowd the planets). */
  moonsOf: string[];
  /** Camera elevation above the focus' orbit plane, degrees. */
  elevation: number;
  /** Default time speed, sim seconds per real second. */
  speed: number;
  /** Length of the time bar, days. */
  span: number;
  /** Ids of extras (src/extras) mounted with the scene. */
  extras?: string[];
  /** Missions start at their own moment (ISO, UTC); other scenes keep the current time. */
  time?: string;
  mission?: true;
  /** Spacecraft the mission is about (data/spacecraft.ts): only these are shown, with their labels first. */
  craft?: string[];
}

const PLANET: Layout = { helioQ: 1, moonQ: 0.35, planetBoost: 1, sunBoost: 1 };
const OVERVIEW: Layout = { helioQ: 0.5, moonQ: 0.4, planetBoost: 450, sunBoost: 40 };

export const SCENES: Scene[] = [
  { id: 'system', name: 'Sonnensystem', focus: 'sun', frame: ['neptune'], chip: ['sun', 'mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn'], layout: OVERVIEW, moonsOf: [], elevation: 28, speed: 86400 * 20, span: 3 * 365.25 },
  { id: 'inner', name: 'Inneres Sonnensystem', focus: 'sun', frame: ['mars'], chip: ['sun', 'mercury', 'venus', 'earth', 'mars'], layout: OVERVIEW, moonsOf: [], elevation: 35, speed: 86400 * 4, span: 365.25 },
  { id: 'sun', name: 'Sonne', focus: 'sun', frame: [], chip: ['sun'], layout: PLANET, moonsOf: [], elevation: 10, speed: 3600 * 6, span: 27 },
  { id: 'mercury', name: 'Merkur', focus: 'mercury', frame: [], chip: ['mercury'], layout: PLANET, moonsOf: ['mercury'], elevation: 12, speed: 3600 * 12, span: 88 },
  { id: 'venus', name: 'Venus', focus: 'venus', frame: [], chip: ['venus'], layout: PLANET, moonsOf: ['venus'], elevation: 12, speed: 3600 * 12, span: 225 },
  { id: 'earth', name: 'Erde & Mond', focus: 'earth', frame: ['moon'], chip: ['earth', 'moon'], layout: PLANET, moonsOf: ['earth'], elevation: 18, speed: 3600 * 4, span: 29.53, extras: ['stations'] },
  { id: 'mars', name: 'Mars & Monde', focus: 'mars', frame: ['deimos'], chip: ['mars', 'phobos', 'deimos'], layout: PLANET, moonsOf: ['mars'], elevation: 18, speed: 1800, span: 7 },
  { id: 'jupiter', name: 'Jupiter & Monde', focus: 'jupiter', frame: ['callisto'], chip: ['io', 'europa', 'jupiter', 'ganymede', 'callisto'], layout: PLANET, moonsOf: ['jupiter'], elevation: 14, speed: 3600 * 3, span: 16.7 },
  { id: 'saturn', name: 'Saturn & Monde', focus: 'saturn', frame: ['titan'], chip: ['mimas', 'tethys', 'saturn', 'rhea', 'titan'], layout: PLANET, moonsOf: ['saturn'], elevation: 16, speed: 3600 * 3, span: 16 },
  { id: 'uranus', name: 'Uranus & Monde', focus: 'uranus', frame: ['oberon'], chip: ['miranda', 'ariel', 'uranus', 'titania', 'oberon'], layout: PLANET, moonsOf: ['uranus'], elevation: 16, speed: 3600 * 2, span: 13.5 },
  { id: 'neptune', name: 'Neptun & Triton', focus: 'neptune', frame: ['triton'], chip: ['neptune', 'triton'], layout: PLANET, moonsOf: ['neptune'], elevation: 16, speed: 3600 * 2, span: 5.9 },
  { id: 'pluto', name: 'Pluto & Charon', focus: 'pluto', frame: ['charon'], chip: ['pluto', 'charon'], layout: PLANET, moonsOf: ['pluto'], elevation: 20, speed: 3600 * 2, span: 6.4 },
  { id: 'ceres', name: 'Ceres', focus: 'ceres', frame: [], chip: ['ceres'], layout: PLANET, moonsOf: ['ceres'], elevation: 12, speed: 900, span: 1 },
  { id: 'sun-earth-moon', name: 'Sonne, Erde & Mond', focus: 'sun', frame: ['earth'], chip: ['sun', 'earth', 'moon'], layout: { helioQ: 0.5, moonQ: 0.3, planetBoost: 900, sunBoost: 60 }, moonsOf: ['earth'], elevation: 30, speed: 86400 * 2, span: 365.25 },
  // missions: spacecraft on their real paths (data/spacecraft.ts), starting at the moment worth watching
  { id: 'artemis-2', name: 'Artemis II', mission: true, craft: ['artemis-2'], time: '2026-04-02T02:00:00Z', focus: 'earth', frame: ['moon'], chip: ['earth', 'moon'], layout: PLANET, moonsOf: ['earth'], elevation: 24, speed: 3600, span: 9 },
  { id: 'perseverance', name: 'Perseverance zum Mars', mission: true, craft: ['mars-2020'], time: '2020-07-30T13:00:00Z', focus: 'sun', frame: ['mars'], chip: ['earth', 'mars'], layout: OVERVIEW, moonsOf: [], elevation: 35, speed: 86400 * 2, span: 205 },
  { id: 'juno', name: 'Juno am Jupiter', mission: true, craft: ['juno'], time: '2016-08-24T00:00:00Z', focus: 'jupiter', frame: ['callisto'], chip: ['jupiter', 'io', 'europa'], layout: PLANET, moonsOf: ['jupiter'], elevation: 24, speed: 3600 * 3, span: 53.5 },
  { id: 'voyager', name: 'Voyager 1 & 2', mission: true, craft: ['voyager-1', 'voyager-2'], time: '1977-08-25T00:00:00Z', focus: 'sun', frame: ['neptune'], chip: ['jupiter', 'saturn', 'uranus', 'neptune'], layout: OVERVIEW, moonsOf: [], elevation: 40, speed: 86400 * 30, span: 12 * 365.25 },
  { id: 'parker', name: 'Parker an der Sonne', mission: true, craft: ['parker'], time: '2024-12-01T00:00:00Z', focus: 'sun', frame: ['venus'], chip: ['sun', 'mercury', 'venus'], layout: { helioQ: 1, moonQ: 0.4, planetBoost: 200, sunBoost: 1 }, moonsOf: [], elevation: 30, speed: 43200, span: 88 },
];

export const sceneById = (id: string) => SCENES.find((s) => s.id === id);
