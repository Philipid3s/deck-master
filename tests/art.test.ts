import { describe, expect, it } from 'vitest';
import { newCampaign } from '../src/core/newGame';
import { AIRCRAFT_TYPES } from '../src/data/aircraft';
import { SQUADRONS } from '../src/data/names';
import { lookFor } from '../src/render/look';
import { BLUEPRINTS, LIVERIES } from '../src/render/pixelArt';
import { mixHex, parseHex, ramp } from '../src/render/pixelKit';

describe('aircraft art', () => {
  it('draws every type from its own blueprint', () => {
    for (const type of AIRCRAFT_TYPES) expect(BLUEPRINTS[type.id], type.id).toBeDefined();
  });

  it('keeps every blueprint inside the length and span it is fitted by', () => {
    for (const [id, make] of Object.entries(BLUEPRINTS)) {
      const bp = make();
      for (const s of [...bp.shapes, ...bp.folded]) {
        const pts =
          'poly' in s
            ? s.poly
            : 'rect' in s
              ? [[s.rect[0], s.rect[1]], [s.rect[2], s.rect[3]]]
              : [[s.ellipse[0] - s.ellipse[2], s.ellipse[1] - s.ellipse[3]], [s.ellipse[0] + s.ellipse[2], s.ellipse[1] + s.ellipse[3]]];
        for (const [x, y] of pts) {
          // Half a metre of grace: that is the margin left around the sprite.
          expect(x, `${id} length`).toBeGreaterThanOrEqual(-0.8);
          expect(x, `${id} length`).toBeLessThanOrEqual(bp.length + 0.5);
          expect(Math.abs(y!), `${id} span`).toBeLessThanOrEqual(bp.span / 2 + 0.5);
        }
      }
    }
  });

  it('paints every squadron aboard in colours of its own', () => {
    const seen = new Set<string>();
    for (const name of SQUADRONS) {
      const livery = LIVERIES[name.split(' ')[0]!];
      expect(livery, name).toBeDefined();
      seen.add(`${livery!.main}|${livery!.accent}`);
    }
    expect(seen.size).toBe(SQUADRONS.length);
  });
});

describe('faces', () => {
  it('gives the same person the same face, and different people different ones', () => {
    const crew = newCampaign(4242).crew;
    const again = newCampaign(4242).crew;
    crew.forEach((c, i) => expect(lookFor(c)).toEqual(lookFor(again[i]!)));
    const faces = new Set(
      crew.map((c) => {
        const l = lookFor(c);
        return [l.skin, l.hair, l.eyes, l.face, l.nose, l.brow, l.hairStyle, l.mustache, l.glasses].join('|');
      }),
    );
    expect(faces.size).toBeGreaterThan(crew.length * 0.95);
  });

  it('does not change a face with a promotion', () => {
    const c = newCampaign(4242).crew.find((x) => x.rank === 1)!;
    const before = lookFor(c);
    const after = lookFor({ ...c, rank: 2 });
    expect([after.skin, after.hair, after.eyes, after.hairStyle]).toEqual([before.skin, before.hair, before.eyes, before.hairStyle]);
  });
});

describe('tone ramps', () => {
  it('runs from dark to light through the colour itself', () => {
    const sum = (h: string) => parseHex(h).reduce((a, b) => a + b, 0);
    const r = ramp('#8595a4');
    expect(r[2]).toBe('#8595a4');
    for (let i = 1; i < r.length; i++) expect(sum(r[i]!)).toBeGreaterThan(sum(r[i - 1]!));
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});
