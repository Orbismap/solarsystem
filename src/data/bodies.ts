import type { OrbitModel, Rotation } from '../sim/orbits';

/**
 * The catalogue of bodies. Everything the scene draws comes from here: adding a moon, a dwarf planet or a spacecraft
 * is a new entry, not new rendering code. Orbits and rotations are physical (km, degrees, IAU models); how big and
 * how far things appear is decided later by the layout (render/layout.ts).
 */
export type BodyKind = 'star' | 'planet' | 'dwarf' | 'moon';

export interface Atmosphere {
  /** Scattering colour on the day side and towards the terminator. */
  day: string;
  dusk: string;
  /** Shell height as a fraction of the radius. */
  height: number;
  strength: number;
}

export interface Ring {
  inner: number; // km
  outer: number; // km
  texture: string;
}

/** Surface look: photo textures (two tiers) or a procedural surface built from a detail texture and noise. */
export type Look =
  | {
      kind: 'texture';
      map: string;
      /** Name of the 8k tier if one exists (public/textures/8k). */
      hi?: boolean;
      night?: string;
      clouds?: string;
      normal?: string;
      specular?: string;
    }
  | {
      kind: 'procedural';
      /** Dark and light surface colour. */
      tint: [string, string];
      /** Greyscale relief borrowed from a photo texture, rotated by `seed` so no two moons look alike. */
      detail?: 'moon' | 'mercury';
      /** 0 = only noise, 1 = only the detail texture. */
      detailMix?: number;
      noise?: number;
      seed?: number;
      /** Iapetus: one hemisphere dark. */
      twoTone?: number;
    };

export interface Body {
  id: string;
  name: string;
  kind: BodyKind;
  parent?: string;
  radius: number; // equatorial, km
  /** Polar flattening (Saturn 0.098). */
  flattening?: number;
  /**
   * Triaxial shape from the IAU report, km: a along the prime meridian (on locked moons towards the parent), b, and
   * the polar radius c. `radius` stays the size the layout works with; the drawn body is stretched to these.
   */
  shape?: [number, number, number];
  /**
   * Real topography (scripts/fetch-relief.py): textures `<id>_height` and `<id>_normal`. Heights in km relative to
   * the shape, as stored in the 8-bit height map; `slope` is the factor the normal map's slopes were stored with.
   */
  relief?: { min: number; max: number; slope: number };
  orbit: OrbitModel;
  rotation?: Rotation;
  /** Tidally locked without an IAU model: the same side always faces the parent. */
  locked?: boolean;
  look: Look;
  atmosphere?: Atmosphere;
  ring?: Ring;
  /** Colour for chips, dots and labels. */
  color: string;
  info: {
    text: string;
    /** Rotation period, hours (negative = retrograde). */
    day?: number;
    /** Known moons (count). */
    moons?: number;
    /** Mean surface temperature, °C. */
    temp?: number;
    /** Surface gravity, m/s². */
    gravity?: number;
  };
}

const jpl = (el: OrbitModel & { kind: 'kepler-jpl' }) => el;

const URANIAN_SHAPES: Record<string, [number, number, number]> = { miranda: [240.4, 234.2, 232.9], ariel: [581.1, 577.9, 577.7] };

export const BODIES: Body[] = [
  {
    id: 'sun',
    name: 'Sonne',
    kind: 'star',
    radius: 696_000,
    orbit: { kind: 'fixed' },
    rotation: { ra: [286.13, 0], dec: [63.87, 0], w: [84.176, 14.1844] },
    look: { kind: 'texture', map: 'sun', hi: true },
    color: '#ffb347',
    info: { text: 'Ein Stern mittlerer Größe, 4,6 Milliarden Jahre alt. Er vereint 99,86 % der Masse des Sonnensystems.', day: 609.12, temp: 5500, gravity: 274 },
  },
  {
    id: 'mercury',
    name: 'Merkur',
    kind: 'planet',
    parent: 'sun',
    radius: 2439.7,
    shape: [2440.53, 2440.53, 2438.26],
    relief: { min: -5.587, max: 4.182, slope: 2 },
    orbit: jpl({ kind: 'kepler-jpl', el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081] }),
    rotation: { ra: [281.0103, -0.0328], dec: [61.4155, -0.0049], w: [329.5988, 6.1385108] },
    look: { kind: 'texture', map: 'mercury', hi: true },
    color: '#a39e98',
    info: { text: 'Der kleinste und sonnennächste Planet. Tagsüber über 400 °C, nachts −180 °C.', day: 1407.6, moons: 0, temp: 167, gravity: 3.7 },
  },
  {
    id: 'venus',
    name: 'Venus',
    kind: 'planet',
    parent: 'sun',
    radius: 6051.8,
    orbit: jpl({ kind: 'kepler-jpl', el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], rate: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418] }),
    rotation: { ra: [272.76, 0], dec: [67.16, 0], w: [160.2, -1.4813688] },
    look: { kind: 'texture', map: 'venus_atmosphere', hi: true },
    atmosphere: { day: '#f3d9a4', dusk: '#d08a3c', height: 0.04, strength: 1.1 },
    color: '#e3bb76',
    info: { text: 'Unter einer dichten Wolkendecke aus Schwefelsäure herrschen 465 °C und 92 bar. Sie dreht sich rückwärts.', day: -5832.5, moons: 0, temp: 464, gravity: 8.87 },
  },
  {
    id: 'earth',
    name: 'Erde',
    kind: 'planet',
    parent: 'sun',
    radius: 6371,
    flattening: 0.0033528,
    // Earth–Moon barycentre; Earth itself is placed opposite the Moon in system.ts
    orbit: jpl({ kind: 'kepler-jpl', el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0] }),
    rotation: { ra: [0, -0.641], dec: [90, -0.557], w: [190.147, 360.9856235] },
    look: { kind: 'texture', map: 'earth_daymap', hi: true, night: 'earth_nightmap', clouds: 'earth_clouds', normal: 'earth_normal_map', specular: 'earth_specular_map' },
    atmosphere: { day: '#5fa8ff', dusk: '#ff8a4a', height: 0.025, strength: 1.35 },
    color: '#3d7fd9',
    info: { text: 'Unser Planet: der einzige bekannte Ort mit Leben, mit flüssigem Wasser auf 71 % der Oberfläche.', day: 23.934, moons: 1, temp: 15, gravity: 9.81 },
  },
  {
    id: 'moon',
    name: 'Mond',
    kind: 'moon',
    parent: 'earth',
    radius: 1737.4,
    relief: { min: -7.811, max: 9.383, slope: 1 },
    orbit: { kind: 'moon-meeus' },
    rotation: { ra: [269.9949, 0.0031], dec: [66.5392, 0.013], w: [38.3213, 13.17635815] },
    look: { kind: 'texture', map: 'moon', hi: true },
    color: '#bdbab3',
    info: { text: 'Er zeigt der Erde immer dieselbe Seite und entfernt sich jedes Jahr um 3,8 cm.', day: 655.7, temp: -20, gravity: 1.62 },
  },
  {
    id: 'mars',
    name: 'Mars',
    kind: 'planet',
    parent: 'sun',
    radius: 3389.5,
    relief: { min: -6.935, max: 22.122, slope: 2 },
    flattening: 0.005886,
    orbit: jpl({ kind: 'kepler-jpl', el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343] }),
    rotation: { ra: [317.269202, -0.10927547], dec: [54.432516, -0.05827105], w: [176.049863, 350.891982443297] },
    look: { kind: 'texture', map: 'mars', hi: true },
    atmosphere: { day: '#e0a27a', dusk: '#6f9bd8', height: 0.02, strength: 0.55 },
    color: '#c1440e',
    info: { text: 'Der rote Planet mit dem höchsten Vulkan des Sonnensystems, Olympus Mons, 22 km hoch.', day: 24.623, moons: 2, temp: -63, gravity: 3.71 },
  },
  {
    id: 'phobos',
    name: 'Phobos',
    kind: 'moon',
    parent: 'mars',
    radius: 11.1,
    shape: [13.0, 11.4, 9.1],
    relief: { min: -1.409, max: 1.689, slope: 1 },
    orbit: { kind: 'mean', a: 9376, e: 0.0151, i: 1.075, L0: 35.06, period: 0.31891023, nodeRate: -0.43533 },
    locked: true,
    look: { kind: 'procedural', tint: ['#463f39', '#7c7166'], detail: 'moon', detailMix: 0.3, seed: 3 },
    color: '#7c7166',
    info: { text: 'Kreist so tief, dass er in rund 50 Millionen Jahren zerbrechen wird.' },
  },
  {
    id: 'deimos',
    name: 'Deimos',
    kind: 'moon',
    parent: 'mars',
    radius: 6.2,
    shape: [7.8, 6.0, 5.1],
    orbit: { kind: 'mean', a: 23458, e: 0.0002, i: 1.788, L0: 79.41, period: 1.26244, nodeRate: -0.01800 },
    locked: true,
    look: { kind: 'procedural', tint: ['#5a5047', '#8b7f72'], detail: 'moon', detailMix: 0.5, seed: 7 },
    color: '#8b7f72',
    info: { text: 'Der kleinere und äußere der beiden Marsmonde.' },
  },
  {
    id: 'ceres',
    name: 'Ceres',
    kind: 'dwarf',
    parent: 'sun',
    radius: 469.7,
    shape: [487.3, 487.3, 446.0],
    relief: { min: -8.749, max: 12.035, slope: 1 },
    // mean elements at J2000 (MPC), rates from the mean motion
    orbit: jpl({ kind: 'kepler-jpl', el: [2.7675, 0.0758, 10.594, 153.39, 153.73, 80.33], rate: [0, 0, 0, 7826.6, 0, 0] }),
    rotation: { ra: [291.418, 0], dec: [66.764, 0], w: [170.65, 952.1532] },
    look: { kind: 'procedural', tint: ['#4e4b47', '#8c8984'], detail: 'moon', detailMix: 0.3, seed: 11 },
    color: '#8c8984',
    info: { text: 'Der größte Körper im Asteroidengürtel, ein Zwergplanet mit hellen Salzflecken im Krater Occator.', day: 9.074, moons: 0, temp: -105, gravity: 0.28 },
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    kind: 'planet',
    parent: 'sun',
    radius: 71_492,
    flattening: 0.06487,
    orbit: jpl({ kind: 'kepler-jpl', el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106] }),
    rotation: { ra: [268.056595, -0.006499], dec: [64.495303, 0.002413], w: [284.95, 870.536] },
    look: { kind: 'texture', map: 'jupiter', hi: true },
    atmosphere: { day: '#e8d6b8', dusk: '#b07a45', height: 0.015, strength: 0.6 },
    color: '#c99b6d',
    info: { text: 'Der größte Planet: mehr als doppelt so schwer wie alle anderen zusammen. Der Große Rote Fleck ist ein Sturm, größer als die Erde.', day: 9.925, moons: 95, temp: -110, gravity: 24.79 },
  },
  // Galilean moons: mean longitudes from Meeus ch. 44 (low accuracy theory)
  {
    id: 'io',
    name: 'Io',
    kind: 'moon',
    parent: 'jupiter',
    radius: 1821.6,
    shape: [1829.4, 1819.4, 1815.7],
    orbit: { kind: 'mean', a: 421_700, e: 0.0041, L0: 106.07719, period: 1.769137786 },
    rotation: { ra: [268.05, -0.009], dec: [64.5, 0.003], w: [200.39, 203.4889538] },
    look: { kind: 'procedural', tint: ['#9c6a22', '#f1e08a'], detail: 'mercury', detailMix: 0.35, noise: 2.2, seed: 2 },
    color: '#e6cf62',
    info: { text: 'Der vulkanisch aktivste Körper im Sonnensystem: über 400 aktive Vulkane.', day: 42.46 },
  },
  {
    id: 'europa',
    name: 'Europa',
    kind: 'moon',
    parent: 'jupiter',
    radius: 1560.8,
    shape: [1562.6, 1560.3, 1559.5],
    orbit: { kind: 'mean', a: 671_034, e: 0.009, i: 0.47, L0: 175.73161, period: 3.551181041 },
    rotation: { ra: [268.08, -0.009], dec: [64.51, 0.003], w: [36.022, 101.3747235] },
    look: { kind: 'procedural', tint: ['#8a6a4a', '#efe6d6'], detail: 'mercury', detailMix: 0.25, noise: 3.5, seed: 5 },
    color: '#d9cdb6',
    info: { text: 'Unter seinem Eispanzer liegt ein Ozean mit mehr Wasser als alle Meere der Erde.', day: 85.23 },
  },
  {
    id: 'ganymede',
    name: 'Ganymed',
    kind: 'moon',
    parent: 'jupiter',
    radius: 2634.1,
    orbit: { kind: 'mean', a: 1_070_412, e: 0.0013, i: 0.2, L0: 120.55883, period: 7.15455296 },
    rotation: { ra: [268.2, -0.009], dec: [64.57, 0.003], w: [44.064, 50.3176081] },
    look: { kind: 'procedural', tint: ['#5c5247', '#c4b9a8'], detail: 'moon', detailMix: 0.6, noise: 1.6, seed: 9 },
    color: '#a69a8a',
    info: { text: 'Der größte Mond des Sonnensystems, größer als Merkur, mit eigenem Magnetfeld.', day: 171.7 },
  },
  {
    id: 'callisto',
    name: 'Kallisto',
    kind: 'moon',
    parent: 'jupiter',
    radius: 2410.3,
    orbit: { kind: 'mean', a: 1_882_709, e: 0.0074, i: 0.2, L0: 84.44459, period: 16.6890184 },
    rotation: { ra: [268.72, -0.009], dec: [64.83, 0.003], w: [259.51, 21.5710715] },
    look: { kind: 'procedural', tint: ['#2f2924', '#8c8070'], detail: 'moon', detailMix: 0.85, seed: 13 },
    color: '#7a6e60',
    info: { text: 'Die am stärksten verkraterte Oberfläche im Sonnensystem, seit Milliarden Jahren fast unverändert.', day: 400.5 },
  },
  {
    id: 'saturn',
    name: 'Saturn',
    kind: 'planet',
    parent: 'sun',
    radius: 60_268,
    flattening: 0.09796,
    orbit: jpl({ kind: 'kepler-jpl', el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], rate: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794] }),
    rotation: { ra: [40.589, -0.036], dec: [83.537, -0.004], w: [38.9, 810.7939024] },
    look: { kind: 'texture', map: 'saturn', hi: true },
    atmosphere: { day: '#efdcae', dusk: '#b88a4a', height: 0.015, strength: 0.5 },
    ring: { inner: 74_500, outer: 140_220, texture: 'saturn_ring_alpha' },
    color: '#d8c08c',
    info: { text: 'Seine Ringe aus Eis und Gestein sind 280 000 km breit, aber meist nur zehn Meter dick.', day: 10.656, moons: 274, temp: -140, gravity: 10.44 },
  },
  // Saturn's major moons: mean elements in Saturn's equator (phases approximate)
  {
    id: 'mimas',
    name: 'Mimas',
    kind: 'moon',
    parent: 'saturn',
    radius: 198.2,
    shape: [207.8, 196.7, 190.6],
    orbit: { kind: 'mean', a: 185_539, e: 0.0196, i: 1.574, L0: 128.8, period: 0.942421959 },
    locked: true,
    look: { kind: 'procedural', tint: ['#7d7a76', '#d4d1cc'], detail: 'moon', detailMix: 0.8, seed: 17 },
    color: '#c9c6c0',
    info: { text: 'Sein Riesenkrater Herschel ist ein Drittel so groß wie der Mond selbst.' },
  },
  {
    id: 'enceladus',
    name: 'Enceladus',
    kind: 'moon',
    parent: 'saturn',
    radius: 252.1,
    shape: [256.6, 251.4, 248.3],
    orbit: { kind: 'mean', a: 238_042, e: 0.0047, i: 0.009, L0: 200.2, period: 1.370218 },
    locked: true,
    look: { kind: 'procedural', tint: ['#b9c4cc', '#ffffff'], detail: 'mercury', detailMix: 0.25, noise: 2, seed: 19 },
    color: '#f2f5f7',
    info: { text: 'Aus Spalten am Südpol schießen Fontänen aus Wasser ins All: Sie speisen Saturns E-Ring.' },
  },
  {
    id: 'tethys',
    name: 'Tethys',
    kind: 'moon',
    parent: 'saturn',
    radius: 531.1,
    shape: [538.4, 528.3, 526.3],
    orbit: { kind: 'mean', a: 294_672, e: 0.0001, i: 1.091, L0: 285.3, period: 1.887802 },
    locked: true,
    look: { kind: 'procedural', tint: ['#8f8c88', '#e6e3de'], detail: 'moon', detailMix: 0.7, seed: 23 },
    color: '#dedbd5',
    info: { text: 'Fast reines Wassereis, durchzogen vom 2000 km langen Graben Ithaca Chasma.' },
  },
  {
    id: 'dione',
    name: 'Dione',
    kind: 'moon',
    parent: 'saturn',
    radius: 561.4,
    shape: [563.4, 561.3, 559.6],
    orbit: { kind: 'mean', a: 377_415, e: 0.0022, i: 0.028, L0: 254.7, period: 2.736915 },
    locked: true,
    look: { kind: 'procedural', tint: ['#7f7b77', '#dad6d0'], detail: 'moon', detailMix: 0.7, seed: 29 },
    color: '#d2cec7',
    info: { text: 'Helle Eisklippen ziehen sich über seine Rückseite.' },
  },
  {
    id: 'rhea',
    name: 'Rhea',
    kind: 'moon',
    parent: 'saturn',
    radius: 763.8,
    shape: [765.0, 763.1, 762.4],
    orbit: { kind: 'mean', a: 527_068, e: 0.001, i: 0.331, L0: 359.4, period: 4.518212 },
    locked: true,
    look: { kind: 'procedural', tint: ['#77736f', '#d8d4ce'], detail: 'moon', detailMix: 0.8, seed: 31 },
    color: '#cfcac3',
    info: { text: 'Saturns zweitgrößter Mond, ein eisiger, stark verkraterter Körper.' },
  },
  {
    id: 'titan',
    name: 'Titan',
    kind: 'moon',
    parent: 'saturn',
    radius: 2574.7,
    orbit: { kind: 'mean', a: 1_221_870, e: 0.0288, i: 0.306, peri: 180.5, L0: 15.2, period: 15.945421, periRate: 0.00143 },
    locked: true,
    look: { kind: 'procedural', tint: ['#a8661f', '#e8b05a'], noise: 1.2, seed: 37 },
    atmosphere: { day: '#e0a14a', dusk: '#8a5a2a', height: 0.12, strength: 1.4 },
    color: '#e0a14a',
    info: { text: 'Der einzige Mond mit dichter Atmosphäre. Auf ihm regnet es Methan in Seen aus Kohlenwasserstoffen.' },
  },
  {
    id: 'iapetus',
    name: 'Iapetus',
    kind: 'moon',
    parent: 'saturn',
    radius: 734.5,
    shape: [745.7, 745.7, 712.1],
    orbit: { kind: 'mean', a: 3_560_820, e: 0.0283, i: 15.47, node: 75, L0: 76.8, period: 79.3215, plane: 'ecliptic' },
    locked: true,
    look: { kind: 'procedural', tint: ['#2b231c', '#e2ddd2'], detail: 'moon', detailMix: 0.6, seed: 41, twoTone: 1 },
    color: '#a39a8c',
    info: { text: 'Zweifarbig: Die vordere Hälfte ist schwarz wie Kohle, die hintere hell wie Schnee.' },
  },
  {
    id: 'uranus',
    name: 'Uranus',
    kind: 'planet',
    parent: 'sun',
    radius: 25_559,
    flattening: 0.02293,
    orbit: jpl({ kind: 'kepler-jpl', el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589] }),
    rotation: { ra: [257.311, 0], dec: [-15.175, 0], w: [203.81, -501.1600928] },
    look: { kind: 'texture', map: 'uranus' },
    atmosphere: { day: '#bdf1f5', dusk: '#6bb8c4', height: 0.02, strength: 0.8 },
    color: '#9fd8e0',
    info: { text: 'Er rollt auf seiner Bahn: Seine Achse ist um 98° gekippt, die Pole liegen abwechselnd 42 Jahre im Licht.', day: -17.24, moons: 28, temp: -195, gravity: 8.69 },
  },
  ...(['Miranda:miranda:235.8:129_900:1.413479:4.34:#a8a8a8', 'Ariel:ariel:578.9:190_900:2.520379:0.04:#b4b0ab', 'Umbriel:umbriel:584.7:266_000:4.144177:0.13:#6f6a65', 'Titania:titania:788.9:436_300:8.705872:0.08:#aaa29a', 'Oberon:oberon:761.4:583_500:13.463239:0.07:#968c83'] as const).map((row, k): Body => {
    const [name, id, r, a, period, i, color] = row.split(':') as [string, string, string, string, string, string, string];
    return {
      id,
      name,
      kind: 'moon',
      parent: 'uranus',
      radius: Number(r),
      shape: URANIAN_SHAPES[id],
      // Uranus spins backwards relative to its IAU north pole (W decreases): its moons follow the spin, so i ≈ 180°
      orbit: { kind: 'mean', a: Number(a.replace(/_/g, '')), i: 180 - Number(i), L0: 70 * k + 30, period: Number(period) },
      locked: true,
      look: { kind: 'procedural', tint: ['#3c3a38', color], detail: 'moon', detailMix: 0.75, seed: 43 + k * 4 },
      color,
      info: { text: `Einer der fünf großen Uranusmonde, benannt nach einer Figur von Shakespeare oder Pope.` },
    };
  }),
  {
    id: 'neptune',
    name: 'Neptun',
    kind: 'planet',
    parent: 'sun',
    radius: 24_764,
    flattening: 0.01708,
    orbit: jpl({ kind: 'kepler-jpl', el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664] }),
    rotation: { ra: [299.36, 0], dec: [43.46, 0], w: [249.978, 541.1397757] },
    look: { kind: 'texture', map: 'neptune' },
    atmosphere: { day: '#7aa6ff', dusk: '#3a5fc4', height: 0.02, strength: 0.9 },
    color: '#4a6fe3',
    info: { text: 'Der äußerste Planet. Hier wehen die schnellsten Winde des Sonnensystems, über 2000 km/h.', day: 16.11, moons: 16, temp: -200, gravity: 11.15 },
  },
  {
    id: 'triton',
    name: 'Triton',
    kind: 'moon',
    parent: 'neptune',
    radius: 1353.4,
    orbit: { kind: 'mean', a: 354_759, e: 0.000016, i: 156.865, node: 177.6, L0: 264.8, period: 5.876854, nodeRate: -0.0142 },
    locked: true,
    look: { kind: 'procedural', tint: ['#8d7268', '#eadbd0'], detail: 'mercury', detailMix: 0.4, noise: 2.4, seed: 61 },
    color: '#d8c3b6',
    info: { text: 'Kreist rückwärts um Neptun: wohl ein eingefangener Körper aus dem Kuipergürtel. Er hat Stickstoff-Geysire.' },
  },
  {
    id: 'pluto',
    name: 'Pluto',
    kind: 'dwarf',
    parent: 'sun',
    radius: 1188.3,
    relief: { min: -3.695, max: 4.146, slope: 1 },
    orbit: jpl({ kind: 'kepler-jpl', el: [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684], rate: [-0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482] }),
    rotation: { ra: [132.993, 0], dec: [-6.163, 0], w: [302.695, 56.3625225] },
    look: { kind: 'procedural', tint: ['#5a3a28', '#efdcc4'], detail: 'mercury', detailMix: 0.15, noise: 1.4, seed: 67 },
    color: '#cfae8c',
    info: { text: 'Zwergplanet im Kuipergürtel mit einem herzförmigen Gletscher aus Stickstoffeis, Tombaugh Regio.', day: -153.29, moons: 5, temp: -229, gravity: 0.62 },
  },
  {
    id: 'charon',
    name: 'Charon',
    kind: 'moon',
    parent: 'pluto',
    radius: 606,
    relief: { min: -12.654, max: 7.13, slope: 1 },
    orbit: { kind: 'mean', a: 19_591, e: 0.0002, i: 0, L0: 122.7, period: 6.3872273 },
    locked: true,
    look: { kind: 'procedural', tint: ['#4f4845', '#b2aca6'], detail: 'moon', detailMix: 0.25, seed: 71 },
    color: '#a9a39d',
    info: { text: 'Halb so groß wie Pluto: Beide zeigen einander stets dieselbe Seite.' },
  },
];

export const BODY = new Map(BODIES.map((b) => [b.id, b]));
export const body = (id: string): Body => {
  const b = BODY.get(id);
  if (!b) throw new Error(`unknown body ${id}`);
  return b;
};
export const childrenOf = (id: string) => BODIES.filter((b) => b.parent === id);
