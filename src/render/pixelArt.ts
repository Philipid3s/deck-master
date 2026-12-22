import { TILE } from '../data/decks';
import { aircraftType } from '../data/aircraft';
import { DENSITY, makeArt, makeCanvas, mixHex, plot, ramp, type Art } from './pixelKit';

/**
 * Airframe sprites, generated as pixel art.
 *
 * Each type is a blueprint in metres — nose at x = 0, y lateral from the
 * centreline — made of shapes that also have a height and a roundness. The
 * rasteriser builds a small relief from them and lights it from the
 * top-left, so a fuselage turns like a cylinder, a fin throws its shadow on
 * the wing and a rotodome stands clear of the airframe under it. Tones come
 * from six-step ramps, never from gradients, which keeps it pixel art.
 *
 * On top go the things that make it somebody's aircraft: the squadron's
 * colours on the fins and spine, the national insignia, navigation lights
 * and the side number the panels and labels call it by.
 *
 * Aircraft point at the bow (screen right), the way they are spotted for
 * launch and the way the ship is drawn; port is at the top.
 */

type Mat =
  | 'body'
  | 'wing'
  | 'radome'
  | 'dark'
  | 'nozzle'
  | 'canopy'
  | 'glass'
  | 'tail'
  | 'accent'
  | 'dome'
  | 'rotor'
  | 'bladeTip'
  | 'pod'
  | 'missile'
  | 'fold'
  | 'edge';

type Pt = [number, number];

interface Look {
  mat: Mat;
  /** False for a part that exists on one side only. */
  mirror?: boolean;
  /** Height of the part's edge above the wheels' datum, metres. */
  z?: number;
  /** Radius over which the edge curves up; 0 is a flat plate. */
  round?: number;
  /** Lateral lean of a plate: positive faces the centreline. */
  lean?: number;
  /** Blades and propellers: left out of the flying pose. */
  spins?: boolean;
}

type Shape =
  | (Look & { poly: Pt[] })
  | (Look & { ellipse: [number, number, number, number] })
  | (Look & { rect: [number, number, number, number] });

interface Blueprint {
  /** Overall length and span in metres, used to fit the box. */
  length: number;
  span: number;
  stealth?: boolean;
  goldGlass?: boolean;
  shapes: Shape[];
  folded: Shape[];
  /** Panel lines in metres, a tone darker than whatever they cross. */
  lines: [Pt, Pt][];
  /** Lines that belong to the outer wing and go when it folds. */
  outerLines?: [Pt, Pt][];
  /** National insignia and side number, spread and folded. */
  insignia?: Pt;
  number?: Pt;
  foldedNumber?: Pt;
  /** Wingtips, for the navigation lights. */
  tip: Pt;
  foldedTip: Pt;
  /** Engine exhausts, for the burners in the launch sequence. */
  burners: Pt[];
  /** Rotor and propeller discs in flight: centre and radius. */
  discs: [number, number, number][];
}

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------

const PAINT: Record<Mat, string> = {
  body: '#94a3b1',
  wing: '#8595a4',
  radome: '#b3bcc3',
  dark: '#272d36',
  nozzle: '#6b5a4e',
  canopy: '#2c5a7c',
  glass: '#2c5a7c',
  tail: '#8595a4',
  accent: '#c3ccd3',
  dome: '#c6cfd6',
  rotor: '#3a424d',
  bladeTip: '#e0b030',
  pod: '#a3a08c',
  missile: '#dfe3e2',
  fold: '#b9c5cf',
  edge: '#a4afb9',
};

const STEALTH: Partial<Record<Mat, string>> = {
  body: '#6f7b88',
  wing: '#687481',
  radome: '#7f8b97',
  edge: '#8d99a4',
  fold: '#98a4af',
  tail: '#687481',
};

const OUTLINE = '#10151d';

interface Livery {
  main: string;
  accent: string;
}

/** Squadron colours, keyed by the squadron designator. */
export const LIVERIES: Record<string, Livery> = {
  'VFA-14': { main: '#a8322c', accent: '#f0ead8' },
  'VFA-41': { main: '#23262e', accent: '#e0ae2e' },
  'VFA-151': { main: '#2a5ba0', accent: '#f0ead8' },
  'VMFA-314': { main: '#23262e', accent: '#c8433a' },
  'VAQ-133': { main: '#5e3f94', accent: '#e8c84a' },
  'VAW-117': { main: '#23608f', accent: '#f2c230' },
  'HSC-14': { main: '#c8632a', accent: '#23262e' },
  'VRM-30': { main: '#8a3f7a', accent: '#f0ead8' },
  'VUQ-10': { main: '#c8502a', accent: '#f2c230' },
  'HSM-71': { main: '#1f7568', accent: '#e6e0cc' },
};

/** For a squadron without a scheme of its own: a stable pick by its name. */
const SPARE: Livery[] = [
  { main: '#8a6a1e', accent: '#23262e' },
  { main: '#3b7a3f', accent: '#f0ead8' },
  { main: '#8c2f4f', accent: '#e8c84a' },
];

function liveryFor(squadron: string | undefined): Livery | null {
  if (!squadron) return null;
  const code = squadron.split(' ')[0] ?? '';
  const known = LIVERIES[code];
  if (known) return known;
  let n = 0;
  for (const ch of code) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return SPARE[n % SPARE.length]!;
}

// ---------------------------------------------------------------------------
// Blueprints
// ---------------------------------------------------------------------------

function hornet(twoSeat: boolean, growler: boolean): Blueprint {
  const stores: Shape[] = growler
    ? [
        { mat: 'pod', ellipse: [10.0, 3.1, 2.3, 0.42], z: -0.6, round: 0.4 },
        { mat: 'dark', rect: [7.6, 2.95, 7.9, 3.25], z: -0.6 },
        { mat: 'pod', ellipse: [10.9, 4.75, 2.1, 0.38], z: -0.6, round: 0.4 },
      ]
    : [
        { mat: 'missile', rect: [8.5, 3.15, 11.8, 3.42], z: -0.6, round: 0.15 },
        { mat: 'missile', rect: [9.7, 4.75, 12.6, 5.02], z: -0.6, round: 0.15 },
      ];
  const tips: Shape[] = growler
    ? [{ mat: 'pod', poly: [[10.7, 6.55], [11.2, 6.3], [14.2, 6.3], [14.5, 6.55], [14.2, 6.85], [11.2, 6.85]], z: 0.5, round: 0.28 }]
    : [
        { mat: 'missile', rect: [10.7, 6.5, 13.6, 6.76], z: 0.5, round: 0.15 },
        { mat: 'dark', rect: [10.4, 6.5, 10.75, 6.76], z: 0.5 },
        { mat: 'missile', poly: [[12.9, 6.3], [13.7, 6.3], [13.7, 6.98], [12.9, 6.98]], z: 0.45 },
      ];
  const stab: Shape = { mat: 'wing', poly: [[14.7, 1.4], [16.7, 3.7], [18.1, 3.7], [18.2, 3.0], [17.6, 1.3]], z: 0.1, round: 0.15 };
  const glassX = twoSeat ? 4.75 : 4.25;
  const glassR = twoSeat ? 2.05 : 1.55;
  const hull: Shape[] = [
    // Leading edge extension, then the twin engine trunks under the spine.
    { mat: 'body', poly: [[4.3, 0.6], [5.6, 0.98], [7.2, 1.65], [8.6, 2.25], [10.6, 2.2], [10.6, 0.5]], z: 0.55, round: 0.2 },
    { mat: 'body', poly: [[8.2, 0.2], [8.2, 1.6], [13.6, 1.72], [16.9, 1.35], [16.9, 0.2]], z: 0.3, round: 0.65 },
    { mat: 'nozzle', rect: [16.8, 0.28, 18.1, 1.22], z: 0.3, round: 0.45 },
    { mat: 'dark', rect: [17.85, 0.45, 18.3, 1.05], z: 0.3 },
    {
      mat: 'body',
      poly: [[0, 0], [0.5, 0.22], [1.5, 0.5], [3, 0.74], [5.5, 0.86], [8, 0.9], [11, 0.74], [14, 0.52], [16.5, 0.3], [16.5, 0]],
      z: 0.7,
      round: 0.75,
    },
    { mat: 'radome', poly: [[0, 0], [0.5, 0.22], [1.5, 0.5], [1.75, 0.55], [1.75, 0]], z: 0.7, round: 0.5 },
    { mat: 'dark', rect: [1.95, -0.26, 2.8, 0.26], z: 1.3, mirror: false },
    { mat: 'tail', rect: [glassX + glassR + 0.4, -0.2, 14.2, 0.2], z: 1.45, mirror: false },
    { mat: 'canopy', ellipse: [glassX, 0, glassR, 0.56], z: 1.1, round: 0.5 },
    { mat: 'tail', poly: [[11.8, 1.3], [14.3, 2.45], [16.0, 2.75], [15.2, 1.45]], z: 1.9, lean: 0.5 },
    { mat: 'accent', poly: [[13.9, 2.25], [14.3, 2.45], [16.0, 2.75], [15.75, 2.38]], z: 2.1, lean: 0.5 },
  ];
  return {
    length: 18.3,
    span: 14.1,
    goldGlass: growler,
    shapes: [
      ...stores,
      stab,
      { mat: 'wing', poly: [[8.5, 1.5], [10.6, 4.4], [10.45, 4.5], [11.6, 6.5], [13.2, 6.5], [14.1, 1.5]], z: 0.4, round: 0.22 },
      ...tips,
      ...hull,
    ],
    folded: [
      ...stores.slice(0, growler ? 2 : 1),
      stab,
      { mat: 'wing', poly: [[8.5, 1.5], [10.6, 4.4], [13.6, 4.4], [14.1, 1.5]], z: 0.4, round: 0.22 },
      // The outer panel stands up at the fold: its edge, and the shadow it throws.
      { mat: 'fold', poly: [[10.4, 4.25], [11.7, 4.0], [13.3, 4.0], [13.7, 4.25], [13.7, 4.75], [10.4, 4.75]], z: 2.2, lean: -0.5 },
      ...hull,
    ],
    lines: [
      [[9.8, 2.1], [13.9, 2.0]],
      [[12.9, 2.0], [12.8, 4.3]],
      [[9.6, 0.95], [16.6, 0.9]],
      [[9.6, -0.95], [16.6, -0.9]],
      [[11.2, 0.3], [11.2, 1.7]],
      [[11.2, -0.3], [11.2, -1.7]],
      [[14.4, 0.3], [14.4, 1.6]],
      [[14.4, -0.3], [14.4, -1.6]],
      [[12.9, -2.0], [12.8, -4.3]],
      [[9.8, -2.1], [13.9, -2.0]],
    ],
    outerLines: [
      [[10.6, 4.5], [13.5, 4.5]],
      [[10.6, -4.5], [13.5, -4.5]],
      [[12.8, 4.5], [12.5, 6.2]],
      [[12.8, -4.5], [12.5, -6.2]],
    ],
    insignia: [12.1, -3.2],
    number: [12.0, 3.25],
    foldedNumber: [12.0, 2.95],
    tip: [11.9, 6.4],
    foldedTip: [11.0, 4.6],
    burners: [[18.3, 0.75], [18.3, -0.75]],
    discs: [],
  };
}

function blades(cx: number, cy: number, radius: number, angles: number[], width: number): Shape[] {
  return angles.flatMap((deg) => {
    const a = (deg * Math.PI) / 180;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const nx = -dy * width * 0.5;
    const ny = dx * width * 0.5;
    const strip = (r0: number, r1: number): Pt[] => [
      [cx + dx * r0 + nx, cy + dy * r0 + ny],
      [cx + dx * r1 + nx, cy + dy * r1 + ny],
      [cx + dx * r1 - nx, cy + dy * r1 - ny],
      [cx + dx * r0 - nx, cy + dy * r0 - ny],
    ];
    return [
      { mat: 'rotor' as Mat, mirror: false, spins: true, z: 3.4, poly: strip(0, radius) },
      { mat: 'bladeTip' as Mat, mirror: false, spins: true, z: 3.4, poly: strip(radius * 0.9, radius) },
    ];
  });
}

function hawkeye(): Blueprint {
  const hull: Shape[] = [
    { mat: 'wing', poly: [[14.0, 0.3], [14.4, 4.1], [16.2, 4.1], [16.6, 0.3]], z: 0.9, round: 0.2 },
    {
      mat: 'body',
      poly: [[0, 0], [0.4, 0.45], [1.4, 0.85], [3, 1.05], [11, 1.1], [14, 0.75], [16.6, 0.35], [17, 0.2], [17, 0]],
      z: 0.3,
      round: 0.9,
    },
    { mat: 'dark', rect: [0.55, -0.3, 1.35, 0.3], z: 0.9, mirror: false },
    { mat: 'glass', poly: [[1.45, 0], [1.45, 0.72], [2.1, 0.95], [2.7, 0.95], [2.5, 0.35], [2.5, 0]], z: 1.2, round: 0.3 },
    { mat: 'tail', rect: [13.9, 3.9, 17.0, 4.3], z: 2.0, round: 0.1 },
    { mat: 'accent', rect: [15.9, 3.9, 17.0, 4.3], z: 2.0 },
    { mat: 'tail', rect: [14.1, 1.6, 16.8, 1.95], z: 2.0, round: 0.1 },
  ];
  const engines: Shape[] = [
    { mat: 'body', poly: [[2.1, 3.0], [2.7, 2.65], [9.4, 2.7], [10.8, 3.2], [9.4, 3.75], [2.7, 3.85], [2.1, 3.5]], z: 1.0, round: 0.55 },
    { mat: 'dark', rect: [2.05, 2.95, 2.45, 3.5], z: 1.2 },
    { mat: 'rotor', rect: [1.72, 1.25, 2.02, 5.25], z: 1.1, spins: true },
    { mat: 'bladeTip', rect: [1.72, 1.25, 2.02, 1.65], z: 1.1, spins: true },
    { mat: 'bladeTip', rect: [1.72, 4.85, 2.02, 5.25], z: 1.1, spins: true },
  ];
  const dome: Shape[] = [
    { mat: 'dome', ellipse: [9.2, 0, 3.65, 3.65], z: 3.0, round: 1.3 },
    { mat: 'tail', rect: [8.95, -3.45, 9.45, 3.45], z: 4.1, mirror: false },
    { mat: 'accent', ellipse: [9.2, 0, 0.75, 0.75], z: 4.3, mirror: false, round: 0.3 },
  ];
  return {
    length: 17.6,
    span: 24.6,
    shapes: [
      ...hull,
      { mat: 'wing', poly: [[5.2, 0], [5.4, 3.6], [6.2, 12.25], [7.7, 12.25], [8.9, 3.6], [9.0, 0]], z: 1.3, round: 0.35 },
      ...engines,
      ...dome,
    ],
    folded: [
      ...hull,
      { mat: 'wing', poly: [[5.2, 0], [5.4, 4.5], [8.8, 4.5], [9.0, 0]], z: 1.3, round: 0.35 },
      ...engines,
      // The outer panels swing back and lie alongside the fuselage.
      { mat: 'fold', poly: [[7.6, 4.3], [8.4, 5.0], [16.4, 4.75], [16.4, 4.35]], z: 1.6, round: 0.2 },
      ...dome,
    ],
    lines: [
      [[11.4, 0.0], [11.4, 1.0]],
      [[11.4, 0.0], [11.4, -1.0]],
      [[12.8, 0.0], [12.8, 0.9]],
      [[12.8, 0.0], [12.8, -0.9]],
      [[15.6, 0.4], [15.5, 3.8]],
      [[15.6, -0.4], [15.5, -3.8]],
    ],
    outerLines: [
      [[7.9, 4.0], [7.1, 12.0]],
      [[7.9, -4.0], [7.1, -12.0]],
      [[5.6, 4.6], [8.7, 4.6]],
      [[5.6, -4.6], [8.7, -4.6]],
      [[6.0, 8.4], [8.2, 8.4]],
      [[6.0, -8.4], [8.2, -8.4]],
    ],
    insignia: [6.95, -9.9],
    number: [4.15, 0],
    tip: [6.7, 12.1],
    foldedTip: [16.2, 4.6],
    burners: [],
    discs: [[1.9, 3.25, 2.05], [1.9, -3.25, 2.05]],
  };
}

function seahawk(romeo: boolean): Blueprint {
  const hull: Shape[] = [
    { mat: 'wing', poly: [[16.0, 0.2], [16.1, 2.15], [17.2, 2.15], [17.3, 0.2]], z: 0.4, round: 0.15 },
    // Main wheels, then the cabin, the boom and the engines on the roof.
    { mat: 'dark', rect: [4.6, 1.1, 5.6, 1.5], z: -0.2, round: 0.1 },
    { mat: 'body', poly: [[10.2, 0], [10.2, 0.7], [12, 0.42], [17.4, 0.26], [18.0, 0.2], [18.0, 0]], z: 0.6, round: 0.35 },
    {
      mat: 'body',
      poly: [[2.4, 0], [2.6, 0.55], [3.3, 0.95], [4.4, 1.15], [9.8, 1.18], [11.0, 0.75], [11.4, 0.4], [11.4, 0]],
      z: 0.3,
      round: 0.75,
    },
    { mat: 'glass', poly: [[2.75, 0.08], [2.9, 0.6], [3.5, 0.88], [4.35, 0.98], [4.2, 0.08]], z: 0.9, round: 0.25 },
    { mat: 'body', poly: [[5.6, 0.3], [5.6, 0.85], [9.6, 0.95], [10.4, 0.6], [10.4, 0.3]], z: 1.5, round: 0.3 },
    { mat: 'dark', rect: [5.45, 0.42, 5.75, 0.78], z: 1.6 },
    { mat: 'dark', rect: [10.2, 0.4, 10.7, 0.75], z: 1.4 },
    { mat: 'accent', rect: [12.3, -0.4, 12.75, 0.4], z: 0.95, mirror: false, round: 0.3 },
    { mat: 'tail', rect: [12.75, -0.38, 15.0, 0.38], z: 0.95, mirror: false, round: 0.3 },
    { mat: 'accent', rect: [15.0, -0.34, 15.45, 0.34], z: 0.95, mirror: false, round: 0.3 },
    { mat: 'tail', rect: [16.6, -0.2, 18.4, 0.2], z: 2.6, mirror: false },
    { mat: 'rotor', rect: [16.3, 0.42, 18.9, 0.68], z: 2.8, mirror: false, spins: true },
  ];
  // The Romeo carries its sonobuoy launcher and torpedo to port; the Sierra
  // has the big cabin door and a rescue hoist to starboard.
  if (romeo) {
    hull.push({ mat: 'missile', rect: [6.2, -1.75, 9.0, -1.42], z: 0.2, mirror: false, round: 0.15 });
    hull.push({ mat: 'dark', rect: [7.2, 1.0, 8.6, 1.3], z: 0.6, mirror: false });
  } else {
    hull.push({ mat: 'dark', rect: [6.0, 0.98, 7.6, 1.24], z: 0.9, mirror: false });
    hull.push({ mat: 'accent', rect: [5.0, 1.12, 5.9, 1.5], z: 1.0, mirror: false, round: 0.1 });
  }
  const hub: Shape = { mat: 'dark', ellipse: [7.6, 0, 0.62, 0.62], z: 3.6, round: 0.3, mirror: false };
  return {
    length: 18.9,
    span: 16.4,
    shapes: [...hull, ...blades(7.6, 0, 8.1, [38, 128, 218, 308], 0.5), hub],
    folded: [
      ...hull,
      // Blades swing aft and lie along the tail.
      { mat: 'rotor', poly: [[7.6, 0.1], [16.0, 0.75], [16.0, 1.15], [7.6, 0.5]], z: 3.0 },
      { mat: 'rotor', poly: [[7.6, 0.4], [15.0, 1.5], [15.0, 1.9], [7.6, 0.8]], z: 3.0 },
      { mat: 'bladeTip', rect: [15.4, 0.7, 16.0, 1.15], z: 3.1 },
      { mat: 'bladeTip', rect: [14.4, 1.42, 15.0, 1.9], z: 3.1 },
      hub,
    ],
    lines: [
      [[4.7, 0.0], [4.7, 1.1]],
      [[4.7, 0.0], [4.7, -1.1]],
      [[8.0, 0.9], [8.0, 1.15]],
      [[12.2, -0.3], [12.2, 0.3]],
    ],
    tip: [16.7, 2.05],
    foldedTip: [16.7, 2.05],
    burners: [],
    discs: [[7.6, 0, 8.1]],
  };
}

function osprey(): Blueprint {
  const hull: Shape[] = [
    { mat: 'wing', rect: [14.6, 0, 16.8, 2.8], z: 0.9, round: 0.2 },
    {
      mat: 'body',
      poly: [[0, 0], [0.4, 0.45], [1.4, 0.95], [3, 1.22], [12, 1.25], [15, 0.85], [17.3, 0.45], [17.3, 0]],
      z: 0.2,
      round: 0.95,
    },
    // Long-range tanks in the sponsons: what makes it the carrier's Osprey.
    { mat: 'body', poly: [[4.6, 1.1], [5.4, 1.85], [11.2, 1.95], [12.2, 1.1]], z: 0.0, round: 0.5 },
    { mat: 'glass', poly: [[0.95, 0], [1.1, 0.62], [1.9, 0.95], [2.8, 1.05], [2.6, 0.1], [2.6, 0]], z: 0.9, round: 0.3 },
    { mat: 'tail', rect: [14.0, 2.6, 17.3, 3.0], z: 2.0, round: 0.1 },
    { mat: 'accent', rect: [16.3, 2.6, 17.3, 3.0], z: 2.1 },
    { mat: 'tail', rect: [10.2, -0.22, 13.6, 0.22], z: 1.4, mirror: false },
  ];
  return {
    length: 17.5,
    span: 25.8,
    shapes: [
      ...hull,
      { mat: 'wing', poly: [[6.2, 0], [5.7, 6.6], [8.4, 6.6], [8.9, 0]], z: 1.7, round: 0.4 },
      { mat: 'body', poly: [[4.4, 6.9], [5.0, 6.35], [9.6, 6.3], [10.2, 6.7], [10.2, 7.5], [9.6, 7.8], [5.0, 7.7], [4.4, 7.2]], z: 1.8, round: 0.65 },
      { mat: 'dark', rect: [9.8, 6.65, 10.4, 7.5], z: 1.9 },
      ...blades(5.6, 7.05, 5.7, [90, 210, 330], 0.62),
      ...blades(5.6, -7.05, 5.7, [-90, -210, -330], 0.62),
      { mat: 'dark', ellipse: [5.6, 7.05, 0.6, 0.6], z: 3.6, round: 0.3 },
    ],
    folded: [
      ...hull,
      // Stowed: the wing swings fore-and-aft over the fuselage.
      { mat: 'wing', rect: [2.8, -1.25, 15.6, 1.25], z: 1.9, round: 0.4, mirror: false },
      { mat: 'body', rect: [1.4, -0.75, 4.2, 0.75], z: 2.2, round: 0.6, mirror: false },
      { mat: 'body', rect: [14.4, -0.75, 17.2, 0.75], z: 2.2, round: 0.6, mirror: false },
      { mat: 'rotor', rect: [2.4, 1.35, 8.8, 1.75], z: 2.6 },
      { mat: 'rotor', rect: [9.8, 1.35, 16.2, 1.75], z: 2.6 },
      { mat: 'bladeTip', rect: [8.2, 1.35, 8.8, 1.75], z: 2.7 },
      { mat: 'bladeTip', rect: [9.8, 1.35, 10.4, 1.75], z: 2.7 },
    ],
    lines: [
      [[4.2, 0], [4.2, 1.2]],
      [[4.2, 0], [4.2, -1.2]],
      [[12.6, 0], [12.6, 1.1]],
      [[12.6, 0], [12.6, -1.1]],
    ],
    outerLines: [
      [[8.0, 0.2], [7.6, 6.2]],
      [[8.0, -0.2], [7.6, -6.2]],
    ],
    insignia: [7.1, -4.3],
    number: [7.3, 4.2],
    foldedNumber: [9.2, 0],
    tip: [10.1, 7.1],
    foldedTip: [15.9, 2.75],
    burners: [],
    discs: [[5.6, 7.05, 5.7], [5.6, -7.05, 5.7]],
  };
}

function lightning(): Blueprint {
  const stab: Shape = { mat: 'wing', poly: [[12.2, 1.3], [14.3, 3.9], [15.6, 3.9], [15.75, 3.3], [15.5, 1.1]], z: 0.1, round: 0.15 };
  const hull: Shape[] = [
    { mat: 'nozzle', rect: [14.5, -0.68, 15.6, 0.68], z: 0.4, round: 0.55, mirror: false },
    { mat: 'dark', rect: [15.3, -0.45, 15.7, 0.45], z: 0.4, mirror: false },
    {
      mat: 'body',
      poly: [[0, 0], [0.8, 0.38], [2.4, 0.82], [4.0, 1.15], [4.8, 1.75], [7, 1.95], [12, 1.85], [14.2, 1.35], [14.8, 0.8], [14.8, 0]],
      z: 0.4,
      round: 0.6,
    },
    { mat: 'body', poly: [[1.5, 0], [2.2, 0.45], [6, 0.72], [10, 0.7], [14.4, 0.45], [14.4, 0]], z: 0.9, round: 0.6 },
    { mat: 'radome', poly: [[0, 0], [0.8, 0.38], [1.7, 0.62], [1.7, 0]], z: 0.6, round: 0.4 },
    { mat: 'dark', poly: [[4.35, 1.3], [4.8, 1.75], [5.2, 1.78], [4.9, 1.25]], z: 0.9 },
    { mat: 'tail', rect: [6.4, -0.16, 12.6, 0.16], z: 1.55, mirror: false },
    { mat: 'canopy', ellipse: [3.9, 0, 1.6, 0.6], z: 1.2, round: 0.5 },
    { mat: 'tail', poly: [[10.0, 1.35], [12.7, 2.5], [14.3, 2.75], [13.3, 1.5]], z: 1.8, lean: 0.5 },
    { mat: 'accent', poly: [[12.2, 2.28], [12.7, 2.5], [14.3, 2.75], [14.05, 2.42]], z: 2.0, lean: 0.5 },
  ];
  return {
    length: 15.7,
    span: 13.1,
    stealth: true,
    goldGlass: true,
    shapes: [
      stab,
      { mat: 'edge', poly: [[5.7, 1.5], [10.4, 6.55], [11.9, 6.55], [12.7, 1.5]], z: 0.4, round: 0.15 },
      { mat: 'wing', poly: [[6.5, 1.5], [10.75, 6.1], [11.55, 6.1], [12.2, 1.5]], z: 0.45 },
      ...hull,
    ],
    folded: [
      stab,
      { mat: 'edge', poly: [[5.7, 1.5], [8.4, 4.4], [12.25, 4.4], [12.7, 1.5]], z: 0.4, round: 0.15 },
      { mat: 'wing', poly: [[6.5, 1.5], [8.9, 4.1], [11.85, 4.1], [12.2, 1.5]], z: 0.45 },
      { mat: 'fold', poly: [[8.4, 4.2], [9.6, 3.95], [11.6, 3.95], [12.2, 4.2], [12.2, 4.7], [8.4, 4.7]], z: 2.2, lean: -0.5 },
      ...hull,
    ],
    lines: [
      [[6.2, 0.85], [6.6, 1.35]],
      [[6.6, 1.35], [6.2, 1.85]],
      [[6.2, -0.85], [6.6, -1.35]],
      [[6.6, -1.35], [6.2, -1.85]],
      [[10.2, 0.8], [10.6, 1.3]],
      [[10.6, 1.3], [10.2, 1.8]],
      [[10.2, -0.8], [10.6, -1.3]],
      [[10.6, -1.3], [10.2, -1.8]],
      [[6.8, 1.35], [10.4, 1.35]],
      [[6.8, -1.35], [10.4, -1.35]],
      [[11.3, 2.1], [11.2, 4.0]],
      [[11.3, -2.1], [11.2, -4.0]],
    ],
    outerLines: [
      [[8.8, 4.3], [11.7, 4.3]],
      [[8.8, -4.3], [11.7, -4.3]],
    ],
    insignia: [10.1, -3.2],
    number: [10.1, 3.1],
    foldedNumber: [10.3, 3.0],
    tip: [10.9, 6.4],
    foldedTip: [9.0, 4.6],
    burners: [[15.7, 0]],
    discs: [],
  };
}

function stingray(): Blueprint {
  // A blended body, long straight wings and a V-tail; no canopy, just a
  // flush inlet on the spine where a cockpit would be.
  const hull: Shape[] = [
    { mat: 'body', poly: [[0, 0], [0.4, 0.4], [1.6, 0.85], [3.6, 1.1], [6.4, 1.75], [9.0, 1.8], [11.5, 1.35], [14.5, 0.75], [15.4, 0.5], [15.4, 0]], z: 0.4, round: 0.95 },
    { mat: 'radome', poly: [[0, 0], [0.4, 0.4], [1.3, 0.74], [1.3, 0]], z: 0.5, round: 0.5 },
    { mat: 'dark', poly: [[4.6, 0], [5.6, 0.62], [6.4, 0.5], [6.4, 0]], z: 1.5 },
    { mat: 'dark', ellipse: [1.7, 0, 0.35, 0.3], z: 1.0 },
    { mat: 'tail', rect: [7.2, -0.2, 12.4, 0.2], z: 1.5, mirror: false },
    { mat: 'nozzle', rect: [14.7, -0.42, 15.5, 0.42], z: 0.5, mirror: false, round: 0.3 },
    { mat: 'tail', poly: [[12.2, 0.6], [14.3, 3.1], [15.4, 3.1], [14.7, 0.6]], z: 1.4, lean: 0.35 },
    { mat: 'accent', poly: [[13.8, 2.5], [14.3, 3.1], [15.4, 3.1], [15.2, 2.5]], z: 1.7, lean: 0.35 },
  ];
  // The refuelling store under the left wing, its drogue showing.
  const store: Shape[] = [
    { mat: 'pod', ellipse: [7.2, -5.6, 2.4, 0.42], z: -0.4, round: 0.4, mirror: false },
    { mat: 'accent', rect: [9.4, -5.85, 10.0, -5.35], z: -0.4, mirror: false },
  ];
  return {
    length: 15.5,
    span: 22.9,
    shapes: [
      ...store,
      { mat: 'wing', poly: [[5.8, 1.2], [7.2, 11.4], [8.3, 11.4], [9.1, 1.2]], z: 0.7, round: 0.3 },
      ...hull,
    ],
    folded: [
      ...store.map((s) => ({ ...s })),
      { mat: 'wing', poly: [[5.8, 1.2], [6.5, 6.0], [8.7, 6.0], [9.1, 1.2]], z: 0.7, round: 0.3 },
      { mat: 'fold', rect: [6.5, 5.85, 8.7, 6.4], z: 2.2, lean: -0.5 },
      ...hull,
    ],
    lines: [
      [[8.5, 1.9], [8.2, 5.8]],
      [[8.5, -1.9], [8.2, -5.8]],
      [[10.4, 0.3], [10.4, 1.4]],
      [[10.4, -0.3], [10.4, -1.4]],
    ],
    outerLines: [
      [[8.2, 5.8], [7.9, 11.0]],
      [[8.2, -5.8], [7.9, -11.0]],
      [[6.4, 6.0], [8.6, 6.0]],
      [[6.4, -6.0], [8.6, -6.0]],
    ],
    insignia: [7.7, -8.3],
    number: [7.65, 3.9],
    tip: [7.7, 11.2],
    foldedTip: [7.0, 6.2],
    burners: [[15.5, 0]],
    discs: [],
  };
}

export const BLUEPRINTS: Record<string, () => Blueprint> = {
  mq25: stingray,
  fa18e: () => hornet(false, false),
  fa18f: () => hornet(true, false),
  ea18g: () => hornet(true, true),
  e2d: hawkeye,
  mh60r: () => seahawk(true),
  mh60s: () => seahawk(false),
  cmv22b: osprey,
  f35c: lightning,
};

const ROLE_FALLBACK: Record<string, string> = {
  fighter: 'fa18e',
  ew: 'ea18g',
  aew: 'e2d',
  helo: 'mh60s',
  transport: 'cmv22b',
  uav: 'mq25',
};

const blueprints = new Map<string, Blueprint>();

function blueprintFor(typeId: string): Blueprint {
  const hit = blueprints.get(typeId);
  if (hit) return hit;
  const make = BLUEPRINTS[typeId] ?? BLUEPRINTS[ROLE_FALLBACK[aircraftType(typeId).role] ?? 'fa18e']!;
  const bp = make();
  blueprints.set(typeId, bp);
  return bp;
}

// ---------------------------------------------------------------------------
// Rasteriser
// ---------------------------------------------------------------------------

function inPoly(x: number, y: number, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function covers(shape: Shape, mx: number, y: number): boolean {
  if ('poly' in shape) return inPoly(mx, y, shape.poly);
  if ('ellipse' in shape) {
    const [cx, cy, rx, ry] = shape.ellipse;
    const dx = (mx - cx) / rx;
    const dy = (y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }
  const [x0, y0, x1, y1] = shape.rect;
  return mx >= x0 && mx <= x1 && y >= y0 && y <= y1;
}

function hitShape(shape: Shape, mx: number, my: number): boolean {
  if (covers(shape, mx, my)) return true;
  return shape.mirror !== false && covers(shape, mx, -my);
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** The pixels a shape can touch, both sides of the centreline. */
function boundsOf(shape: Shape, length: number, f: Frame): Box {
  let pts: Pt[];
  if ('poly' in shape) pts = shape.poly;
  else if ('ellipse' in shape) {
    const [cx, cy, rx, ry] = shape.ellipse;
    pts = [[cx - rx, cy - ry], [cx + rx, cy + ry]];
  } else pts = [[shape.rect[0], shape.rect[1]], [shape.rect[2], shape.rect[3]]];
  const xs = pts.map((p) => f.ox + (length - p[0]) * f.scale);
  const ys = pts.flatMap((p) => (shape.mirror === false ? [p[1]] : [p[1], -p[1]])).map((y) => f.cy + y * f.scale);
  return {
    x0: Math.max(0, Math.floor(Math.min(...xs)) - 1),
    y0: Math.max(0, Math.floor(Math.min(...ys)) - 1),
    x1: Math.min(f.w - 1, Math.ceil(Math.max(...xs)) + 1),
    y1: Math.min(f.h - 1, Math.ceil(Math.max(...ys)) + 1),
  };
}

/** Distance in pixels from each covered pixel to the shape's edge. */
function edgeDistance(d: Float32Array, mask: Uint8Array, w: number, h: number, b: Box): void {
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h || !mask[y * w + x] ? 0 : d[y * w + x]!);
  for (let y = b.y0; y <= b.y1; y++) {
    for (let x = b.x0; x <= b.x1; x++) {
      const i = y * w + x;
      if (mask[i]) d[i] = Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4);
    }
  }
  for (let y = b.y1; y >= b.y0; y--) {
    for (let x = b.x1; x >= b.x0; x--) {
      const i = y * w + x;
      if (mask[i]) d[i] = Math.min(d[i]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4);
    }
  }
}

/** Toward the light: up and to the left, fairly high. */
const LIGHT = { x: -0.44, y: -0.56, z: 0.7 };

function toneOf(light: number): number {
  if (light > 0.965) return 5;
  if (light > 0.88) return 4;
  if (light > 0.76) return 3;
  if (light > 0.56) return 2;
  if (light > 0.32) return 1;
  return 0;
}

const DIGITS: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
};

/** Star and bars, reduced to what survives at this size. */
const ROUNDEL = [
  '....bbb....',
  '.bbbbwbbbb.',
  '.wwbwwwbww.',
  '.rrbbwbbrr.',
  '.bbbbbbbbb.',
  '....bbb....',
];

export type Pose = 'spread' | 'folded' | 'flying';

export interface BakedAircraft extends Art {
  /** Silhouette in black, for the drop shadow. */
  shadow: Art;
  /** Exhausts and rotor discs in tiles from the sprite's centre. */
  burners: { x: number; y: number }[];
  discs: { x: number; y: number; r: number }[];
}

interface Frame {
  w: number;
  h: number;
  scale: number;
  ox: number;
  cy: number;
}

function frameFor(typeId: string, bp: Blueprint): Frame {
  const type = aircraftType(typeId);
  const w = type.size.w * TILE * DENSITY;
  const h = type.size.h * TILE * DENSITY;
  // Fit by metres; the same scale folded and spread, so a folded jet is
  // visibly the same aircraft, only narrower.
  const scale = Math.min((w - 6) / bp.length, (h - 6) / bp.span);
  return { w, h, scale, ox: Math.round((w - bp.length * scale) / 2), cy: h / 2 };
}

function bake(bp: Blueprint, f: Frame, pose: Pose, livery: Livery | null, number: string | undefined): HTMLCanvasElement {
  const { w, h, scale, ox, cy } = f;
  const folded = pose === 'folded';
  const shapes = (folded ? bp.folded : bp.shapes).filter((s) => pose !== 'flying' || !s.spins);

  const top = new Float32Array(w * h).fill(-99);
  const tone = new Int8Array(w * h);
  const mat: (Mat | null)[] = new Array<Mat | null>(w * h).fill(null);
  const mask = new Uint8Array(w * h);
  const lit = new Float32Array(w * h);
  const dist = new Float32Array(w * h);

  // -- Relief: each shape lit by its own surface ---------------------------
  for (const s of shapes) {
    const box = boundsOf(s, bp.length, f);
    mask.fill(0);
    for (let y = box.y0; y <= box.y1; y++) {
      for (let x = box.x0; x <= box.x1; x++) {
        // Nose right: screen x runs from the tail to the nose.
        if (hitShape(s, bp.length - (x + 0.5 - ox) / scale, (y + 0.5 - cy) / scale)) {
          mask[y * w + x] = 1;
        }
      }
    }
    const z = (s.z ?? 0) * scale;
    const r = (s.round ?? 0) * scale;
    if (r > 0) edgeDistance(dist, mask, w, h, box);
    const rise = (i: number): number => {
      if (r <= 0) return 0;
      const k = 1 - Math.min(1, dist[i]! / r);
      return r * 0.8 * Math.sqrt(1 - k * k);
    };
    const own = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h || !mask[y * w + x] ? 0 : rise(y * w + x));
    for (let y = box.y0; y <= box.y1; y++) {
      for (let x = box.x0; x <= box.x1; x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        const nx = r > 0 ? (own(x - 1, y) - own(x + 1, y)) / 2 : 0;
        let ny = r > 0 ? (own(x, y - 1) - own(x, y + 1)) / 2 : 0;
        if (s.lean) ny += y + 0.5 < cy ? s.lean : -s.lean;
        const len = Math.hypot(nx, ny, 1);
        lit[i] = (nx * LIGHT.x + ny * LIGHT.y + LIGHT.z) / len;
        top[i] = z + rise(i);
        mat[i] = s.mat;
      }
    }
  }

  // -- Tone, with the shadow each part throws on what is behind it ----------
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mat[i]) continue;
      let t = toneOf(lit[i]!);
      for (let k = 1; k <= 16; k++) {
        const qx = Math.round(x - k * 0.62);
        const qy = Math.round(y - k * 0.78);
        if (qx < 0 || qy < 0) break;
        if (top[qy * w + qx]! > top[i]! + k * 1.05 + 0.6) {
          t = Math.max(0, t - 1);
          break;
        }
      }
      tone[i] = t;
    }
  }

  // -- Panel lines ----------------------------------------------------------
  const px = (mx: number) => ox + (bp.length - mx) * scale;
  const py = (my: number) => cy + my * scale;
  const lines = folded ? bp.lines : [...bp.lines, ...(bp.outerLines ?? [])];
  const scored = new Uint8Array(w * h);
  for (const [[ax, ay], [bx, by]] of lines) {
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * scale * 2) + 1;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const x = Math.floor(px(ax + (bx - ax) * k));
      const y = Math.floor(py(ay + (by - ay) * k));
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const m = mat[y * w + x];
      if (m === 'body' || m === 'wing' || m === 'edge') scored[y * w + x] = 1;
    }
  }

  // -- Colour ---------------------------------------------------------------
  const ramps = new Map<Mat, string[]>();
  const rampOf = (m: Mat): string[] => {
    let r = ramps.get(m);
    if (!r) {
      let base = (bp.stealth ? STEALTH[m] : undefined) ?? PAINT[m];
      if (livery && m === 'tail') base = livery.main;
      if (livery && m === 'accent') base = livery.accent;
      if (m === 'canopy' && bp.goldGlass) base = '#a0752a';
      r = m === 'canopy' || m === 'glass' ? ramp(base, '#070d18', '#eafaff') : ramp(base);
      ramps.set(m, r);
    }
    return r;
  };

  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const put = (x: number, y: number, c: string) => plot(img.data, y * w + x, c);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const m = mat[i];
      if (!m) {
        const touch = (x > 0 && mat[i - 1]) || (x < w - 1 && mat[i + 1]) || (y > 0 && mat[i - w]) || (y < h - 1 && mat[i + w]);
        if (touch) put(x, y, OUTLINE);
        continue;
      }
      let t = tone[i]!;
      if (scored[i]) t = Math.max(0, t - 1);
      let c = rampOf(m)[t]!;
      if (scored[i]) c = mixHex(c, rampOf(m)[Math.min(5, t + 1)]!, 0.35);
      // Exhaust stain on the metal just ahead of a nozzle.
      if (m === 'body' && (mat[i - 2] === 'nozzle' || mat[i - 1] === 'nozzle')) c = mixHex(c, '#3a2e2a', 0.4);
      put(x, y, c);
    }
  }

  // -- Markings -------------------------------------------------------------
  /** Paint over an area only where it stays on the airframe. */
  const mark = (cx: number, cyy: number, rows: string[], key: Record<string, string>, on: Mat[]) => {
    const x0 = Math.round(cx - rows[0]!.length / 2);
    const y0 = Math.round(cyy - rows.length / 2);
    rows.forEach((row, j) => {
      for (let k = 0; k < row.length; k++) {
        const c = key[row[k]!];
        const m = mat[(y0 + j) * w + x0 + k];
        if (c && m && on.includes(m)) put(x0 + k, y0 + j, c);
      }
    });
  };
  const skin: Mat[] = ['wing', 'body', 'tail', 'edge'];
  if (!folded && bp.insignia) {
    const muted = bp.stealth ?? false;
    mark(px(bp.insignia[0]), py(bp.insignia[1]), ROUNDEL, {
      b: muted ? '#47525e' : '#2b4672',
      w: muted ? '#9aa6b0' : '#eef1ee',
      r: muted ? '#5a6570' : '#b8453c',
    }, skin);
  }
  const at = folded ? (bp.foldedNumber ?? bp.number) : bp.number;
  if (at && number && /^\d+$/.test(number)) {
    const rows = [0, 1, 2, 3, 4].map((j) => [...number].map((ch) => DIGITS[ch]![j]!).join('.'));
    const on = mat[Math.round(py(at[1])) * w + Math.round(px(at[0]))];
    const light = on === 'tail' && livery ? livery.accent : bp.stealth ? '#c3ccd4' : '#1e2630';
    mark(px(at[0]), py(at[1]), rows, { '#': light }, skin);
  }
  // Navigation lights: red to port, green to starboard.
  const tip = folded ? bp.foldedTip : bp.tip;
  put(Math.round(px(tip[0])), Math.round(py(-tip[1])), '#ff5a48');
  put(Math.round(px(tip[0])), Math.round(py(tip[1])) - 1, '#5af08a');
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function silhouette(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

const cache = new Map<string, BakedAircraft>();

/** Baked sprite for an airframe, sized to its deck footprint. */
export function bakedAircraft(typeId: string, pose: Pose, squadron?: string, number?: string): BakedAircraft {
  const key = `${typeId}|${pose}|${squadron ?? ''}|${number ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const bp = blueprintFor(typeId);
  const f = frameFor(typeId, bp);
  const art = makeArt(bake(bp, f, pose, liveryFor(squadron), number), OUTLINE);
  const unit = TILE * DENSITY;
  const place = (mx: number, my: number) => ({
    x: (f.ox + (bp.length - mx) * f.scale - f.w / 2) / unit,
    y: (my * f.scale) / unit,
  });
  const baked: BakedAircraft = {
    ...art,
    shadow: { hi: silhouette(art.hi), lo: silhouette(art.lo) },
    burners: bp.burners.map(([x, y]) => place(x, y)),
    discs: bp.discs.map(([x, y, r]) => ({ ...place(x, y), r: (r * f.scale) / unit })),
  };
  cache.set(key, baked);
  return baked;
}

const urlCache = new Map<string, string>();

/**
 * The same sprite as a data URL, enlarged by an integer factor for the
 * panels. Integer scaling with `image-rendering: pixelated` in CSS keeps
 * every art pixel square.
 */
export function aircraftDataUrl(typeId: string, factor: number, squadron?: string, number?: string): string {
  const key = `${typeId}|${factor}|${squadron ?? ''}|${number ?? ''}`;
  const hit = urlCache.get(key);
  if (hit) return hit;
  const { hi, shadow } = bakedAircraft(typeId, 'spread', squadron, number);
  const c = makeCanvas(hi.width * factor, hi.height * factor);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = 0.35;
  ctx.drawImage(shadow.hi, factor * 3, factor * 4, c.width, c.height);
  ctx.globalAlpha = 1;
  ctx.drawImage(hi, 0, 0, c.width, c.height);
  const url = c.toDataURL('image/png');
  urlCache.set(key, url);
  return url;
}
