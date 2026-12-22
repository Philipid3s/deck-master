import { afterEach, describe, expect, it } from 'vitest';
import readme from '../README.md?raw';
import { newCampaign } from '../src/core/newGame';
import { autosave, loadLatest, saveGame } from '../src/core/save';
import { SPECIALTIES } from '../src/data/specialties';
import { setLocale } from '../src/i18n';
import { COMMAND_SHEET, PANEL_COMMANDS, keyCommand, type KeyPress } from '../src/ui/commands';
import { matchesSearch } from '../src/ui/rosterFilter';

const press = (key: string, more: Partial<KeyPress> = {}): KeyPress => ({
  key,
  code: '',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...more,
});

describe('keyboard commands', () => {
  it('opens each main menu with its own key, in either case', () => {
    expect(new Set(PANEL_COMMANDS.map((c) => c.key)).size).toBe(PANEL_COMMANDS.length);
    for (const c of PANEL_COMMANDS) {
      expect(keyCommand(press(c.key))).toEqual({ kind: 'panel', panel: c.id });
      expect(keyCommand(press(c.key.toLowerCase()))).toEqual({ kind: 'panel', panel: c.id });
    }
  });

  it('acts on every single-letter key the controls sheet promises', () => {
    const letters = COMMAND_SHEET.flatMap((g) => g.rows).flatMap((r) => r.keys).filter((k) => /^[A-Z]$/.test(k));
    expect(letters.length).toBeGreaterThan(PANEL_COMMANDS.length);
    expect(new Set(letters).size).toBe(letters.length);
    for (const k of letters) expect(keyCommand(press(k)), k).not.toBeNull();
  });

  it('documents every letter in the README', () => {
    const controls = readme.slice(readme.indexOf('## Controls'), readme.indexOf('## Two campaigns'));
    for (const k of COMMAND_SHEET.flatMap((g) => g.rows).flatMap((r) => r.keys)) {
      if (/^[A-Z]$/.test(k)) expect(controls, k).toContain(`\`${k}\``);
    }
  });

  it('changes deck from the digit row of a French keyboard, without Shift', () => {
    expect(keyCommand(press('3', { code: 'Digit3' }))).toEqual({ kind: 'deck', deck: 3 });
    expect(keyCommand(press('"', { code: 'Digit3' }))).toEqual({ kind: 'deck', deck: 3 });
    expect(keyCommand(press('9', { code: 'Digit9' }))).toBeNull();
  });

  it('leaves the browser its own shortcuts', () => {
    expect(keyCommand(press('c', { ctrlKey: true }))).toBeNull();
    expect(keyCommand(press('s', { metaKey: true }))).toBeNull();
  });
});

describe('roster search', () => {
  const crew = newCampaign(4242).crew;

  it('finds a person by family name, whatever the case', () => {
    const c = crew[0]!;
    const family = c.name.split(' ').pop()!;
    for (const q of [family, family.toLowerCase(), family.toUpperCase(), c.name, ` ${family} `]) {
      expect(matchesSearch(c, q), q).toBe(true);
    }
    expect(matchesSearch(c, 'zzzz')).toBe(false);
  });

  it('finds a trade in both languages, with or without accents', () => {
    setLocale('fr');
    const c = crew.find((x) => SPECIALTIES[x.primary].name.length > 0)!;
    const word = SPECIALTIES[c.primary].name.split(' ')[0]!;
    expect(matchesSearch(c, word)).toBe(true);
    setLocale('en');
    expect(matchesSearch({ ...c, name: 'Zoé Lefèvre' }, 'lefevre zoe')).toBe(true);
  });
});

describe('continuing a campaign', () => {
  const g = globalThis as { localStorage?: unknown };
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new Map<string, string>();
  const install = () => {
    store.clear();
    Object.defineProperty(g, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    });
  };
  afterEach(() => {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete g.localStorage;
  });
  const onDay = (day: number) => ({ ...newCampaign(1), day });

  it('picks up whichever save was written last', () => {
    install();
    expect(loadLatest()).toBeNull();
    saveGame(onDay(5));
    autosave(onDay(12));
    expect(loadLatest()?.day).toBe(12);
    // A new campaign saved by hand is what the player last did, day 1 or not.
    saveGame(onDay(1));
    expect(loadLatest()?.day).toBe(1);
  });

  it('takes the later day for saves from before the order was recorded', () => {
    install();
    saveGame(onDay(5));
    autosave(onDay(12));
    store.delete('deck-master.latest');
    expect(loadLatest()?.day).toBe(12);
  });
});
