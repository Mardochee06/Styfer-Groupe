/**
 * Bilans mensuels fictifs : juin et juillet visés, août transmis au DG Finances (visa attendu),
 * septembre en cours de rédaction.
 */
import type pg from 'pg';

const BILANS = [
  {
    mois: '2027-06', statut: 'VISE', transmis: '2027-07-02', vise: '2027-07-05',
    actions: "Validation du programme du stage vacances 2027 et du budget associé.\nSélection de 16 stagiaires sur dossier et entretien.\nPréparation des conventions de stage et désignation de 4 tuteurs.",
    difficultes: 'Retard de réception de plusieurs pièces justificatives des stagiaires.',
    mesures: 'Relance individuelle par téléphone ; dossiers à compléter avant le 1er jour.',
    priorites: "Accueil des stagiaires le 1er juillet.\nFormation générale commune (2 semaines).\nOuverture des dossiers individuels.",
  },
  {
    mois: '2027-07', statut: 'VISE', transmis: '2027-08-02', vise: '2027-08-04',
    actions: "Accueil des 16 stagiaires et formation générale (culture d'entreprise, sécurité, relation client).\nAffectation dans les quatre branches le 19 juillet.\nMise en place des fiches de suivi hebdomadaire avec les tuteurs.",
    difficultes: 'Ponctualité irrégulière de trois stagiaires en début de stage.',
    mesures: 'Entretien de recadrage avec les tuteurs concernés ; suivi des retards au pointage quotidien.',
    commentaires: { stagesDebut: 'Promotion 2027 accueillie le 1er juillet.', retards: 'Surtout les deux premières semaines.' },
    priorites: "Évaluations intermédiaires mi-août.\nCompléter les dossiers individuels encore incomplets.",
  },
  {
    mois: '2027-08', statut: 'TRANSMIS', transmis: '2027-09-02', vise: null,
    actions: "Évaluations intermédiaires réalisées pour les 16 stagiaires (moyenne 12,5/20).\nPoint mensuel avec chaque responsable de branche.\nRenouvellement d'un CDD chez STYFER Auto.",
    difficultes: 'Deux fiches de suivi hebdomadaire remises en retard par les tuteurs.\nCharge de travail élevée à STYFER Auto (flotte).',
    mesures: 'Rappel aux tuteurs chaque vendredi ; expression de besoin de recrutement demandée à STYFER Auto.',
    commentaires: { retards: 'Hausse concentrée sur trois stagiaires ; entretiens faits avec les tuteurs.', evaluations: 'Toutes les évaluations intermédiaires réalisées.', effectif: 'Un CDD renouvelé chez STYFER Auto.' },
    priorites: "Évaluations finales du 13 au 24 septembre.\nPréparer les propositions de recrutement pour octobre.",
  },
  {
    mois: '2027-09', statut: 'BROUILLON', transmis: null, vise: null,
    actions: "Lancement des évaluations finales dans les quatre branches.\nOuverture de trois postes après avis budgétaire favorable.",
    difficultes: '', mesures: '', priorites: '',
  },
];

export async function seedBilans(pool: pg.Pool) {
  for (const b of BILANS) {
    await pool.query(
      `INSERT INTO bilans (mois, actions, difficultes, mesures, priorites, statut, prepare_par, transmis_le, vise_par, vise_le, commentaires, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,'Direction RH',$7,$8,$9,$10, coalesce($7::date, '2027-09-17')) ON CONFLICT DO NOTHING`,
      [b.mois, b.actions, b.difficultes, b.mesures, b.priorites, b.statut, b.transmis, b.vise ? 'Direction Finances' : null, b.vise, JSON.stringify((b as { commentaires?: object }).commentaires ?? {})]);
  }
  return BILANS.length;
}
