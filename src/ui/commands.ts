/**
 * Every command the keyboard reaches, stated once.
 *
 * The bottom bar, the key handler, the menu and the controls sheet all read
 * from here, so a shortcut can never exist without being shown on screen.
 * Free of the DOM, so the tests can check it.
 */

export type PanelId = 'council' | 'tasking' | 'roster' | 'missions' | 'development';

export interface PanelCommand {
  id: PanelId;
  label: string;
  key: string;
  /** What the panel is for; shown on hover and on the controls sheet. */
  body: string;
}

/** The five main menus, in the order of the bottom bar. */
export const PANEL_COMMANDS: readonly PanelCommand[] = [
  {
    id: 'council',
    label: 'COUNCIL',
    key: 'C',
    body: 'Your department heads: their advice, and what they may run for you',
  },
  {
    id: 'tasking',
    label: 'TASKING',
    key: 'A',
    body: 'Who flies what today: the air tasking order',
  },
  {
    id: 'roster',
    label: 'STAFF',
    key: 'S',
    body: 'Everyone aboard: search, sort and find a person',
  },
  {
    id: 'missions',
    label: 'MISSIONS',
    key: 'M',
    body: 'The operations on offer, or the one in hand',
  },
  {
    id: 'development',
    label: 'DEVELOPMENT',
    key: 'D',
    body: 'Buy aircraft, equipment and stores, upgrade the ship, recruit',
  },
];

export interface CommandRow {
  keys: readonly string[];
  body: string;
}

export interface CommandGroup {
  title: string;
  rows: readonly CommandRow[];
}

/** The controls sheet, group by group. */
export const COMMAND_SHEET: readonly CommandGroup[] = [
  {
    title: 'THE SHIP',
    rows: [
      { keys: ['CLICK'], body: 'Inspect a room, a person or an aircraft' },
      { keys: ['DRAG'], body: 'Move the view' },
      { keys: ['WHEEL'], body: 'Zoom toward the cursor' },
      { keys: ['↑', '↓', 'SHIFT+WHEEL'], body: 'Go up or down a deck' },
      { keys: ['1–8'], body: 'Go straight to a deck' },
      { keys: ['F'], body: 'Fit the whole deck in view' },
    ],
  },
  {
    title: 'MENUS',
    rows: PANEL_COMMANDS.map((c) => ({ keys: [c.key], body: c.body })),
  },
  {
    title: 'THE DAY',
    rows: [
      { keys: ['T'], body: 'What needs attending to: decisions and alerts' },
      { keys: ['J'], body: 'The journal: what happened, day by day' },
      { keys: ['ENTER'], body: 'End the day, once every decision is answered' },
      { keys: ['ESC'], body: 'Go back or close; with nothing open, the game menu' },
      { keys: ['H'], body: 'This list' },
    ],
  },
];

export type KeyCommand =
  | { kind: 'panel'; panel: PanelId }
  | { kind: 'deck'; deck: number }
  | { kind: 'deckStep'; by: 1 | -1 }
  | { kind: 'fit' | 'alerts' | 'journal' | 'endDay' | 'help' | 'escape' };

export interface KeyPress {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/**
 * What a key press asks for, or null.
 *
 * Browser shortcuts (Ctrl+C, Ctrl+F...) are left alone. The digit row is
 * also read by its position: on a French AZERTY keyboard the unshifted top
 * row types "&é\"'(-è_", and a player should not have to hold Shift to
 * change deck.
 */
export function keyCommand(e: KeyPress): KeyCommand | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;

  switch (e.key) {
    case 'ArrowUp':
      return { kind: 'deckStep', by: -1 };
    case 'ArrowDown':
      return { kind: 'deckStep', by: 1 };
    case 'Escape':
      return { kind: 'escape' };
    case 'Enter':
      return { kind: 'endDay' };
    case '?':
    case 'F1':
      return { kind: 'help' };
  }

  if (/^[1-8]$/.test(e.key)) return { kind: 'deck', deck: Number(e.key) };
  const row = /^Digit([1-8])$/.exec(e.code);
  if (row) return { kind: 'deck', deck: Number(row[1]) };

  const letter = e.key.toUpperCase();
  const panel = PANEL_COMMANDS.find((c) => c.key === letter);
  if (panel) return { kind: 'panel', panel: panel.id };
  switch (letter) {
    case 'F':
      return { kind: 'fit' };
    case 'T':
      return { kind: 'alerts' };
    case 'J':
      return { kind: 'journal' };
    case 'H':
      return { kind: 'help' };
  }
  return null;
}
