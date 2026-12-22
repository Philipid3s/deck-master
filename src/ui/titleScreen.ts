import type { CampaignMode, GameState } from '../core/types';
import { newCampaign } from '../core/newGame';
import { loadLatest } from '../core/save';
import { DEPLOYMENT_DAYS, isDeployment } from '../core/deployment';
import { pickSaveFile } from './saveFile';
import { shipAudio } from './audio';
import { append, button, disableWith, div, note, span } from './dom';
import { LOCALES, LOCALE_NAMES, getLocale, onLocaleChange, setLocale, t, tf } from '../i18n';

/**
 * The title screen: language, seed, and which campaign to play. Calls
 * `onStart` once with the campaign the player chose, then removes itself.
 */
export function showTitleScreen(host: HTMLElement, onStart: (state: GameState) => void): void {
  const screen = div('title-screen');
  const h1 = document.createElement('h1');
  h1.textContent = 'DECK MASTER';
  append(screen, h1, div('sub', 'USS RESOLUTE — CVN 79'));
  const blurb = div('blurb');
  append(screen, blurb);

  const seedLabel = span('', '');
  const hint = note('');
  // Why the last attempt to load failed, in place of the seed hint.
  // A function, so it follows a change of language.
  let problem: (() => string) | null = null;

  // The language picker sits on the title screen as well as the top bar,
  // so a French player never has to read an English menu to find it.
  const langRow = div('btn-row title-lang');
  const langButtons = LOCALES.map((code) =>
    button(LOCALE_NAMES[code], getLocale() === code ? 'primary' : '', () => {
      setLocale(code);
    }),
  );
  append(langRow, ...langButtons);

  const paintTitle = () => {
    blurb.textContent = t(
      'Command a nuclear aircraft carrier one day at a time. The ship is the interface: navigate the decks, inspect the spaces, and manage the people who keep it running. Every decision costs something.',
    );
    seedLabel.textContent = t('CAMPAIGN SEED');
    hint.textContent = problem
      ? problem()
      : t('A seed makes a campaign reproducible — the same seed and the same decisions replay exactly.');
    langButtons.forEach((b, i) => {
      b.className = `btn ${getLocale() === LOCALES[i] ? 'primary' : ''}`.trim();
      b.textContent = LOCALE_NAMES[LOCALES[i]!];
    });
    newBtn.textContent = t('NEW DEPLOYMENT — 30 DAYS');
    careerBtn.textContent = t('OPEN CAREER');
    continueBtn.textContent = !saved
      ? t('CONTINUE')
      : `${t('CONTINUE')} — ${
          isDeployment(saved)
            ? tf('DAY {n} / {total}', { n: Math.min(saved.day, DEPLOYMENT_DAYS), total: DEPLOYMENT_DAYS })
            : tf('DAY {n}', { n: saved.day })
        }`;
    disableWith(continueBtn, saved ? null : t('No campaign saved in this browser yet'));
    seedInput.placeholder = t('random');
    importBtn.textContent = t('LOAD FROM FILE');
  };
  const stopWatching = onLocaleChange(paintTitle);

  const seedRow = div('seed-row');
  const seedInput = document.createElement('input');
  seedInput.type = 'text';
  seedInput.placeholder = t('random');
  seedInput.style.width = '120px';
  append(seedRow, seedLabel, seedInput);

  const finish = (state: GameState) => {
    stopWatching();
    screen.remove();
    onStart(state);
  };
  const fail = (message: () => string) => {
    problem = message;
    paintTitle();
  };

  const actions = div('btn-row title-actions');
  const start = (mode: CampaignMode) => {
    shipAudio.unlock();
    const raw = seedInput.value.trim();
    const seed = raw === '' ? undefined : Number.isFinite(Number(raw))
      ? Number(raw)
      : hashSeed(raw);
    finish(newCampaign(seed, mode));
  };
  seedInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') start('deployment');
  });
  // The deployment is the way in: thirty days, clear orders, a grade.
  // The open career is there for players who want the sandbox.
  const newBtn = button('NEW DEPLOYMENT — 30 DAYS', 'primary', () => start('deployment'));
  const careerBtn = button('OPEN CAREER', '', () => start('career'));

  const continueBtn = button('CONTINUE', '', () => {
    shipAudio.unlock();
    const loaded = loadLatest();
    if (loaded) finish(loaded);
    else fail(() => t('No save found'));
  });
  // A campaign in progress is what a returning player came for.
  const saved = loadLatest();

  const importBtn = button('LOAD FROM FILE', '', () => {
    shipAudio.unlock();
    void pickSaveFile().then((loaded) => {
      if (loaded) finish(loaded);
      else if (loaded === null) {
        fail(() => t('That file is not a Deck Master save, or is from a version too old to load'));
      }
    });
  });

  if (saved) append(actions, continueBtn, newBtn, careerBtn, importBtn);
  else append(actions, newBtn, careerBtn, continueBtn, importBtn);
  continueBtn.classList.toggle('primary', saved !== null);
  newBtn.classList.toggle('primary', saved === null);
  append(screen, actions);
  append(screen, seedRow, hint, langRow);

  paintTitle();
  host.appendChild(screen);
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 1;
}
