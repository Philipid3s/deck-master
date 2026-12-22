/** Dev-only art sheet: every baked sprite at 1x and 4x, for iterating on the art. */
import { bakedAircraft } from '../src/render/pixelArt';
import { AIRCRAFT_TYPES } from '../src/data/aircraft';
import { sailorSprite, type Facing, type Outfit, type SailorFrame } from '../src/render/sprites';
import { lookFor, UNIFORM } from '../src/render/look';
import { squadronFor } from '../src/data/names';

const host = document.getElementById('aircraft')!;
const SCALE = 4;

function show(parent: HTMLElement, src: HTMLCanvasElement, label: string, scale: number, shadow?: HTMLCanvasElement): void {
  const cell = document.createElement('div');
  cell.className = 'cell';
  const c = document.createElement('canvas');
  c.width = (src.width + 4) * scale;
  c.height = (src.height + 4) * scale;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#3f4246';
  ctx.fillRect(0, 0, c.width, c.height);
  if (shadow) {
    ctx.globalAlpha = 0.35;
    ctx.drawImage(shadow, 3 * scale, 4 * scale, src.width * scale, src.height * scale);
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(src, scale, scale, src.width * scale, src.height * scale);
  const l = document.createElement('div');
  l.textContent = label;
  cell.append(c, l);
  parent.append(cell);
}

for (const type of AIRCRAFT_TYPES) {
  const row = document.createElement('div');
  row.className = 'row';
  const squadron = squadronFor(type.id, type.role);
  const number = String(type.modexBase + 4);
  for (const pose of ['spread', 'folded', 'flying'] as const) {
    const b = bakedAircraft(type.id, pose, squadron, number);
    show(row, b.lo, '1x', 1, b.shadow.lo);
    show(row, b.hi, `${type.id} ${pose}`, SCALE, b.shadow.hi);
  }
  host.append(row);
}

// Sailors: every facing and frame for a few of the company, on deck and below.
{
  const props = document.getElementById('props')!;
  const people = newCampaign(4242).crew;
  const facings: Facing[] = ['front', 'right', 'back', 'left'];
  const wear: [string, Partial<Outfit>][] = [
    ['yellow', { head: 'cranial', headColor: '#e2c23a', vest: '#e2c23a', sleeve: '#c4a838', tape: true, wands: true }],
    ['green', { head: 'cranial', headColor: '#4f9a3c', vest: '#4f9a3c', sleeve: '#47883a', tape: true }],
    ['white', { head: 'cranial', headColor: '#e8e8e8', vest: '#e8e8e8', sleeve: '#c8c9ce', tape: true }],
    ['working', { vest: '#5b9831' }],
    ['training', { vest: '#3d7cc9', headColor: '#d98d4f' }],
    ['khaki', { vest: '#5b9831', sleeve: UNIFORM.khaki, trousers: UNIFORM.khaki, headColor: '#c0453f' }],
    ['off watch', { head: 'bare', vest: '#6b7681' }],
    ['injured', { head: 'bare', vest: '#c0392b', bandage: true }],
  ];
  wear.forEach(([label, patch], i) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const c = document.createElement('canvas');
    const k = 4;
    c.width = 6 * 18 * k;
    c.height = 4 * 22 * k;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = i < 3 ? '#4b4b4e' : '#39424b';
    ctx.fillRect(0, 0, c.width, c.height);
    const outfit: Outfit = { head: 'cap', headColor: '#4fb3d9', vest: '#5b9831', sleeve: UNIFORM.coverall, trousers: '#2f476c', tape: false, wands: false, bandage: false, ...patch };
    facings.forEach((facing, row) => {
      for (let f = 0; f < 6; f++) {
        const look = lookFor(people[(i * 11 + row * 7) % people.length]!);
        const art = sailorSprite(look, outfit, facing, f as SailorFrame);
        ctx.drawImage(art.hi, (f * 18 + 1) * k, (row * 22 + 1) * k, art.hi.width * k, art.hi.height * k);
      }
    });
    const l = document.createElement('div');
    l.textContent = label;
    cell.append(c, l);
    props.append(cell);
  });
}

(window as unknown as { artReady: boolean }).artReady = true;

// Personnel photographs: the first 48 of a fresh company, at 3x, plus the
// same faces tired, unhappy and injured.
import { newCampaign } from '../src/core/newGame';
import { portraitElement } from '../src/render/portrait';

const crewHost = document.createElement('div');
crewHost.className = 'row';
const title = document.createElement('h3');
title.textContent = 'Personnel photographs (3x)';
document.body.append(title, crewHost);
const company = newCampaign(4242).crew;
for (const c of company.slice(0, 48)) {
  const cell = document.createElement('div');
  cell.className = 'cell';
  const label = document.createElement('div');
  label.textContent = `${c.name.split(' ')[0]} ${c.primary}`;
  cell.append(portraitElement(c, 3), label);
  crewHost.append(cell);
}
const moods = document.createElement('div');
moods.className = 'row';
document.body.append(moods);
for (const c of company.slice(0, 4)) {
  for (const [label, patch] of [
    ['happy', { morale: 90, fatigue: 10, health: 'healthy' }],
    ['tired', { morale: 50, fatigue: 90, health: 'healthy' }],
    ['low', { morale: 20, fatigue: 30, health: 'healthy' }],
    ['injured', { morale: 50, fatigue: 30, health: 'injured' }],
  ] as const) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const l = document.createElement('div');
    l.textContent = label;
    cell.append(portraitElement({ ...c, ...patch }, 3), l);
    moods.append(cell);
  }
}

// The council: sitting officers and candidates at 3x, in all three moods.
import { SEATS_BY_ID } from '../src/core/council';
import { DEPARTMENTS } from '../src/data/specialties';
import { officerPortraitElement } from '../src/render/portrait';

const councilTitle = document.createElement('h3');
councilTitle.textContent = 'Council (3x)';
const councilRow = document.createElement('div');
councilRow.className = 'row';
document.body.append(councilTitle, councilRow);
const campaign = newCampaign(4242);
const officers = [...Object.values(campaign.council!.seats), ...campaign.council!.candidates.slice(0, 8)];
for (const o of officers) {
  if (!o) continue;
  const def = SEATS_BY_ID[o.seat];
  for (const opinion of [60, 0, -50]) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    const l = document.createElement('div');
    l.textContent = `${def.short} ${o.rankCode} ${opinion}`;
    cell.append(
      officerPortraitElement(
        { id: o.id, name: o.name, rankCode: o.rankCode, opinion, aviator: def.aviator, color: DEPARTMENTS[def.dept].color },
        3,
      ),
      l,
    );
    councilRow.append(cell);
  }
}
