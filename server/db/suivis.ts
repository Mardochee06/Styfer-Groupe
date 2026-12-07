/**
 * Fiches de suivi hebdomadaire fictives (guide missions RH 3.11 C), du 5 juillet au 13 septembre 2027.
 * Le niveau de chaque stagiaire suit sa note intermédiaire ; quelques fiches récentes manquent
 * volontairement pour montrer les relances.
 */
import type pg from 'pg';

const PHASES: { jusqua: string; activites: string[]; competences: string[]; objectifs: string[] }[] = [
  {
    jusqua: '2027-07-16',
    activites: ['Accueil, présentation du groupe et des quatre branches', 'Formation générale : règles internes, sécurité et confidentialité', 'Module communication professionnelle et relation client'],
    competences: ['Connaissance de l’organisation', 'Communication professionnelle', 'Ponctualité et tenue'],
    objectifs: ['Présenter l’organisation du groupe sans support', 'Réussir la mise en situation relation client'],
  },
  {
    jusqua: '2027-07-31',
    activites: ['Affectation dans la branche, présentation de l’équipe et du poste', 'Découverte des outils et procédures de la branche', 'Observation des opérations quotidiennes aux côtés du tuteur'],
    competences: ['Procédures internes', 'Outils de travail', 'Écoute et prise de notes'],
    objectifs: ['Maîtriser le circuit de traitement d’une demande', 'Tenir seul le classement des fiches du jour'],
  },
  {
    jusqua: '2027-08-31',
    activites: ['Accueil des clients et enregistrement des demandes', 'Mise à jour des tableaux de suivi de la branche', 'Préparation des dossiers clients sous contrôle du tuteur'],
    competences: ['Relation client', 'Rigueur administrative', 'Travail en équipe'],
    objectifs: ['Traiter une demande client de bout en bout', 'Réduire les erreurs de saisie', 'Préparer l’évaluation intermédiaire'],
  },
  {
    jusqua: '2027-09-30',
    activites: ['Mission finale encadrée dans la branche', 'Rédaction du rapport de stage', 'Présentation des résultats au tuteur'],
    competences: ['Autonomie', 'Synthèse écrite', 'Prise d’initiative'],
    objectifs: ['Finaliser le rapport de stage', 'Préparer l’entretien d’évaluation finale'],
  },
];
const POSITIFS = {
  BONNE: ['Très bonne implication, prend des initiatives pertinentes.', 'Travail soigné et rendu dans les délais.', 'Excellent contact avec les clients.'],
  CORRECTE: ['Sérieux et ponctuel.', 'Progresse régulièrement sur les procédures.', 'Bonne attitude avec l’équipe.'],
  DIFFICILE: ['Volonté de bien faire.', 'Accepte les remarques.', 'Présent à toutes les séances.'],
};
const DIFFICULTES = {
  BONNE: ['Aucune difficulté notable.', 'Doit encore gagner en assurance à l’oral.'],
  CORRECTE: ['Manque encore d’autonomie sur les dossiers complexes.', 'Quelques oublis dans le classement.'],
  DIFFICILE: ['Retards répétés en début de semaine ; entretien fait avec le tuteur.', 'Difficultés à suivre les procédures : accompagnement renforcé.'],
};

export async function seedSuivis(pool: pg.Pool) {
  const { rows: stag } = await pool.query(
    `SELECT p.id, date_trunc('week', p.date_entree)::date::text AS debut, e.prenom || ' ' || e.nom AS tuteur,
            (SELECT (discipline + comportement + technique + apprentissage + equipe + initiative + qualite) / 7
               FROM evaluations WHERE personne_id = p.id AND type = 'INTERMEDIAIRE')::float AS niv
     FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id WHERE p.statut = 'Stagiaire' ORDER BY p.id`);
  const semaines: string[] = [];
  for (let d = new Date('2027-07-05T00:00:00Z'); d <= new Date('2027-09-13T00:00:00Z'); d = new Date(d.getTime() + 7 * 86400000)) semaines.push(d.toISOString().slice(0, 10));
  let n = 0;
  for (const [i, s] of stag.entries()) {
    // Fiches non encore remontées : la dernière semaine pour trois stagiaires, les deux dernières pour un
    const manque = i % 7 === 3 ? 2 : i % 7 === 5 || i % 9 === 1 ? 1 : 0;
    const dues = semaines.filter((w) => w >= s.debut);
    const liste = dues.slice(0, dues.length - manque);
    for (const [k, w] of liste.entries()) {
      const niv = (s.niv ?? 12) - 0.3 + (k / semaines.length) * 2.5 + (((i * 7 + k * 3) % 5) - 2) * 0.6;
      const app = niv >= 14 ? 'BONNE' : niv >= 9.8 ? 'CORRECTE' : 'DIFFICILE';
      const ph = PHASES.find((p) => w <= p.jusqua) ?? PHASES[3];
      const pick = <T,>(a: T[], o = 0) => a[(i + k + o) % a.length];
      await pool.query(
        `INSERT INTO suivis_hebdo (personne_id, semaine, appreciation, activites, competences, points_positifs, difficultes, objectifs, tuteur, saisi_par, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Secrétariat',$2::date + 4 + time '16:00') ON CONFLICT DO NOTHING`,
        [s.id, w, app, pick(ph.activites), pick(ph.competences, 1), pick(POSITIFS[app]), pick(DIFFICULTES[app]), pick(ph.objectifs), s.tuteur]);
      n++;
    }
  }
  return n;
}
