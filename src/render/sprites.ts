import type { Look } from './look';
import { makeArt, mixHex, PixelGrid, type Art } from './pixelKit';

/**
 * The ship's company, as they walk the decks.
 *
 * Each figure is assembled from character art — a head, a torso, a pair of
 * legs — for three facings and a handful of poses, then coloured with that
 * person's own skin, hair and uniform. The art below is legible as text on
 * purpose: change a letter, change a pixel.
 *
 *   C c D   headgear, lit / plain / shaded      H h d   hair, the same
 *   s S     skin and its shadow                 k       eyes
 *   w v V   vest, lit / plain / shaded          a A     sleeve
 *   x       reflective tape                     t T     trousers
 *   b       boots, belt                         m g G   ear cups, goggles
 *   y       badge, wands and tools
 */

export type Facing = 'front' | 'back' | 'left' | 'right';
/** Walk frames 0-3; 4 and 5 alternate while someone is at work. */
export type SailorFrame = 0 | 1 | 2 | 3 | 4 | 5;

export interface Outfit {
  head: 'cranial' | 'cap' | 'bare';
  headColor: string;
  vest: string;
  sleeve: string;
  trousers: string;
  /** Reflective tape on the vest: the flight deck float coat. */
  tape: boolean;
  /** Aircraft directors signal with lit wands. */
  wands: boolean;
  bandage: boolean;
}

const W = 16;
const H = 20;
const OUTLINE = '#10151d';

type Rows = readonly string[];

const HEADS: Record<'cranial' | 'cap', Record<'front' | 'back' | 'side', Rows>> = {
  cranial: {
    front: ['..CCcc..', '.CCcccD.', '.CccccD.', 'mgGggGgm', 'msssssSm', '.sksskS.', '.sssssS.', '..sSSS..'],
    back: ['..CCcc..', '.CCcccD.', '.CccccD.', 'mxxxxxxm', 'mccccDDm', '.cccDDD.', '.hhhhdd.', '..sSSS..'],
    side: ['..CCcc..', '.CCcccD.', '.CccccD.', '.cccgGg.', '.cmmsss.', '.cmmsks.', '..mssss.', '...sSS..'],
  },
  cap: {
    front: ['..CCcc..', '.CCcccD.', '.CcyycD.', 'DDDDDDDD', 'hsssssSd', '.sksskS.', '.sssssS.', '..sSSS..'],
    back: ['..CCcc..', '.CCcccD.', '.CccccD.', '.ccccDD.', 'hHhhhhdd', '.hhhhdd.', '.hhhddd.', '..sSSS..'],
    side: ['..CCcc..', '.CCcccD...', '.CccccDDDD', '.hhhsss.', '.hhSsss.', '.hhssks.', '..Sssss.', '...sSS..'],
  },
};

/** Bare heads, by how the hair is worn. */
function bareHead(style: Look['hairStyle'], view: 'front' | 'back' | 'side'): Rows {
  if (style === 'bald') {
    if (view === 'back') return ['..ssss..', '.sssssS.', '.sssssS.', '.sssssS.', '.ssssSS.', '.ssssSS.', '.sssSSS.', '..sSSS..'];
    if (view === 'side') return ['..ssss..', '.sssssS.', '.ssssss.', '.ssssss.', '.sSssss.', '.ssssks.', '..sssss.', '...sSS..'];
    return ['..ssss..', '.sssssS.', '.sssssS.', '.sssssS.', '.sssssS.', '.sksskS.', '.sssssS.', '..sSSS..'];
  }
  if (style === 'bob') {
    if (view === 'back') return ['..HHhh..', '.HHhhhd.', 'hHhhhhhd', 'hHhhhhdd', 'hhhhhhdd', 'hhhhhhdd', 'hhhhhddd', '.hh..dd.'];
    if (view === 'side') return ['..HHhh..', '.HHhhhd.', 'hHhhhhd.', 'hhhhsss.', 'hhhhsss.', 'hhhhsks.', 'hhhssss.', '.hhsSS..'];
    return ['..HHhh..', '.HHhhhd.', 'hHhhhhhd', 'hhsssshd', 'hsssssSd', 'hsksskSd', 'hsssssSd', '.hsSSSd.'];
  }
  if (style === 'curly') {
    if (view === 'back') return ['.HhHhhd.', 'HhhhhhdD', 'hHhhhhdd', 'hhhhhhdd', '.hhhhdd.', '.hhhhdd.', '.shhddS.', '..sSSS..'];
    if (view === 'side') return ['.HhHhhd.', 'HhhhhhD.', 'hHhhhhd.', 'hhhhsss.', '.hhSsss.', '.hsssks.', '..sssss.', '...sSS..'];
    return ['.HhHhhd.', 'HhhhhhdD', 'hHhhhhhd', 'hhsssshd', '.sssssS.', '.sksskS.', '.sssssS.', '..sSSS..'];
  }
  if (view === 'back') return ['..HHhh..', '.HHhhhd.', '.Hhhhhd.', '.hhhhdd.', '.hhhhdd.', '.shhddS.', '.ssssSS.', '..sSSS..'];
  if (view === 'side') return ['..HHhh..', '.HHhhhd.', '.Hhhhhd.', '.hhhsss.', '.hhSsss.', '.hsssks.', '..sssss.', '...sSS..'];
  return ['..HHhh..', '.HHhhhd.', '.Hhhhhd.', '.hhsshd.', '.sssssS.', '.sksskS.', '.sssssS.', '..sSSS..'];
}

/** Torso, arms included, ten wide. Arms swing against the legs. */
const TORSO: Record<'front' | 'back', Record<'still' | 'swingL' | 'swingR', Rows>> = {
  front: {
    still: ['.awvvvvVA.', 'aawvVvvVAA', 'aaxxxxxxAA', 'aavvVvvVAA', 'ssvvVvvVSS', '..bbbbbb..'],
    swingL: ['.awvvvvVA.', 'aawvVvvVAA', 'aaxxxxxxAA', 'ssvvVvvVAA', '..vvVvvVAA', '..bbbbbbSS'],
    swingR: ['.awvvvvVA.', 'aawvVvvVAA', 'aaxxxxxxAA', 'aavvVvvVSS', 'aavvVvvV..', 'ssbbbbbb..'],
  },
  back: {
    still: ['.awvvvvVA.', 'aawvvvvVAA', 'aaxxxxxxAA', 'aavvvvvVAA', 'ssvvvvVVSS', '..bbbbbb..'],
    swingL: ['.awvvvvVA.', 'aawvvvvVAA', 'aaxxxxxxAA', 'ssvvvvvVAA', '..vvvvVVAA', '..bbbbbbSS'],
    swingR: ['.awvvvvVA.', 'aawvvvvVAA', 'aaxxxxxxAA', 'aavvvvvVSS', 'aavvvvVV..', 'ssbbbbbb..'],
  },
};

const TORSO_SIDE: Record<'still' | 'fore' | 'aft' | 'reach' | 'lift', Rows> = {
  still: ['..wvvV....', '..waaVV...', '..xaaxx...', '..vaaVV...', '..vssVV...', '..bbbbb...'],
  fore: ['..wvvV....', '..wvaaV...', '..xxaaax..', '..vvVaass.', '..vvVVV...', '..bbbbb...'],
  aft: ['..wvvV....', '..aavVV...', '.aaxxxx...', 'ssvvvVV...', '..vvvVV...', '..bbbbb...'],
  reach: ['..wvvV....', '..wvaaV...', '..xxaaaassy', '..vvVVV..y', '..vvVVV...', '..bbbbb...'],
  lift: ['..wvvV...y', '..wvaaassy', '..xxaaxx..', '..vvVVV...', '..vvVVV...', '..bbbbb...'],
};

/** Both arms out with the wands: come ahead, and hold. */
const DIRECTOR: Record<'out' | 'up', Rows> = {
  out: ['..awvvvvVA..', 'yssawvVvvVASSy', '..xxxxxxxx..', '...vvVvvV...', '...vvVvvV...', '...bbbbbb...'],
  up: ['y.awvvvvVA.y', 'ssawvVvvVASS', '...xxxxxx...', '...vvVvvV...', '...vvVvvV...', '...bbbbbb...'],
};

const LEGS: Record<'front' | 'side', Record<'stand' | 'A' | 'B', Rows>> = {
  front: {
    stand: ['..tttTTT..', '..tt..TT..', '..tt..TT..', '..bb..bb..'],
    A: ['..tttTTT..', '..tt..TT..', '..tt..bb..', '..bb......'],
    B: ['..tttTTT..', '..tt..TT..', '..bb..TT..', '......bb..'],
  },
  side: {
    stand: ['...ttT....', '...ttT....', '...ttT....', '...bbb....'],
    A: ['...tttT...', '..TT.tt...', '.TT...tt..', '.bb...bbb.'],
    B: ['...tttT...', '..tt.TT...', '.tt...TT..', '.bb...bbb.'],
  },
};

const cache = new Map<string, Art>();

/** One frame of one person, in one outfit. Drawn on demand and kept. */
export function sailorSprite(look: Look, outfit: Outfit, facing: Facing, frame: SailorFrame): Art {
  const key = [
    look.skin, look.hair, look.hairStyle, outfit.head, outfit.headColor, outfit.vest, outfit.sleeve,
    outfit.trousers, +outfit.tape, +outfit.wands, +outfit.bandage, facing, frame,
  ].join('|');
  const hit = cache.get(key);
  if (hit) return hit;

  const dark = '#10142a';
  const c: Record<string, string> = {
    C: mixHex(outfit.headColor, '#ffffff', 0.38),
    c: outfit.headColor,
    D: mixHex(outfit.headColor, dark, 0.38),
    H: mixHex(look.hair, '#ffe9c0', 0.25),
    h: look.hair,
    d: mixHex(look.hair, dark, 0.35),
    s: look.skin,
    S: mixHex(look.skin, '#5a2030', 0.3),
    k: '#1a1418',
    w: mixHex(outfit.vest, '#ffffff', 0.28),
    v: outfit.vest,
    V: mixHex(outfit.vest, dark, 0.32),
    a: outfit.sleeve,
    A: mixHex(outfit.sleeve, dark, 0.32),
    x: outfit.tape ? '#e9ecd8' : outfit.vest,
    t: outfit.trousers,
    T: mixHex(outfit.trousers, dark, 0.35),
    b: '#231d1c',
    m: '#2a2d35',
    g: '#6fb0cf',
    G: '#c8ecf5',
    y: outfit.wands ? '#ffd23a' : '#c9d2d8',
  };

  const g = new PixelGrid(W, H);
  const side = facing === 'left' || facing === 'right';
  const view = side ? 'side' : facing;
  const flip = facing === 'left';
  const working = frame >= 4;
  const stride = frame === 0 ? 'A' : frame === 2 ? 'B' : 'stand';
  // Weight drops as the foot lands.
  const dip = stride === 'stand' ? 0 : 1;
  const mid = (rows: Rows) => Math.floor((W - Math.max(...rows.map((r) => r.length))) / 2);
  const paint = (rows: Rows, y: number, x = mid(rows)) => {
    const wide = Math.max(...rows.map((r) => r.length));
    rows.forEach((row, j) => {
      const indent = side ? 0 : Math.floor((wide - row.length) / 2);
      const at = flip ? W - x - row.length : x + indent;
      g.stamp(at, y + j, [row], c, flip);
    });
  };

  paint(LEGS[side ? 'side' : 'front'][stride], 15);
  if (side) {
    paint(TORSO_SIDE[working ? (frame === 4 ? 'reach' : 'lift') : stride === 'A' ? 'aft' : stride === 'B' ? 'fore' : 'still'], 9 + dip);
  } else if (working && outfit.wands && facing === 'front') {
    paint(DIRECTOR[frame === 4 ? 'out' : 'up'], 9);
  } else {
    paint(TORSO[facing as 'front' | 'back'][working ? (frame === 4 ? 'swingL' : 'still') : stride === 'A' ? 'swingL' : stride === 'B' ? 'swingR' : 'still'], 9 + dip);
  }

  const head = outfit.head === 'bare' ? bareHead(look.hairStyle, view) : HEADS[outfit.head][view];
  const hx = side ? 3 : 4;
  paint(head, 1 + dip, hx);
  if (look.hairStyle === 'bun') {
    // Worn high off the collar, regulation style.
    if (outfit.head === 'bare') paint(side ? ['Hh'] : ['.Hh.'], 0 + dip, side ? 5 : 6);
    if (facing === 'back') paint(['Hhd', 'hhd'], 5 + dip, 6);
  }
  if (outfit.bandage && outfit.head === 'bare') {
    const y = 3 + dip;
    for (let x = 0; x < W; x++) if (x >= (side ? 4 : 5) && x <= (side ? 9 : 10) && g.get(x, y)) g.set(flip ? W - 1 - x : x, y, '#eeeae0');
  }

  g.outline(OUTLINE);
  const art = makeArt(g.toCanvas(), OUTLINE);
  cache.set(key, art);
  return art;
}
