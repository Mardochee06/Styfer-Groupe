/**
 * Calculs des prêts STYFER Finance : mensualité constante, frais et échéancier.
 * Les conditions (taux, frais, montants, durées) sont réglées par le DG Finances : voir parametres.ts ('pret').
 */
/** Pièces vérifiées en agence avant décision. */
export const PIECES_PRET = ['identite', 'domicile', 'revenus', 'projet'] as const;

export const mensualite = (montant: number, mois: number, r: number) => r === 0 ? Math.round(montant / mois) : Math.round((montant * r) / (1 - (1 + r) ** -mois));
export const frais = (montant: number, taux: number) => Math.round(montant * taux);

/** Échéancier à mensualité constante ; la dernière échéance solde le capital restant (arrondis). */
export function echeancier(montant: number, mois: number, r: number, depart: string) {
  const m = mensualite(montant, mois, r);
  const [a, mo, j] = depart.split('-').map(Number);
  const jour = Math.min(j, 28);
  let reste = montant;
  return Array.from({ length: mois }, (_, i) => {
    const interets = Math.round(reste * r);
    const capital = i === mois - 1 ? reste : m - interets;
    reste -= capital;
    const d = new Date(Date.UTC(a, mo - 1 + i + 1, jour));
    return { numero: i + 1, date: d.toISOString().slice(0, 10), montant: capital + interets, capital, interets };
  });
}
