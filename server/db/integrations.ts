/**
 * Parcours d'intégration : recrues du printemps terminées avec leur bilan, un chauffeur recruté
 * mi-août dont le bilan de la semaine 4 reste à arrêter.
 */
import type pg from 'pg';

const TOUT = { poste: true, budget: true, decision: true, pieces: true, contrat: true, fiche_poste: true, accueil: true, regles: true, dossier: true };
const plus = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const NOTES: Record<string, string> = {
  J1: 'Accueil par le responsable, visite des locaux, remise des consignes et de la fiche de poste.',
  S1: 'Outils et procédures présentés ; règles de sécurité expliquées.',
  S2: 'Point de compréhension : quelques questions sur les procédures, réponses apportées.',
  S3: 'Premières activités vérifiées, qualité correcte.',
  S4: "Bilan d'intégration réalisé avec la Direction RH.",
};
type I = { nom: string; fin: boolean; app?: string; forts?: string; comp?: string; diff?: string; actions?: string; obs?: string };
const LISTE: I[] = [
  { nom: 'OSSETE', fin: true, app: 'SATISFAISANT', forts: 'Rigueur dans le respect des consignes de sécurité.', comp: 'Tenue des bons de livraison.', actions: 'Recyclage sécurité matières dangereuses au plan de formation.' },
  { nom: 'ITOUA', fin: true, app: 'SATISFAISANT', forts: 'Bon contact avec les clients lors des visites.', diff: 'Planification des visites.', actions: 'Accompagnement du responsable commercial sur deux semaines.' },
  { nom: 'MAVOUNGOU', fin: true, app: 'TRES_SATISFAISANT', forts: 'Prise en main rapide du logiciel de réservation.', actions: 'Aucune action particulière ; point de suivi à 3 mois.', obs: 'Très bon accueil de l’équipe.' },
  { nom: 'MAMPOUYA', fin: true, app: 'A_RENFORCER', forts: 'Ponctualité et sérieux.', comp: 'Organisation des tournées de nettoyage.', diff: 'Produits d’entretien mal identifiés.', actions: 'Formation aux produits d’entretien ; fiche de passage quotidienne.' },
  { nom: 'SAMBA', fin: false },
];

export async function seedIntegrations(pool: pg.Pool) {
  let n = 0;
  for (const x of LISTE) {
    const p = (await pool.query(`SELECT p.id, p.date_entree::text d, en.prenom || ' ' || en.nom AS resp FROM personnes p LEFT JOIN personnes en ON en.id = p.encadreur_id
                                 WHERE p.nom = $1 AND p.statut = 'Salarié' LIMIT 1`, [x.nom])).rows[0];
    if (!p) continue;
    const ks = x.fin ? ['J1', 'S1', 'S2', 'S3', 'S4'] : ['J1', 'S1', 'S2', 'S3'];
    const etapes = Object.fromEntries(ks.map((k, i) => [k, { le: plus(p.d, i * 7), par: i === 0 || k === 'S4' ? 'Direction RH' : 'Secrétariat', note: NOTES[k] }]));
    await pool.query(
      `INSERT INTO integrations (personne_id, date_prise_fonction, responsable_accueil, controle, etapes, points_forts, competences, difficultes, actions, appreciation, observations_personne, prochain_point, statut, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$2::date - 10) ON CONFLICT DO NOTHING`,
      [p.id, p.d, p.resp ?? 'Direction RH', JSON.stringify(TOUT), JSON.stringify(etapes), x.forts ?? null, x.comp ?? null, x.diff ?? null, x.actions ?? null,
        x.app ?? null, x.obs ?? null, x.fin ? plus(p.d, 90) : null, x.fin ? 'TERMINE' : 'EN_COURS']);
    n++;
  }
  return n;
}
