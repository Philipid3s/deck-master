import { LOCALES, LOCALE_NAMES, getLocale, setLocale, t } from '../i18n';
import { shipAudio } from './audio';
import { COMMAND_SHEET } from './commands';
import { append, button, clear, div, keycap, sectionTitle, span } from './dom';
import { Modal } from './modal';

/** What the menu can ask of the game. */
export interface GameMenuActions {
  help(): void;
  exportSave(): void;
  toTitle(): void;
}

/**
 * The game menu, at the right of the top bar and on Escape: everything that
 * is about the game rather than the ship. It keeps the top bar short enough
 * to stay on one line in either language.
 */
export class GameMenu {
  readonly root: HTMLDivElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly list: HTMLDivElement;
  private open = false;

  constructor(private actions: GameMenuActions) {
    this.root = div('game-menu');
    this.toggleBtn = button('MENU', '', () => this.setOpen(!this.open));
    this.toggleBtn.setAttribute('aria-haspopup', 'true');
    this.list = div('gm-list hidden');
    append(this.root, this.toggleBtn, this.list);
    // Pressing anywhere else puts it away.
    document.addEventListener('mousedown', (e) => {
      if (this.open && e.target instanceof Node && !this.root.contains(e.target)) this.setOpen(false);
    });
  }

  get isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean): void {
    this.open = open;
    this.list.classList.toggle('hidden', !open);
    this.render();
    if (open) this.list.querySelector('button')?.focus();
    else if (this.list.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }

  render(): void {
    this.toggleBtn.textContent = t('MENU');
    this.toggleBtn.title = t('Controls, sound, language, saves (Esc)');
    this.toggleBtn.setAttribute('aria-expanded', String(this.open));
    if (!this.open) return;
    clear(this.list);

    const run = (action: () => void) => () => {
      this.setOpen(false);
      action();
    };
    const controls = button('CONTROLS', '', run(() => this.actions.help()));
    append(controls, keycap('H'));

    const sound = button(shipAudio.muted ? 'SOUND OFF' : 'SOUND ON', '', () => {
      shipAudio.unlock();
      shipAudio.setMuted(!shipAudio.muted);
      this.render();
      // The list was redrawn: stay on the same line for a keyboard player.
      this.list.querySelectorAll('button')[1]?.focus();
    });
    sound.title = t('Toggle ambient sound');

    const lang = div('tempo-group gm-lang');
    for (const code of LOCALES) {
      const b = document.createElement('button');
      b.textContent = LOCALE_NAMES[code];
      b.lang = code;
      b.classList.toggle('active', code === getLocale());
      b.addEventListener('click', () => setLocale(code));
      lang.appendChild(b);
    }

    const file = button('EXPORT', '', run(() => this.actions.exportSave()));
    file.title = t('Download the campaign as a file');

    append(
      this.list,
      controls,
      sound,
      lang,
      file,
      button('SAVE AND RETURN TO TITLE', '', run(() => this.actions.toTitle())),
    );
  }
}

/** The controls sheet: every command, whether it has a button or not. */
export class ControlsModal {
  private modal = new Modal();

  get root(): HTMLDivElement {
    return this.modal.root;
  }

  get isOpen(): boolean {
    return this.modal.isOpen;
  }

  close(): void {
    this.modal.close();
  }

  open(): void {
    this.modal.open('CONTROLS');
    this.render();
  }

  render(): void {
    if (!this.modal.isOpen) return;
    clear(this.modal.body);
    clear(this.modal.foot);
    const sheet = div('command-sheet');
    for (const group of COMMAND_SHEET) {
      const block = div('command-group');
      append(block, sectionTitle(group.title));
      for (const row of group.rows) {
        const line = div('command-row');
        const keys = div('command-keys');
        for (const k of row.keys) append(keys, keycap(t(k, 'key')));
        append(line, keys, span('command-text', t(row.body)));
        append(block, line);
      }
      append(sheet, block);
    }
    append(this.modal.body, sheet);
    append(this.modal.foot, button('DONE', 'primary', () => this.modal.close()));
  }
}
