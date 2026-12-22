import type { Aircraft, AircraftDuty, GameState } from '../core/types';
import { DUTIES, DUTIES_BY_ID, typeSuitability } from '../data/aircraft';
import { missionDef } from '../data/missions';
import { isMissionCapable } from '../core/aircraft';
import { setDuty } from '../core/tasking';
import { disableWith, div } from './dom';
import { t } from '../i18n';

/** Why this airframe cannot be given a duty, or null when it can. */
function dutyProblem(a: Aircraft, duty: AircraftDuty): string | null {
  if (!DUTIES_BY_ID[duty].flies) return null;
  if (typeSuitability(a.typeId, duty) <= 0) return t('This type cannot fly it');
  if (!isMissionCapable(a)) return t('Not mission capable today');
  return null;
}

/**
 * One small button per duty: lit for the current one, green where it helps
 * the operation in hand, greyed with the reason where it is impossible.
 * Used in the air tasking order and on the aircraft's own panel.
 */
export function dutyPicker(state: GameState, a: Aircraft, onChange: () => void): HTMLDivElement {
  const def = state.mission ? missionDef(state.mission.defId) : null;
  const group = div('duty-picker');
  for (const duty of DUTIES) {
    const b = document.createElement('button');
    b.className = 'duty-btn';
    b.textContent = t(duty.short, 'duty');
    b.title = `${t(duty.name)} — ${t(duty.description)}`;

    const problem = dutyProblem(a, duty.id);
    if (a.duty === duty.id) {
      b.classList.add('active');
      b.style.background = duty.color;
      b.setAttribute('aria-pressed', 'true');
    } else if (problem) {
      b.classList.add('unusable');
    } else if (
      duty.flies &&
      (def?.dutyWeights[duty.id] ?? 0) > 0 &&
      typeSuitability(a.typeId, duty.id) > 0
    ) {
      b.classList.add('useful');
    }
    if (problem) disableWith(b, `${t(duty.name)} — ${problem}`);
    b.addEventListener('click', () => {
      setDuty(state, a.id, duty.id);
      onChange();
    });
    group.appendChild(b);
  }
  return group;
}
