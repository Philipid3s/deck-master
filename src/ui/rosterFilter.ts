import type { CrewMember } from '../core/types';
import { SPECIALTIES } from '../data/specialties';
import { rank } from '../data/ranks';
import { t } from '../i18n';

/** Lower case, without accents, so "mecanique" finds "Mécanique". */
export function searchable(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Whether a person answers a roster search on name, rank or specialty.
 * Every word typed has to match, in any order. Both languages are searched,
 * so a French player can still type "avionics".
 */
export function matchesSearch(c: CrewMember, query: string): boolean {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const spec = SPECIALTIES[c.primary];
  const r = rank(c.rank);
  const hay = searchable(
    [c.name, spec.name, t(spec.name), spec.short, t(spec.short), r.code, r.name, t(r.name)].join(' '),
  );
  return words.every((w) => hay.includes(w));
}
