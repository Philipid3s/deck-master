import { append, clear, div } from './dom';
import { t } from '../i18n';

const FOCUSABLE = 'button:not(:disabled), input, select, [tabindex="0"]';

/**
 * Shared modal shell: dim overlay, framed panel, escapable.
 *
 * A `hub` modal is one of the main menus. It leaves the bottom bar in view
 * and in reach, so the player moves from one menu to the next without
 * closing anything first.
 */
export class Modal {
  /** Every modal, in the order it was opened; the last open one is on top. */
  private static opened: Modal[] = [];

  readonly root: HTMLDivElement;
  private titleNode: HTMLDivElement;
  private closeBtn: HTMLButtonElement;
  private panel: HTMLDivElement;
  readonly body: HTMLDivElement;
  readonly foot: HTMLDivElement;
  private onCloseCb: (() => void) | null = null;
  private returnTo: HTMLElement | null = null;

  /**
   * Set while the modal shows a page inside itself, such as the candidates
   * for one seat: Escape then goes back to the page before, not all the way
   * out.
   */
  back: (() => void) | null = null;

  constructor(wide = false, readonly hub = false) {
    this.root = div(`overlay${hub ? ' hub' : ''} hidden`);
    this.panel = div(`modal${wide ? ' wide' : ''}`);
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    const head = div('modal-head');
    this.titleNode = div('mt', '');
    this.closeBtn = document.createElement('button');
    this.closeBtn.className = 'close-x';
    this.closeBtn.textContent = '×';
    this.closeBtn.addEventListener('click', () => this.close());
    append(head, this.titleNode, this.closeBtn);

    this.body = div('modal-body');
    this.body.tabIndex = -1;
    this.foot = div('modal-foot');
    append(this.panel, head, this.body, this.foot);
    append(this.root, this.panel);

    // Click the dim area to dismiss.
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) this.close();
      else this.holdFocus();
    });
    this.root.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') this.trapTab(e);
    });
  }

  /** The modal the player is looking at, or null. */
  static top(): Modal | null {
    Modal.opened = Modal.opened.filter((m) => m.isOpen);
    return Modal.opened[Modal.opened.length - 1] ?? null;
  }

  get isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  open(title: string, onClose?: () => void): void {
    if (!this.isOpen) {
      // Give the focus back on closing only to someone who was using the
      // keyboard: after a mouse click it would sit on a button and catch
      // the next Enter.
      const from = document.activeElement;
      this.returnTo = from instanceof HTMLElement && from.matches('button:focus-visible') ? from : null;
    }
    Modal.opened = Modal.opened.filter((m) => m !== this && m.isOpen);
    Modal.opened.push(this);
    this.titleNode.textContent = t(title);
    this.panel.setAttribute('aria-label', this.titleNode.textContent);
    this.closeBtn.title = t('Close (Esc)');
    this.closeBtn.setAttribute('aria-label', t('Close (Esc)'));
    this.onCloseCb = onClose ?? null;
    this.back = null;
    this.root.classList.remove('hidden');
    this.body.scrollTop = 0;
    // The arrow keys and Page Down scroll the panel straight away.
    this.body.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.isOpen) return;
    this.root.classList.add('hidden');
    clear(this.body);
    clear(this.foot);
    const cb = this.onCloseCb;
    this.onCloseCb = null;
    this.back = null;
    const under = Modal.top();
    if (this.returnTo?.isConnected) this.returnTo.focus({ preventScroll: true });
    else if (under) under.body.focus({ preventScroll: true });
    this.returnTo = null;
    cb?.();
  }

  /** Out of sight without closing, e.g. while the day's flying is replayed. */
  suspend(): void {
    this.root.classList.add('hidden');
  }

  resume(): void {
    this.root.classList.remove('hidden');
    Modal.opened = Modal.opened.filter((m) => m !== this);
    Modal.opened.push(this);
    this.body.focus({ preventScroll: true });
  }

  /** Escape: one step back inside the modal, or out of it. */
  escape(): void {
    if (this.back) {
      this.back();
      this.holdFocus();
    } else this.close();
  }

  /**
   * Redraw the body without the keyboard losing its place: the control that
   * had the focus is replaced by the one now standing in the same position.
   */
  redraw(draw: () => void): void {
    const at = this.focusables().indexOf(document.activeElement as HTMLElement);
    const scroll = this.body.scrollTop;
    draw();
    this.body.scrollTop = scroll;
    if (at >= 0) this.focusables()[at]?.focus({ preventScroll: true });
  }

  /** A redraw can remove the focused button; keep the focus in the panel. */
  private holdFocus(): void {
    if (this.isOpen && Modal.top() === this && !this.root.contains(document.activeElement)) {
      this.body.focus({ preventScroll: true });
    }
  }

  private focusables(): HTMLElement[] {
    return [...this.panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
  }

  private trapTab(e: KeyboardEvent): void {
    const all = this.focusables();
    const first = all[0];
    const last = all[all.length - 1];
    if (!first || !last) return;
    const at = document.activeElement;
    if (e.shiftKey && (at === first || at === this.body)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && at === last) {
      e.preventDefault();
      first.focus();
    }
  }
}
