import type { CrewMember, SpecialtyId } from '../core/types';
import { hashString } from '../core/rng';
import { DEPARTMENTS } from '../data/specialties';
import { presentsFeminine } from '../data/names';

/**
 * What a member of the ship's company looks like, drawn from their id.
 *
 * The photograph in the file and the figure walking the deck both read this,
 * so the redhead on the catapult is the redhead in the roster.
 */

export const SKIN = ['#f3cfb1', '#e6b48c', '#cf9366', '#ad7247', '#86552f', '#5f3a21'];
export const HAIR = ['#1f1a1c', '#3a2617', '#5c3a1f', '#8a5a2b', '#b07a3a', '#d6b56b', '#8a3820'];
export const GREY = '#9a9590';
export const EYES = ['#4a2e1c', '#2f5a86', '#3f6e48', '#2a2020', '#6e5426'];

/** Flight deck jerseys, matching the deck view. */
const JERSEY: Partial<Record<SpecialtyId, string>> = {
  handling: '#e2c23a',
  tractor: '#3d6fd1',
  weapons: '#c0392b',
  damagecontrol: '#c0392b',
  flightops: '#4f9a3c',
};

export const UNIFORM = {
  khaki: '#b8a06a',
  flightsuit: '#646b42',
  coverall: '#34507a',
  jacket: '#6a4429',
} as const;

export type HairStyle =
  | 'buzz'
  | 'crop'
  | 'tight'
  | 'bald'
  | 'curly'
  | 'bun'
  | 'bob'
  | 'pixie';

export interface Look {
  skin: string;
  hair: string;
  eyes: string;
  feminine: boolean;
  /** 0 narrow .. 2 wide. */
  face: number;
  /** 0 small .. 2 strong. */
  nose: number;
  /** 0 straight, 1 arched, 2 heavy. */
  brow: number;
  freckles: boolean;
  /** Lines on the face: chiefs and officers have earned some. */
  weathered: boolean;
  hairStyle: HairStyle;
  mustache: boolean;
  glasses: boolean;
  headwear: 'none' | 'cranial' | 'cap' | 'cover';
  uniform: 'khaki' | 'flightsuit' | 'jersey' | 'coverall' | 'jacket';
  jersey: string;
  /** Collar device: chief's gold anchor, officer's silver bars, or neither. */
  device: 'none' | 'chief' | 'officer' | 'captain';
  dept: string;
}

/** A small deterministic generator seeded from the crew id. */
export function picker(seed: number): (n: number) => number {
  let s = seed >>> 0 || 1;
  return (n: number) => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) % n;
  };
}

const looks = new Map<string, Look>();

export function lookFor(crew: CrewMember): Look {
  const key = `${crew.id}|${crew.name}|${crew.rank}|${crew.primary}`;
  const hit = looks.get(key);
  if (hit) return hit;

  const pick = picker(hashString(crew.id + '|face'));
  const feminine = presentsFeminine(crew.name.split(' ')[0] ?? '');
  // Grey comes with seniority, more often than not.
  const greying = crew.rank >= 5 ? pick(3) === 0 : crew.rank >= 4 ? pick(6) === 0 : false;
  const hair = greying ? GREY : HAIR[pick(HAIR.length)]!;
  const hairStyle = feminine
    ? (['bun', 'bun', 'bob', 'pixie'] as const)[pick(4)]!
    : (['buzz', 'crop', 'tight', 'crop', 'curly', 'bald'] as const)[pick(crew.rank >= 4 ? 6 : 5)]!;

  const officer = crew.rank >= 6;
  const chief = crew.rank >= 4;
  const aircrew = crew.primary === 'pilot' || crew.primary === 'aircrew';
  const jersey = JERSEY[crew.primary];
  const uniform: Look['uniform'] = aircrew ? 'flightsuit' : officer || chief ? 'khaki' : jersey ? 'jersey' : 'coverall';
  const headwear: Look['headwear'] =
    uniform === 'jersey' ? 'cranial' : uniform === 'coverall' && pick(3) === 0 ? 'cap' : 'none';

  const look: Look = {
    skin: SKIN[pick(SKIN.length)]!,
    hair,
    feminine,
    face: pick(3),
    hairStyle,
    mustache: !feminine && pick(7) === 0,
    glasses: pick(8) === 0,
    headwear,
    uniform,
    jersey: jersey ?? '#4f9a3c',
    device: officer ? 'officer' : chief ? 'chief' : 'none',
    dept: DEPARTMENTS[crew.department].color,
    eyes: EYES[pick(EYES.length)]!,
    nose: pick(3),
    brow: pick(3),
    freckles: pick(6) === 0,
    weathered: crew.rank >= 4,
  };
  looks.set(key, look);
  return look;
}
