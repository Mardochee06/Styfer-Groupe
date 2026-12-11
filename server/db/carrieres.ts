/**
 * Propositions d'évolution de démonstration (guide 3.9 B) : une en attente d'avis Finances,
 * une prête pour la décision. Toutes s'appuient sur un entretien visé du 1er semestre 2027.
 */
import type pg from 'pg';

export async function seedCarrieres(pool: pg.Pool) {
  const L = [
    { nom: 'LOUBAKI', salaire: 310000, statut: 'AVIS_DAF', le: '2027-09-16', effet: '2027-10-01',
      motivation: 'Entretien du 21/06/2027 : 4 critères au-dessus des attentes ou remarquables. A mis en place le registre courrier et assure l’accueil des stagiaires, au-delà de la fiche de poste initiale. Revalorisation proposée pour tenir compte de ces responsabilités.' },
    { nom: 'MASSAMBA', salaire: 500000, statut: 'A_DECIDER', le: '2027-09-10', effet: '2027-10-01', daf: 'FAVORABLE', dafMotif: 'Compatible avec la masse salariale 2027 de la branche.', dafLe: '2027-09-14',
      motivation: 'Entretien du 24/06/2027 : maîtrise du poste remarquable, 14 ventes conclues et tutorat de 4 stagiaires. Objectif de 30 contrats au 2e semestre. Revalorisation alignée sur la grille des responsables de branche.' },
  ];
  let n = 0;
  for (const d of L) {
    const p = (await pool.query('SELECT id, fonction, branche, salaire FROM personnes WHERE nom = $1 LIMIT 1', [d.nom])).rows[0];
    const e = p && (await pool.query(`SELECT id FROM entretiens WHERE personne_id = $1 AND statut = 'VISE' ORDER BY date_entretien DESC LIMIT 1`, [p.id])).rows[0];
    if (!p || !e) continue;
    await pool.query(`INSERT INTO propositions_evolution (personne_id, type, entretien_id, fonction_actuelle, branche_actuelle, salaire_actuel, fonction_proposee, branche_proposee, salaire_propose,
        motivation, date_effet, statut, propose_par, propose_le, avis_daf, avis_daf_motif, avis_daf_le)
      VALUES ($1,'REVALORISATION',$2,$3,$4,$5,$3,$4,$6,$7,$8,$9,'Direction RH',$10,$11,$12,$13)`,
      [p.id, e.id, p.fonction, p.branche, p.salaire, d.salaire, d.motivation, d.effet, d.statut, d.le, d.daf ?? null, d.dafMotif ?? null, d.dafLe ?? null]);
    n++;
  }
  return n;
}
