/**
 * Règles des prêts STYFER Finance (paramètres indicatifs, à confirmer par la direction) :
 * montant, durées, taux mensuel, frais de dossier, mensualité constante et échéancier.
 */
export const PRET = { min: 500000, max: 10000000, durees: [3, 6, 9, 12, 18, 24], tauxMensuel: 0.02, fraisDossier: 0.02, tauxEndettement: 1 / 3 };
/** Pièces vérifiées en agence avant décision. */
export const PIECES_PRET = ['identite', 'domicile', 'revenus', 'projet'] as const;

export const mensualite = (montant: number, mois: number, r = PRET.tauxMensuel) => Math.round((montant * r) / (1 - (1 + r) ** -mois));
export const frais = (montant: number) => Math.round(montant * PRET.fraisDossier);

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
