import type { CrewMember } from '../core/types';
import { hashString } from '../core/rng';
import { presentsFeminine } from '../data/names';
import { EYES, GREY, HAIR, lookFor, picker, SKIN, UNIFORM, type HairStyle, type Look } from './look';
import { makeCanvas, mixHex, PixelGrid, plot, ramp } from './pixelKit';

/**
 * Photographs, as 48x48 pixel art: the ship's company in their personnel
 * files and the officers of the council.
 *
 * Every face is generated from the person's id, so the same person always
 * looks the same and nobody needs an asset. What they wear follows what they
 * do: khaki for chiefs and officers, flight suits for aircrew, the flight
 * deck's coloured jersey, float coat and cranial for the deck trades,
 * coveralls for everyone else, and the leather jacket for the council's
 * aviators.
 *
 * The expression is the one part that changes. In the files it follows
 * morale, fatigue and health; around the council table it is what the
 * officer thinks of the captain. The photo is a readout too.
 */

const SIZE = 48;
const CX = 24;
const OUTLINE = '#10151d';

type Mood = 'happy' | 'neutral' | 'low';

interface Expression {
  mood: Mood;
  tired: boolean;
  /** One brow up: an officer who is not convinced. */
  doubt: boolean;
  bandage: boolean;
  pale: boolean;
}

interface Extras {
  /** Aviator glasses instead of ordinary ones. */
  shades: boolean;
  ribbons: number;
  /** Gold leaf on the visor. */
  leaf: boolean;
  capTop: string;
}

// ---------------------------------------------------------------------------
// The head
// ---------------------------------------------------------------------------

type Curve = [number, number][];

/** Half-width of the face down its height, brow to chin. */
const FACES: Record<'m' | 'f', Curve[]> = {
  m: [
    [[8, 4], [9, 6.4], [11, 8.3], [14, 9.1], [20, 9.4], [25, 9], [28, 8], [31, 6.2], [33, 4.6], [35, 2.8]],
    [[8, 4], [9, 6.6], [11, 8.7], [14, 9.6], [20, 10], [25, 9.6], [28, 8.7], [31, 7], [33, 5], [34, 3.4]],
    [[8, 4.4], [9, 7], [11, 9], [14, 10], [20, 10.4], [26, 10.2], [29, 9.6], [32, 7.8], [34, 5.4]],
  ],
  f: [
    [[8, 4], [9, 6.2], [11, 8], [14, 9], [20, 9.2], [24, 8.6], [27, 7.3], [30, 5.2], [32, 3.6], [33, 2.4]],
    [[8, 4], [9, 6.4], [11, 8.4], [14, 9.4], [20, 9.7], [25, 9.2], [28, 7.8], [31, 5.4], [33, 3.2]],
    [[8, 4.2], [9, 6.6], [11, 8.6], [14, 9.6], [20, 10], [25, 9.8], [28, 8.6], [31, 6.2], [33, 3.8]],
  ],
};

function along(curve: Curve, y: number): number {
  if (y < curve[0]![0] || y > curve[curve.length - 1]![0]) return 0;
  for (let i = 1; i < curve.length; i++) {
    const [y1, w1] = curve[i]!;
    const [y0, w0] = curve[i - 1]!;
    if (y <= y1) return w0 + ((w1 - w0) * (y - y0)) / (y1 - y0);
  }
  return 0;
}

class Painter {
  readonly g = new PixelGrid(SIZE, SIZE);
  private readonly curve: Curve;
  readonly skin: { dd: string; d: string; m: string; l: string; ll: string };
  readonly hair: { dd: string; d: string; m: string; l: string };

  constructor(
    readonly look: Look,
    readonly face: Expression,
    readonly extra: Extras,
  ) {
    this.curve = FACES[look.feminine ? 'f' : 'm'][look.face]!;
    const s = face.pale ? mixHex(look.skin, '#b9c4a4', 0.28) : look.skin;
    this.skin = {
      dd: mixHex(s, '#34101e', 0.52),
      d: mixHex(s, '#6e2430', 0.27),
      m: s,
      l: mixHex(s, '#fff0c8', 0.24),
      ll: mixHex(s, '#fff8e4', 0.46),
    };
    const h = look.hair;
    this.hair = { dd: mixHex(h, '#0c0a18', 0.6), d: mixHex(h, '#0c0a18', 0.34), m: h, l: mixHex(h, '#ffe6b0', h === GREY ? 0.45 : 0.26) };
  }

  half(y: number): number {
    return along(this.curve, y);
  }

  /** Paint each pixel of a symmetric band whose half-width is given per row. */
  band(y0: number, y1: number, width: (y: number) => number, color: (dx: number, y: number, w: number, x: number) => string | null): void {
    for (let y = y0; y <= y1; y++) {
      const w = width(y);
      for (let x = 0; x < SIZE; x++) {
        const dx = x + 0.5 - CX;
        if (Math.abs(dx) > w) continue;
        const c = color(dx, y, w, x);
        if (c) this.g.set(x, y, c);
      }
    }
  }

  /** The same mark on both sides of the face. */
  both(x: number, y: number, w: number, h: number, c: string): void {
    this.g.rect(x, y, w, h, c);
    this.g.rect(SIZE - x - w, y, w, h, c);
  }

  head(): void {
    const { g, skin } = this;
    // Ears, unless something covers them.
    if (this.look.headwear !== 'cranial' && this.look.hairStyle !== 'bob') {
      for (const side of [-1, 1]) {
        const x = Math.round(CX + side * (this.half(22) + 0.6) - 0.5);
        g.rect(x, 20, 1, 5, side < 0 ? skin.m : skin.d);
        g.rect(x + (side < 0 ? -1 : 1), 20, 1, 4, side < 0 ? skin.l : skin.d);
        g.set(x, 22, skin.dd);
      }
    }
    this.band(8, 35, (y) => this.half(y), (dx, y, w) => {
      const u = dx / Math.max(1, w);
      const v = -0.6 * u - 0.35 * ((y - 21) / 13) + 0.55 * Math.sqrt(Math.max(0, 1 - u * u));
      return v > 0.89 ? skin.ll : v > 0.68 ? skin.l : v > 0.16 ? skin.m : v > -0.28 ? skin.d : skin.dd;
    });
  }

  neck(): void {
    const { skin, look } = this;
    const w = look.feminine ? 4.3 : 5.6;
    const chin = this.curve[this.curve.length - 1]![0];
    this.band(29, 40, () => w, (dx, y) => (y <= chin + 2 ? skin.dd : dx > w - 3 ? skin.dd : dx < -w + 2 ? skin.m : skin.d));
  }

  features(): void {
    const { g, skin, look, face } = this;
    const lash = mixHex(look.skin, '#160a10', 0.82);
    const lip = mixHex(look.skin, '#a8303c', look.feminine ? 0.42 : 0.24);
    const lipDark = mixHex(look.skin, '#3c0e18', 0.68);
    const white = '#f4f1ea';

    // Sockets, then a touch of blood in the cheeks.
    this.both(20, 18, 2, 2, skin.d);
    this.both(16, 19, 5, 1, skin.d);
    const blush = mixHex(look.skin, '#d8443c', face.pale ? 0.05 : 0.2);
    this.both(15, 25, 3, 1, blush);
    this.both(16, 26, 2, 1, blush);

    // Eyes.
    if (face.tired) {
      this.both(16, 21, 5, 1, lash);
      g.set(18, 22, look.eyes);
      g.set(19, 22, '#14090e');
      g.set(28, 22, look.eyes);
      g.set(29, 22, '#14090e');
      this.both(17, 22, 1, 1, '#d8cfc6');
      this.both(17, 23, 4, 1, skin.dd);
      this.both(17, 24, 3, 1, skin.d);
    } else {
      this.both(17, 20, 4, 1, lash);
      if (look.feminine) this.both(16, 20, 1, 1, lash);
      this.both(17, 21, 4, 2, white);
      for (const x of [18, 28]) {
        g.rect(x, 21, 2, 2, look.eyes);
        g.set(x + 1, 21, '#14090e');
        g.set(x, 21, mixHex(look.eyes, '#ffffff', 0.35));
        g.set(x + 1, 22, mixHex(look.eyes, '#14090e', 0.4));
      }
      this.both(17, 23, 4, 1, skin.d);
    }

    // Brows.
    const brow = look.hair === GREY ? '#6f6a66' : mixHex(look.hair, '#140c10', 0.25);
    const thick = look.brow === 2 && !look.feminine;
    const lift = face.mood === 'happy' ? 0 : 1;
    const by = 16 + lift;
    this.both(16, by, 5, 1, brow);
    if (thick) this.both(17, by + 1, 4, 1, brow);
    if (look.brow === 1 || look.feminine) {
      this.both(16, by, 1, 1, skin.m);
      this.both(15, by + 1, 2, 1, brow);
    }
    if (face.mood === 'low' && !face.doubt) {
      // Drawn together and up in the middle.
      this.both(20, by, 2, 1, skin.m);
      this.both(20, by - 1, 2, 1, brow);
      this.both(15, by + 1, 2, 1, brow);
    }
    if (face.doubt) {
      g.rect(27, by, 5, 2, skin.m);
      g.rect(27, by - 2, 5, 1, brow);
      g.set(31, by - 1, brow);
      g.rect(16, by, 5, 1, skin.m);
      g.rect(16, by + 1, 5, 1, brow);
    }

    // Nose: a lit ridge, a shaded flank, and the nostrils.
    const wide = look.nose;
    g.rect(23, 20, 1, 6, skin.l);
    g.rect(25, 20, 1, 5, skin.d);
    g.rect(23, 25, 2, 1, skin.ll);
    const nx = 22 - (wide === 2 ? 1 : 0);
    const nw = 4 + (wide === 2 ? 2 : 0);
    g.rect(nx, 26, nw, 1, skin.m);
    g.set(nx + nw - 1, 26, skin.d);
    g.rect(nx, 27, nw, 1, skin.d);
    g.set(nx + (wide ? 1 : 0), 27, skin.dd);
    g.set(nx + nw - 1 - (wide ? 1 : 0), 27, skin.dd);

    // Mouth.
    if (face.mood === 'happy') {
      g.rect(21, 29, 6, 1, lipDark);
      g.set(20, 28, lipDark);
      g.set(27, 28, lipDark);
      g.rect(21, 30, 6, 1, white);
      g.rect(22, 31, 4, 1, lip);
      this.both(19, 27, 1, 2, skin.d);
    } else {
      if (look.feminine) g.rect(22, 29, 4, 1, lip);
      g.rect(21, 30, 6, 1, lipDark);
      g.rect(22, 31, 4, 1, lip);
      if (face.mood === 'low') {
        g.set(20, 31, lipDark);
        g.set(27, 31, lipDark);
      }
    }
    g.rect(23, 32, 2, 1, skin.d);

    if (look.weathered) {
      this.both(19, 27, 1, 1, skin.d);
      this.both(18, 28, 1, 2, skin.d);
      this.both(15, 22, 1, 1, skin.d);
      if (look.headwear === 'none') g.rect(20, 14, 7, 1, skin.d);
    }
    if (look.freckles && !look.weathered) {
      for (const [x, y] of [[16, 24], [18, 25], [20, 24], [27, 24], [29, 25], [31, 24]] as const) g.set(x, y, skin.d);
    }
    if (look.mustache) {
      const m = look.hair === GREY ? '#8a8580' : mixHex(look.hair, '#140c10', 0.15);
      g.rect(21, 28, 6, 1, m);
      g.set(20, 29, m);
      g.set(27, 29, m);
      if (face.mood !== 'happy') g.rect(21, 29, 6, 1, mixHex(m, '#140c10', 0.35));
    }
    if (this.extra.shades) this.aviators();
    else if (look.glasses) {
      const f = '#1d2128';
      for (const x of [15, 26]) {
        g.rect(x, 19, 7, 1, f);
        g.rect(x, 24, 7, 1, f);
        g.rect(x, 20, 1, 4, f);
        g.rect(x + 6, 20, 1, 4, f);
        g.set(x + 1, 20, '#dcecf2');
      }
      g.rect(22, 20, 4, 1, f);
    }
  }

  private aviators(): void {
    const { g } = this;
    const gold = '#d0a62e';
    for (const x of [15, 26]) {
      g.rect(x, 19, 7, 1, gold);
      g.rect(x, 20, 7, 3, '#1b2733');
      g.rect(x + 1, 23, 5, 1, '#1b2733');
      g.rect(x + 1, 24, 5, 1, gold);
      g.rect(x + 1, 20, 3, 1, '#7fa6bd');
      g.set(x + 1, 21, '#4a6b80');
    }
    g.rect(22, 20, 4, 1, gold);
  }

  // -------------------------------------------------------------------------
  // Hair
  // -------------------------------------------------------------------------

  /** One pixel of hair, combed: lit across the crown, dark at the far side. */
  private strand(dx: number, y: number, w: number, x: number, top: number): string {
    const { hair } = this;
    if (dx > w - 3) return hair.d;
    if (y <= top + 4 && y >= top + 2 && dx < 2 && dx > -w + 2 && (x + y) % 5 !== 0) return hair.l;
    // Locks: short strokes that follow the way it is combed.
    if ((x + Math.floor(y / 3)) % 5 === 0 && (y + x * 3) % 7 < 4) return hair.d;
    return hair.m;
  }

  hairBehind(): void {
    const style = this.look.hairStyle;
    const covered = this.look.headwear !== 'none';
    if (style === 'bob') {
      this.band(12, 34, (y) => this.half(Math.min(Math.max(y, 11), 22)) + (y > 31 ? 34.5 - y : 2.6), (dx, y, w, x) =>
        dx > w - 3 || y > 31 ? this.hair.dd : this.strand(dx, y, w, x, 0),
      );
    }
    if (style === 'bun' && !covered) {
      this.band(1, 8, (y) => Math.sqrt(Math.max(0, 20 - (y - 4.5) ** 2)), (dx, y, w) =>
        dx > w - 2 || y > 6 ? this.hair.d : dx < 0 && y < 4 ? this.hair.l : this.hair.m,
      );
    }
  }

  hairFront(): void {
    const { look, skin, hair } = this;
    const style = look.hairStyle;
    if (style === 'bald') {
      // A sheen on the crown, and what is left above the ears.
      this.g.rect(18, 10, 5, 1, skin.ll);
      this.g.rect(17, 11, 3, 1, skin.ll);
      const stubble = mixHex(look.hair, look.skin, 0.55);
      for (let y = 15; y <= 20; y++) {
        const x = Math.round(CX - this.half(y));
        this.g.rect(x, y, 2, 1, stubble);
        this.g.rect(SIZE - x - 2, y, 2, 1, mixHex(stubble, '#140c10', 0.3));
      }
      return;
    }

    const shape: Record<Exclude<HairStyle, 'bald'>, { top: number; proud: number; sides: number; line: (dx: number) => number }> = {
      buzz: { top: 7, proud: 0.2, sides: 17, line: (dx) => 11.5 + dx * dx * 0.02 },
      // Parted on the left and combed across.
      crop: { top: 5, proud: 1, sides: 20, line: (dx) => (dx < -4 ? 12 + (-dx - 4) * 0.5 : 11.2 + (dx + 4) * 0.22) },
      tight: { top: 4, proud: 0.4, sides: 19, line: () => 11.5 },
      curly: { top: 4, proud: 2.2, sides: 18, line: (dx) => 12.5 + Math.sin(dx * 1.7) * 0.9 },
      bun: { top: 6, proud: 0.7, sides: 18, line: (dx) => 11 + dx * dx * 0.045 },
      bob: { top: 5, proud: 1.8, sides: 30, line: (dx) => 11.5 + Math.abs(dx + 2) * 0.62 },
      pixie: { top: 5, proud: 1.4, sides: 22, line: (dx) => 16 - (dx + 9) * 0.27 },
    };
    const s = shape[style];
    const round = (y: number) => {
      const w = this.half(Math.max(y, 11)) + s.proud;
      const k = (y - s.top + 0.6) / 6;
      const curl = style === 'curly' ? Math.sin(y * 2.1) * 0.7 : 0;
      return y < s.top + 6 ? w * Math.sqrt(Math.max(0.12, 1 - (1 - Math.min(1, k)) ** 2)) + curl : w + curl;
    };
    this.band(s.top, s.sides, round, (dx, y, w, x) => {
      const line = s.line(dx);
      const edge = Math.abs(dx) > this.half(Math.max(11, y)) - (style === 'bob' ? 2.4 : 1);
      if (y > line && !edge) return null;
      if (style === 'buzz') return mixHex(dx > w - 3 ? hair.d : hair.m, look.skin, y > 12 ? 0.42 : 0.16);
      // A fade: skin showing through more the lower it goes.
      if (style === 'tight' && y > 10 && Math.abs(dx) > w - 3) return mixHex(hair.d, look.skin, Math.min(0.75, (y - 9) * 0.09));
      if (style === 'curly') {
        const curl = (x * 5 + y * 3) % 7;
        return curl < 2 ? hair.dd : curl === 3 && dx < 3 ? hair.l : dx > w - 3 ? hair.d : hair.m;
      }
      if (!edge && y > line - 1.2) return hair.d;
      return this.strand(dx, y, w, x, s.top);
    });
    // The parting, and the shadow the fringe throws on the forehead.
    if (style === 'crop') this.g.rect(19, 7, 1, 5, hair.dd);
    for (let x = 0; x < SIZE; x++) {
      const dx = x + 0.5 - CX;
      const y = Math.floor(s.line(dx)) + 1;
      if (Math.abs(dx) < this.half(y) - 1.5) this.g.set(x, y, dx > 4 ? skin.dd : skin.d);
    }
  }

  // -------------------------------------------------------------------------
  // Headwear
  // -------------------------------------------------------------------------

  headwear(): void {
    const { look, g } = this;
    if (look.headwear === 'cranial') this.cranial();
    else if (look.headwear === 'cap') {
      const navy = ramp('#2a3c66');
      // Hair at the temples, below the cap.
      if (look.hairStyle !== 'bald') this.temples(14, look.feminine ? 21 : 19);
      this.band(4, 13, (y) => (this.half(14) + 1) * Math.sqrt(Math.max(0.15, 1 - ((10.5 - Math.min(10.5, y)) / 7.2) ** 2)), (dx, y, w) =>
        dx > w - 3 ? navy[0]! : dx > w - 6 ? navy[1]! : y < 7 && dx < 0 ? navy[4]! : dx < -w + 3 ? navy[3]! : navy[2]!,
      );
      g.rect(24, 4, 1, 4, navy[1]!);
      // Ship's name in gold thread over her silhouette.
      g.rect(18, 8, 12, 1, '#e0b22e');
      g.rect(19, 10, 10, 1, '#e0b22e');
      g.rect(23, 9, 3, 1, '#e0b22e');
      this.band(13, 15, (y) => this.half(14) + (y === 15 ? -1 : 1.6), (dx, y) => (y === 13 ? navy[3]! : dx > 4 ? navy[0]! : navy[1]!));
      this.band(16, 16, (y) => this.half(y) - 1, () => this.skin.dd);
    } else if (look.headwear === 'cover') this.cover();
  }

  private temples(y0: number, y1: number): void {
    for (let y = y0; y <= y1; y++) {
      const x = Math.round(CX - this.half(y) - 0.4);
      this.g.rect(x, y, 2, 1, this.hair.m);
      this.g.rect(SIZE - x - 2, y, 2, 1, this.hair.d);
    }
  }

  /** The cranial: a coloured shell, goggles up on the brow, ear defenders. */
  private cranial(): void {
    const { g, look } = this;
    const shell = ramp(look.jersey);
    const w0 = this.half(14) + 1.6;
    this.band(3, 15, (y) => w0 * Math.sqrt(Math.max(0.15, 1 - ((11 - Math.min(11, y)) / 8.4) ** 2)), (dx, y, w) =>
      dx > w - 3 ? shell[0]! : dx > w - 6 ? shell[1]! : dx < 1 && dx > -w + 3 && y < 7 ? shell[5]! : dx < -1 && y < 9 ? shell[4]! : shell[2]!,
    );
    g.rect(22, 3, 4, 7, '#eceee0');
    g.rect(25, 3, 1, 7, '#b9bdb2');
    this.band(10, 15, () => w0 - 0.6, (dx, y) => {
      if (y === 10 || y === 15 || Math.abs(dx) > w0 - 3) return '#23262e';
      return dx < -4 && y < 13 ? '#d4f0f6' : y < 12 ? '#8cc4d8' : dx > 5 ? '#3f6f88' : '#5a97b2';
    });
    this.band(16, 16, (y) => this.half(y) - 1, () => this.skin.d);
    const x = Math.round(CX - this.half(20) - 3);
    for (const [ex, a, b] of [[x, '#474c58', '#2f333d'], [SIZE - x - 4, '#343842', '#1f222a']] as const) {
      g.rect(ex, 17, 4, 9, b);
      g.rect(ex, 18, 2, 6, a);
    }
    for (let y = 26; y <= 33; y++) {
      const w = this.half(y);
      if (w <= 0) continue;
      g.set(CX - w, y, '#2a2d35');
      g.set(CX + w - 1, y, '#1f222a');
    }
  }

  /** The combination cover, gold on the visor for commanders and above. */
  private cover(): void {
    const { g, extra, look } = this;
    if (look.hairStyle !== 'bald') this.temples(13, look.feminine ? 24 : 19);
    const top = ramp(extra.capTop, '#3a4460');
    const w0 = this.half(14) + 1;
    this.band(3, 8, (y) => w0 + [0.4, 2, 2.8, 2.8, 2, 1][y - 3]!, (dx, y, w) =>
      dx > w - 3 ? top[1]! : y === 8 ? top[1]! : y < 5 && dx < 2 ? top[4]! : dx > w - 7 ? mixHex(top[1]!, top[2]!, 0.5) : top[2]!,
    );
    this.band(9, 11, () => w0, (dx) => (dx < -w0 + 3 ? '#34363f' : '#1c1d24'));
    this.band(12, 12, () => w0 - 0.4, (dx) => (dx < 0 ? '#f0cc58' : '#c49a28'));
    // Eagle and shield.
    g.stamp(20, 5, ['..yYYy..', 'gyyYYyyg', '.gyssyg.', '..yssy..', '..gyyg..', '...gg...'], { y: '#dcb032', Y: '#fbe38a', g: '#96701c', s: '#d9e2e8' });
    this.band(13, 15, (y) => w0 - (y - 13) * 1.8, (dx, y, _w, x) => {
      if (extra.leaf && y === 13 && Math.abs(dx) > 2) return x % 3 === 0 ? '#fbe38a' : x % 3 === 1 ? '#c9a02c' : '#16161c';
      return y === 13 && dx < -3 ? '#50525e' : '#131319';
    });
    this.band(16, 16, (y) => this.half(y) - 1, () => this.skin.dd);
  }

  // -------------------------------------------------------------------------
  // What they wear
  // -------------------------------------------------------------------------

  body(): void {
    const { g, look } = this;
    const base = look.uniform === 'jersey' ? look.jersey : UNIFORM[look.uniform];
    const c = ramp(base);
    const slim = look.feminine ? 0.9 : 1;
    this.band(36, 47, (y) => Math.min(23.6, along([[36, 7], [38, 13], [40, 17.5], [43, 21], [47, 23]], y) * slim), (dx, y, w) =>
      dx > w - 3 ? c[0]! : dx > w - 8 ? c[1]! : dx < -w + 4 && y > 38 ? c[4]! : dx < -w + 8 && y > 39 ? c[3]! : c[2]!,
    );
    // Sleeve seams.
    this.both(11, 43, 1, 5, c[1]!);

    switch (look.uniform) {
      case 'khaki': {
        this.collar(c, '#f0eee6');
        const metal = look.device === 'chief' ? '#e2b52e' : '#e4eaee';
        for (const x of [16, 30]) {
          g.rect(x, 39, 2, 2, metal);
          g.set(x, 39, '#ffffff');
          if (look.device === 'captain') g.rect(x - 1, 39, 4, 1, metal);
        }
        g.rect(24, 42, 1, 6, c[1]!);
        g.set(24, 44, c[4]!);
        this.ribbons(13, 44);
        g.rect(29, 43, 8, 3, '#15161b');
        g.rect(30, 44, 6, 1, '#e8e4d8');
        break;
      }
      case 'flightsuit': {
        this.collar(c, '#3a2c22');
        g.rect(23, 41, 1, 7, '#c9ccc4');
        g.rect(24, 41, 1, 7, c[0]!);
        // Survival harness, squadron patch, leather name tag with wings.
        for (let y = 38; y < 48; y++) {
          g.rect(17 - Math.floor((y - 38) / 5), y, 2, 1, '#3a3f2a');
          g.rect(29 + Math.floor((y - 38) / 5), y, 2, 1, '#2e3222');
        }
        const patch = ramp(look.dept);
        g.stamp(10, 42, ['.ppp.', 'pwppd', 'pppwd', '.pdd.'], { p: patch[2]!, w: '#f4f0e0', d: patch[1]! });
        g.rect(33, 42, 7, 4, '#2a1c14');
        g.rect(34, 43, 5, 1, '#e6be44');
        g.rect(35, 44, 3, 1, '#d8d0bc');
        break;
      }
      case 'jersey': {
        // Turtleneck, then the float coat over it with its reflective tape.
        this.band(35, 38, (y) => (look.feminine ? 5.2 : 6.4) + (y - 35) * 0.3, (dx) => (dx > 2 ? c[0]! : dx < -3 ? c[3]! : c[1]!));
        this.both(14, 38, 3, 10, c[1]!);
        g.rect(23, 39, 2, 9, c[0]!);
        this.both(17, 42, 6, 2, '#eef0dc');
        this.both(17, 43, 6, 1, '#b9beaa');
        g.rect(26, 40, 1, 5, '#2a2d35');
        g.rect(26, 45, 1, 2, '#d8362a');
        this.both(9, 42, 3, 2, '#eef0dc');
        break;
      }
      case 'coverall': {
        this.collar(c, '#1c2740');
        g.rect(24, 42, 1, 6, c[0]!);
        g.rect(29, 43, 8, 2, '#1c2740');
        g.rect(30, 43, 6, 1, '#e0b22e');
        g.rect(12, 43, 7, 2, '#1c2740');
        g.rect(13, 43, 5, 1, '#e0b22e');
        this.both(13, 46, 7, 1, c[1]!);
        break;
      }
      case 'jacket': {
        // Goatskin and a mouton collar.
        for (let y = 36; y < 44; y++) {
          const s = 5 + (y - 36) * 1.1;
          for (let k = 0; k < 6; k++) {
            const tuft = (k * 3 + y * 5) % 4;
            g.set(CX - s - k, y, tuft === 0 ? '#a88458' : tuft === 1 ? '#6e5232' : '#8a6a44');
            g.set(CX + s + k - 1, y, tuft === 0 ? '#8a6a44' : tuft === 1 ? '#4e3a24' : '#6e5232');
          }
        }
        g.rect(20, 38, 8, 5, UNIFORM.khaki);
        g.rect(22, 38, 4, 3, '#f0eee6');
        g.rect(23, 43, 2, 5, '#2a1a10');
        g.rect(23, 43, 1, 5, '#d0a62e');
        const patch = ramp(look.dept);
        g.stamp(9, 43, ['.ppp.', 'pwppd', 'pppwd', '.pdd.'], { p: patch[2]!, w: '#f4f0e0', d: patch[1]! });
        g.rect(32, 43, 8, 4, '#1d130c');
        g.rect(33, 44, 6, 1, '#e6be44');
        g.rect(34, 45, 4, 1, '#d8d0bc');
        break;
      }
    }
  }

  /** An open collar over an undershirt. */
  private collar(c: string[], shirt: string): void {
    const { g } = this;
    for (let y = 37; y < 42; y++) {
      const w = 5 - (y - 37) * 1.05;
      for (let x = 0; x < SIZE; x++) if (Math.abs(x + 0.5 - CX) <= w) g.set(x, y, x >= CX + 1 ? mixHex(shirt, '#202a44', 0.28) : shirt);
    }
    for (let i = 0; i < 6; i++) {
      g.rect(16 + i, 36 + i, 3, 1, c[4]!);
      g.rect(15 + i, 37 + i, 3, 1, c[2]!);
      g.rect(29 - i, 36 + i, 3, 1, c[3]!);
      g.rect(30 - i, 37 + i, 3, 1, c[1]!);
      g.set(17 + i, 38 + i, c[0]!);
      g.set(30 - i, 38 + i, c[0]!);
    }
  }

  private ribbons(x: number, y: number): void {
    const n = this.extra.ribbons;
    if (n <= 0) return;
    const colors = ['#2f5aa8', '#c0392b', '#e8c04a', '#3f8a4a', '#eeeae0', '#7a2f8a', '#d98d4f'];
    for (let i = 0; i < n; i++) {
      const cx = x + (i % 3) * 2;
      const cy = y + 2 - Math.floor(i / 3);
      this.g.rect(cx, cy, 2, 1, colors[(i * 3 + n + this.look.skin.charCodeAt(2)) % colors.length]!);
    }
    this.g.rect(x, y - 1, 6, 1, '#e2b52e');
  }

  dressing(): void {
    if (!this.face.bandage) return;
    const { g } = this;
    this.band(12, 14, (y) => this.half(y) + 1, (dx, y) => (dx > 5 ? '#b9b6ae' : y === 14 ? '#d6d3ca' : '#f2f0e8'));
    g.rect(28, 12, 3, 2, '#c0392b');
    g.rect(29, 13, 1, 1, '#8a241c');
    // A dressing on the cheek too.
    g.rect(15, 26, 4, 2, '#f2f0e8');
    g.set(16, 26, '#c9c5ba');
  }

  paint(): PixelGrid {
    this.hairBehind();
    this.neck();
    this.body();
    this.head();
    this.features();
    if (this.look.headwear === 'none') {
      this.hairFront();
      this.dressing();
    } else this.headwear();
    return this.g;
  }
}

// ---------------------------------------------------------------------------
// The picture
// ---------------------------------------------------------------------------

/** Lit wall behind the sitter in stepped tones, and a rim of its colour. */
function develop(g: PixelGrid, color: string, rim: number, dim = 0): HTMLCanvasElement {
  const c = makeCanvas(SIZE, SIZE);
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(SIZE, SIZE);
  const wall = [0.36, 0.46, 0.56, 0.66, 0.76, 0.84].map((k) => mixHex(color, '#0a1322', k + dim * (1 - k)));
  const glow = mixHex(color, '#ffffff', 0.4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const p = g.get(x, y);
      let out: string;
      if (p) out = x > CX && x < SIZE - 1 && !g.get(x + 1, y) ? mixHex(p, glow, rim) : p;
      else if (g.get(x - 1, y) || g.get(x + 1, y) || g.get(x, y - 1) || g.get(x, y + 1)) out = OUTLINE;
      else {
        const d = Math.hypot((x - 15) / 1.05, y - 13) / 8.2;
        // A checker where one tone meets the next.
        const step = d + ((x + y) % 2 ? 0.14 : -0.14);
        out = wall[Math.max(0, Math.min(wall.length - 1, Math.floor(step)))]!;
      }
      plot(img.data, y * SIZE + x, out);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Just the face, for the 32-pixel photos in lists: a crop, never a shrink. */
function closeUp(full: HTMLCanvasElement): HTMLCanvasElement {
  const c = makeCanvas(32, 32);
  c.getContext('2d')!.drawImage(full, 8, 4, 32, 32, 0, 0, 32, 32);
  return c;
}

/** A developed photo; each print is made the first time it is asked for. */
class Photo {
  private fullUrl = '';
  private faceUrl = '';
  constructor(private readonly picture: HTMLCanvasElement) {}
  get full(): string {
    return (this.fullUrl ||= this.picture.toDataURL('image/png'));
  }
  get face(): string {
    return (this.faceUrl ||= closeUp(this.picture).toDataURL('image/png'));
  }
}

const cache = new Map<string, Photo>();

function photo(key: string, make: () => HTMLCanvasElement): Photo {
  let hit = cache.get(key);
  if (!hit) {
    hit = new Photo(make());
    cache.set(key, hit);
  }
  return hit;
}

function crewPhoto(crew: CrewMember): Photo {
  const mood: Mood = crew.morale >= 66 ? 'happy' : crew.morale < 40 ? 'low' : 'neutral';
  const tired = crew.fatigue >= 65;
  return photo(`${crew.id}|${crew.name}|${crew.rank}|${crew.primary}|${mood}|${tired}|${crew.health}`, () => {
    const look = lookFor(crew);
    const hurt = crew.health === 'injured' || crew.health === 'hospitalized';
    const painter = new Painter(
      // The dressing goes where the headgear would.
      hurt ? { ...look, headwear: 'none' } : look,
      { mood, tired, doubt: false, bandage: hurt, pale: crew.health !== 'healthy' },
      { shades: false, ribbons: look.uniform === 'khaki' ? (crew.rank - 3) * 3 : 0, leaf: false, capTop: '#eceae2' },
    );
    return develop(painter.paint(), look.dept, 0.3, 0.3);
  });
}

function image(src: string, size: number, className: string, alt: string): HTMLImageElement {
  const img = document.createElement('img');
  img.className = className;
  img.src = src;
  img.width = size;
  img.height = size;
  img.alt = alt;
  return img;
}

/**
 * An `<img>` of the photo. At scale 1 it is the 32-pixel close-up used in
 * lists; above that, the whole 48-pixel photograph at a whole-number scale,
 * so pixels stay square.
 */
export function portraitElement(crew: CrewMember, scale = 2, className = 'portrait'): HTMLImageElement {
  const p = crewPhoto(crew);
  return scale === 1 ? image(p.face, 32, className, crew.name) : image(p.full, SIZE * scale, className, crew.name);
}

// ---------------------------------------------------------------------------
// The council
// ---------------------------------------------------------------------------

/**
 * What an officer's portrait needs. Kept structural so the renderer does not
 * depend on the council module.
 */
export interface OfficerSitter {
  id: string;
  name: string;
  rankCode: string;
  opinion: number;
  /** Wears the flight jacket and sometimes aviator glasses. */
  aviator: boolean;
  /** Department colour for the backdrop. */
  color: string;
}

/**
 * The council's portraits: the combination cover, with gold on the visor for
 * commanders and captains, ribbons on khaki, or the leather jacket for
 * aviators. Their expression is their opinion of the captain: a smile when
 * it is high, a level look when it is neutral, a raised brow and a hard
 * mouth when it is low.
 */
export function officerPortraitUrl(o: OfficerSitter): string {
  const mood: Mood = o.opinion >= 30 ? 'happy' : o.opinion <= -20 ? 'low' : 'neutral';
  return photo(`off|${o.id}|${o.rankCode}|${mood}`, () => {
    const pick = picker(hashString(o.id + '|officer'));
    const feminine = presentsFeminine(o.name.split(' ')[0] ?? '');
    const skin = SKIN[pick(SKIN.length)]!;
    const senior = o.rankCode === 'CAPT' || o.rankCode === 'CMDCM';
    const hair = senior && pick(2) === 0 ? GREY : HAIR[pick(HAIR.length)]!;
    const shades = o.aviator && pick(5) < 2;
    const look: Look = {
      skin,
      hair,
      eyes: EYES[pick(EYES.length)]!,
      feminine,
      face: pick(3),
      nose: pick(3),
      brow: pick(3),
      freckles: false,
      weathered: senior || pick(2) === 0,
      hairStyle: feminine ? (['bun', 'pixie', 'bun'] as const)[pick(3)]! : (['crop', 'tight', 'crop', 'bald'] as const)[pick(4)]!,
      mustache: !feminine && pick(5) === 0,
      glasses: !shades && pick(6) === 0,
      headwear: 'cover',
      uniform: o.aviator ? 'jacket' : 'khaki',
      jersey: '#4f9a3c',
      device: o.rankCode === 'CMDCM' ? 'chief' : o.rankCode === 'CAPT' ? 'captain' : 'officer',
      dept: o.color,
    };
    const painter = new Painter(
      look,
      { mood, tired: false, doubt: mood === 'low', bandage: false, pale: false },
      {
        shades,
        ribbons: 9,
        leaf: o.rankCode === 'CAPT' || o.rankCode === 'CDR',
        capTop: o.rankCode === 'CMDCM' ? UNIFORM.khaki : '#eceae2',
      },
    );
    return develop(painter.paint(), mixHex(o.color, '#1b3354', 0.45), 0.5);
  }).full;
}

export function officerPortraitElement(
  o: OfficerSitter,
  scale = 2,
  className = 'portrait officer-portrait',
): HTMLImageElement {
  return image(officerPortraitUrl(o), SIZE * scale, className, o.name);
}
