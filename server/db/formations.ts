/**
 * Plan de formation fictif 2027 (guide missions RH 3.8) : formations du stage réalisées,
 * une formation réalisée en attente d'évaluation, une autre en attente d'avis budgétaire.
 */
import type pg from 'pg';

type F = { intitule: string; objectif: string; public: string; branche: string | null; priorite: string; formateur: string; lieu: string; date: string; duree: string; cout: number; avis: string; statut: string; bilan?: string; participants: string; evaluee: boolean };
const FORMATIONS: F[] = [
  { intitule: "Formation générale : culture d'entreprise et procédures internes", objectif: "Connaître l'organisation du groupe, les règles internes, la confidentialité et le circuit des demandes", public: 'Stagiaires 2027', branche: null, priorite: 'HAUTE', formateur: 'Direction RH', lieu: 'Siège, salle de réunion', date: '2027-07-05', duree: '2 semaines', cout: 150000, avis: 'FAVORABLE', statut: 'REALISEE', bilan: 'Objectifs atteints pour la quasi-totalité du groupe ; mises en situation appréciées.', participants: 'stagiaires', evaluee: true },
  { intitule: 'Sécurité et manipulation des carburants', objectif: 'Appliquer les consignes de sécurité du dépôt et réagir à un incident', public: 'Équipe et stagiaires Énergie', branche: 'ENERGIE', priorite: 'SECURITE', formateur: 'Cabinet SÉCURIS Congo', lieu: 'Dépôt STYFER Énergie', date: '2027-07-21', duree: '1 jour', cout: 250000, avis: 'FAVORABLE', statut: 'REALISEE', bilan: 'Exercice d’évacuation réalisé ; deux points de consigne à rappeler au poste.', participants: 'ENERGIE', evaluee: true },
  { intitule: 'Relation client : accueil, écoute et traitement des demandes', objectif: 'Accueillir, orienter et traiter une demande client de bout en bout', public: 'Stagiaires 2027', branche: null, priorite: 'NORMALE', formateur: 'Direction RH', lieu: 'Siège, salle de réunion', date: '2027-09-16', duree: '1 jour', cout: 0, avis: 'FAVORABLE', statut: 'REALISEE', participants: 'stagiaires', evaluee: false },
  { intitule: 'Conduite préventive et entretien de la flotte', objectif: 'Réduire les incidents et l’usure des véhicules de location', public: 'Équipe STYFER Auto', branche: 'AUTO', priorite: 'HAUTE', formateur: 'Auto-école partenaire', lieu: 'Parc STYFER Auto', date: '2027-10-12', duree: '2 jours', cout: 400000, avis: 'EN_ATTENTE', statut: 'PLANIFIEE', participants: 'AUTO', evaluee: false },
  { intitule: 'Outils bureautiques : tableur et classement numérique', objectif: 'Tenir les registres et tableaux de suivi sur tableur', public: 'Direction et administration', branche: 'DIRECTION', priorite: 'NORMALE', formateur: 'Centre de formation partenaire', lieu: 'Siège', date: '2027-11-09', duree: '3 jours', cout: 180000, avis: 'FAVORABLE', statut: 'PLANIFIEE', participants: 'DIRECTION', evaluee: false },
];

export async function seedFormations(pool: pg.Pool) {
  let i = 0;
  for (const f of FORMATIONS) {
    const { rows: [{ id }] } = await pool.query(
      `INSERT INTO formations (intitule, objectif, public_cible, branche, priorite, formateur, lieu, date_debut, duree, cout, avis_budget, statut, bilan, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'2027-06-20T09:00:00Z') RETURNING id`,
      [f.intitule, f.objectif, f.public, f.branche, f.priorite, f.formateur, f.lieu, f.date, f.duree, f.cout, f.avis, f.statut, f.bilan ?? null]);
    const { rows: pers } = await pool.query(
      f.participants === 'stagiaires'
        ? `SELECT id FROM personnes WHERE statut = 'Stagiaire' ORDER BY id`
        : `SELECT id FROM personnes WHERE branche = $1 AND situation <> 'Sorti' AND (statut = 'Salarié' OR $1 = 'ENERGIE') ORDER BY id`,
      f.participants === 'stagiaires' ? [] : [f.participants]);
    for (const [k, p] of pers.entries()) {
      i++;
      const present = f.statut === 'REALISEE' ? (i * 7) % 13 !== 0 : null;
      const objectifs = f.evaluee && present ? ['OUI', 'OUI', 'PARTIEL', 'OUI', 'OUI', 'NON', 'OUI', 'PARTIEL'][(k + i) % 8] : null;
      await pool.query('INSERT INTO formation_participants (formation_id, personne_id, present, objectifs) VALUES ($1,$2,$3,$4)', [id, p.id, present, objectifs]);
    }
  }
  return FORMATIONS.length;
}
