/** Grille d'évaluation finale des stagiaires (dossier de gouvernance, section 8.3). Notes sur 20. */
export const CRITERES = [
  { key: 'discipline', label: 'Discipline et ponctualité', poids: 15 },
  { key: 'comportement', label: 'Comportement professionnel', poids: 15 },
  { key: 'technique', label: 'Compétences techniques', poids: 25 },
  { key: 'apprentissage', label: "Capacité d'apprentissage", poids: 15 },
  { key: 'equipe', label: "Esprit d'équipe", poids: 10 },
  { key: 'initiative', label: 'Initiative et autonomie', poids: 10 },
  { key: 'qualite', label: 'Qualité du travail', poids: 10 },
] as const;

export function scorePondere(e: Record<string, any> | undefined | null): number | null {
  if (!e) return null;
  let total = 0;
  for (const c of CRITERES) {
    if (e[c.key] == null) return null;
    total += Number(e[c.key]) * c.poids;
  }
  return Math.round((total / 100) * 10) / 10;
}
