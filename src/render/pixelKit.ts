/**
 * Shared tools for the sprites: tone ramps, a small pixel grid, and the
 * drawing helper that keeps double-density art crisp at every zoom.
 *
 * Aircraft and sailors are drawn at two art pixels per world pixel, so there
 * is room for a face, a squadron stripe or a side number. Seen from far off
 * that detail would only shimmer, so each sprite also carries a reduced
 * version at the deck's own density with its outline redrawn.
 */

export type Rgb = [number, number, number];

/** Art pixels per world pixel for aircraft and sailors. */
export const DENSITY = 2;

export function parseHex(hex: string): Rgb {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function toHex(c: Rgb): string {
  return `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

export function mixHex(a: string, b: string, t: number): string {
  const p = parseHex(a);
  const q = parseHex(b);
  return toHex([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]);
}

/**
 * Six tones of one colour, darkest first; index 2 is the colour itself.
 * Shadows drift toward a cool dark and lights toward a warm white, which is
 * what stops a ramp from looking like one colour with the brightness turned.
 */
export function ramp(base: string, dark = '#10142a', light = '#fff6e0'): string[] {
  return [
    mixHex(base, dark, 0.62),
    mixHex(base, dark, 0.34),
    base,
    mixHex(base, light, 0.2),
    mixHex(base, light, 0.42),
    mixHex(base, light, 0.7),
  ];
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** A grid of colours, painted by code and turned into a canvas at the end. */
export class PixelGrid {
  readonly px: (string | null)[];
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.px = new Array<string | null>(w * h).fill(null);
  }
  set(x: number, y: number, c: string): void {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.px[y * this.w + x] = c;
  }
  get(x: number, y: number): string | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.px[y * this.w + x]!;
  }
  rect(x: number, y: number, w: number, h: number, c: string): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  /** Character art: each letter looked up in `key`, unknown ones transparent. */
  stamp(x: number, y: number, rows: readonly string[], key: Record<string, string>, flip = false): void {
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        const c = key[row[i]!];
        if (c) this.set(x + (flip ? row.length - 1 - i : i), y + j, c);
      }
    });
  }
  /** Every empty pixel touching a painted one, side by side, not diagonally. */
  outline(color: string): void {
    const edge: number[] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.px[y * this.w + x]) continue;
        if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) edge.push(y * this.w + x);
      }
    }
    for (const i of edge) this.px[i] = color;
  }
  toCanvas(): HTMLCanvasElement {
    const c = makeCanvas(this.w, this.h);
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(this.w, this.h);
    this.px.forEach((p, i) => {
      if (p) plot(img.data, i, p);
    });
    ctx.putImageData(img, 0, 0);
    return c;
  }
}

const parsed = new Map<string, Rgb>();

/** Write one opaque pixel of image data; colours are parsed once each. */
export function plot(data: Uint8ClampedArray, i: number, color: string): void {
  let c = parsed.get(color);
  if (!c) {
    c = parseHex(color);
    parsed.set(color, c);
  }
  data[i * 4] = c[0];
  data[i * 4 + 1] = c[1];
  data[i * 4 + 2] = c[2];
  data[i * 4 + 3] = 255;
}

// ---------------------------------------------------------------------------
// Sprites at two densities
// ---------------------------------------------------------------------------

export interface Art {
  /** Full detail, `DENSITY` art pixels per world pixel. */
  hi: HTMLCanvasElement;
  /** The same at one art pixel per world pixel, for the wide view. */
  lo: HTMLCanvasElement;
  /** `hi` enlarged without smoothing; made the first time it is needed. */
  big?: HTMLCanvasElement;
}

const BIG = 3;

/**
 * Half-size copy. Each world pixel takes the average of the painted art
 * pixels it covers, leaving the outline out of the average, and then gets a
 * fresh outline: averaging the line in would turn every small part to mud.
 */
export function reduce(hi: HTMLCanvasElement, outline: string): HTMLCanvasElement {
  const w = Math.ceil(hi.width / DENSITY);
  const h = Math.ceil(hi.height / DENSITY);
  const src = hi.getContext('2d')!.getImageData(0, 0, hi.width, hi.height);
  const line = parseHex(outline);
  const grid = new PixelGrid(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let n = 0;
      const sum: Rgb = [0, 0, 0];
      for (let j = 0; j < DENSITY; j++) {
        for (let i = 0; i < DENSITY; i++) {
          const sx = x * DENSITY + i;
          const sy = y * DENSITY + j;
          if (sx >= hi.width || sy >= hi.height) continue;
          const o = (sy * hi.width + sx) * 4;
          if (src.data[o + 3]! < 128) continue;
          if (src.data[o] === line[0] && src.data[o + 1] === line[1] && src.data[o + 2] === line[2]) continue;
          n++;
          for (let k = 0; k < 3; k++) sum[k] = sum[k]! + src.data[o + k]!;
        }
      }
      if (n >= 2) grid.set(x, y, toHex([sum[0] / n, sum[1] / n, sum[2] / n]));
    }
  }
  grid.outline(outline);
  return grid.toCanvas();
}

export function makeArt(hi: HTMLCanvasElement, outline: string): Art {
  return { hi, lo: reduce(hi, outline) };
}

/**
 * Draw a sprite at `scale` screen pixels per world pixel. Below 1:1 the
 * reduced copy is smoothed; where the art lands on whole pixels it is drawn
 * hard; in between, an enlarged copy is scaled down, which keeps every art
 * pixel the same width instead of some at one screen pixel and some at two.
 */
export function drawArt(ctx: CanvasRenderingContext2D, art: Art, x: number, y: number, w: number, h: number, scale: number): void {
  const step = scale / DENSITY;
  const smooth = ctx.imageSmoothingEnabled;
  if (scale <= 1.01) {
    ctx.imageSmoothingEnabled = scale < 0.99;
    ctx.drawImage(art.lo, x, y, w, h);
  } else if (Math.abs(step - Math.round(step)) < 0.01) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art.hi, x, y, w, h);
  } else {
    if (!art.big) {
      art.big = makeCanvas(art.hi.width * BIG, art.hi.height * BIG);
      const b = art.big.getContext('2d')!;
      b.imageSmoothingEnabled = false;
      b.drawImage(art.hi, 0, 0, art.big.width, art.big.height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(art.big, x, y, w, h);
  }
  ctx.imageSmoothingEnabled = smooth;
}
