import { C } from './theme';

export const BRANCHES = {
  DIRECTION: { label: 'Direction / Admin', short: 'Direction', get color() { return C.branche('DIRECTION'); } },
  IMMOBILIER: { label: 'STYFER Immobilier', short: 'Immobilier', get color() { return C.branche('IMMOBILIER'); } },
  AUTO: { label: 'STYFER Auto', short: 'Auto', get color() { return C.branche('AUTO'); } },
  ENERGIE: { label: 'STYFER Énergie', short: 'Énergie', get color() { return C.branche('ENERGIE'); } },
  SERVICE: { label: 'STYFER Service', short: 'Service', get color() { return C.branche('SERVICE'); } },
};
export type BrancheKey = keyof typeof BRANCHES;
export const BRANCH_KEYS = Object.keys(BRANCHES) as BrancheKey[];
export const branche = (k: string) => BRANCHES[k as BrancheKey] ?? BRANCHES.DIRECTION;

export const PRESENCE = {
  PRESENT: { label: 'Présent', get color() { return C.green; } },
  RETARD: { label: 'Retard', get color() { return C.amber; } },
  ABSENT: { label: 'Absent', get color() { return C.red; } },
  CONGE: { label: 'Congé', get color() { return C.blue; } },
};

export const ROLES = {
  DRH: 'DG RH & Communication',
  DAF: 'DG Finances & Logistique',
  SECRETARIAT: 'Secrétariat',
  INFORMATIQUE: 'Service informatique',
  EMPLOYE: 'Personnel STYFER',
} as const;

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MOIS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const fmtDate = (s?: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—');
export const fmtShort = (s: string) => `${Number(s.slice(8, 10))} ${MOIS[Number(s.slice(5, 7)) - 1]}`;
export const fmtLong = (s: string) => {
  const d = new Date(s + 'T12:00:00');
  const jour = d.toLocaleDateString('fr-FR', { weekday: 'long' });
  return `${jour} ${Number(s.slice(8, 10))} ${MOIS_LONG[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;
};
export const fmtFCFA = (n?: number | null) => (n == null ? '—' : `${n.toLocaleString('fr-FR')} FCFA`);
export const initials = (prenom: string, nom: string) => `${prenom[0] ?? ''}${nom[0] ?? ''}`.toUpperCase();
export const addDays = (s: string, n: number) => new Date(new Date(s + 'T12:00:00').getTime() + n * 86400000).toISOString().slice(0, 10);
