/**
 * Entretiens d'évaluation (guide 3.9) : campagne du 1er semestre 2027 visée, entretiens avant
 * renouvellement des CDD qui arrivent à terme, quelques entretiens à venir ou à planifier.
 */
import type pg from 'pg';

type Niv = 'A_AMELIORER' | 'CONFORME' | 'AU_DESSUS' | 'REMARQUABLE';
const FAITS: Record<string, Record<Niv, string>> = {
  qualite: { A_AMELIORER: 'Plusieurs reprises nécessaires sur les dossiers traités.', CONFORME: 'Travail rendu propre, peu de corrections.', AU_DESSUS: 'Travail soigné, cité en exemple par le responsable.', REMARQUABLE: 'Aucune reprise sur la période ; méthode partagée à l’équipe.' },
  delais: { A_AMELIORER: 'Deux échéances dépassées sur le trimestre.', CONFORME: 'Délais tenus dans l’ensemble.', AU_DESSUS: 'Délais tenus, anticipation des pics d’activité.', REMARQUABLE: 'Toujours en avance, alerte tôt en cas de risque.' },
  assiduite: { A_AMELIORER: 'Retards répétés constatés ; échange organisé.', CONFORME: 'Assiduité régulière.', AU_DESSUS: 'Très bonne assiduité, aucune absence non signalée.', REMARQUABLE: 'Présence exemplaire, disponibilité lors des urgences.' },
  maitrise: { A_AMELIORER: 'Procédures du poste encore mal connues.', CONFORME: 'Maîtrise les tâches courantes du poste.', AU_DESSUS: 'Autonome sur l’ensemble du poste.', REMARQUABLE: 'Référent sur le poste, forme les nouveaux arrivants.' },
  equipe: { A_AMELIORER: 'Communication à améliorer avec les autres services.', CONFORME: 'Bonnes relations avec l’équipe.', AU_DESSUS: 'Facilite la coordination entre services.', REMARQUABLE: 'Moteur de l’équipe, très apprécié des clients.' },
  procedures: { A_AMELIORER: 'Consignes de sécurité à rappeler.', CONFORME: 'Respecte les procédures internes.', AU_DESSUS: 'Applique et fait appliquer les consignes.', REMARQUABLE: 'Propose des améliorations de procédures retenues.' },
  initiative: { A_AMELIORER: 'Attend les instructions pour agir.', CONFORME: 'Prend des initiatives sur son périmètre.', AU_DESSUS: 'Propose des solutions aux difficultés rencontrées.', REMARQUABLE: 'A porté une amélioration utile à la branche.' },
};
const crit = (niv: Niv[]) => Object.fromEntries(Object.keys(FAITS).map((k, i) => [k, { niveau: niv[i], faits: FAITS[k][niv[i]] }]));

const C: Niv = 'CONFORME', A: Niv = 'AU_DESSUS', R: Niv = 'REMARQUABLE', M: Niv = 'A_AMELIORER';
type E = { nom: string; type: string; periode: string; date: string; statut: string; niv?: Niv[]; connaissance?: string; commentaire?: string; vise?: string; pp?: string; formation?: string; objectifs?: string; reussites?: string; difficultes?: string };
const S1 = '1er semestre 2027';
const LISTE: E[] = [
  { nom: 'LOUBAKI', type: 'PERIODIQUE', periode: S1, date: '2027-06-21', statut: 'VISE', niv: [A, A, R, A, A, C, C], connaissance: '2027-06-23', vise: '2027-06-25', pp: '2027-12-15', reussites: 'Mise en place du registre courrier ; accueil des stagiaires.', formation: 'Bureautique avancée (tableur).', objectifs: 'Numériser le classement des dossiers RH ; tenir le planning des salles.' },
  { nom: 'MASSAMBA', type: 'PERIODIQUE', periode: S1, date: '2027-06-24', statut: 'VISE', niv: [A, C, A, R, A, C, A], connaissance: '2027-06-25', vise: '2027-06-28', pp: '2027-12-15', reussites: '14 ventes conclues ; tutorat de 4 stagiaires.', formation: 'Techniques de négociation.', objectifs: 'Atteindre 30 contrats signés au 2e semestre ; formaliser le suivi des prospects.' },
  { nom: 'NGOMA', type: 'PERIODIQUE', periode: S1, date: '2027-06-28', statut: 'VISE', niv: [C, A, A, A, C, R, C], connaissance: '2027-06-30', vise: '2027-07-02', pp: '2027-12-20', reussites: 'Plan d’entretien de la flotte respecté.', difficultes: 'Pièces détachées livrées en retard.', objectifs: 'Réduire de 20 % les immobilisations de véhicules.' },
  { nom: 'ELENGA', type: 'PERIODIQUE', periode: S1, date: '2027-06-30', statut: 'VISE', niv: [A, A, C, A, C, R, A], connaissance: '2027-07-01', vise: '2027-07-05', pp: '2027-12-20', reussites: 'Nouveau fournisseur référencé, coûts maîtrisés.', formation: 'Sécurité du transport de matières dangereuses (recyclage).', objectifs: 'Sécuriser deux sources d’approvisionnement ; tenir le stock tampon.' },
  { nom: 'KIMBEMBE', type: 'PERIODIQUE', periode: S1, date: '2027-07-02', statut: 'VISE', niv: [R, A, A, R, R, A, A], connaissance: '2027-07-05', commentaire: 'Je souhaite être associée au recrutement des agents de la branche.', vise: '2027-07-07', pp: '2028-01-10', reussites: 'Démarrage de trois nouveaux sites clients.', objectifs: 'Mettre en place un contrôle qualité mensuel sur chaque site.' },
  { nom: 'NKOUNKOU', type: 'FIN_ESSAI', periode: 'Période d’essai (mars – mai 2027)', date: '2027-05-26', statut: 'VISE', niv: [C, C, A, C, A, A, C], connaissance: '2027-05-27', vise: '2027-05-28', pp: '2027-11-30', formation: 'Logiciel de comptabilité.', objectifs: 'Tenir les rapprochements bancaires mensuels sans retard.' },
  { nom: 'ITOUA', type: 'PERIODIQUE', periode: S1, date: '2027-07-08', statut: 'VISE', niv: [C, C, C, A, A, C, C], connaissance: '2027-07-09', vise: '2027-07-12', pp: '2028-01-10', difficultes: 'Déplacements entre biens à mieux planifier.', objectifs: 'Organiser les visites par secteur ; renseigner chaque visite dans le registre.' },
  { nom: 'TCHICAYA', type: 'AVANT_RENOUVELLEMENT', periode: 'CDD du 15/03 au 30/09/2027', date: '2027-09-13', statut: 'SIGNE', niv: [C, C, A, C, A, C, C], connaissance: '2027-09-15', pp: '2028-03-15', reussites: 'Entretien des locaux du siège assuré sans interruption.', formation: 'Utilisation des produits d’entretien (sécurité).', objectifs: 'Tenir la fiche de passage quotidienne des sanitaires.' },
  { nom: 'BOUANGA', type: 'AVANT_RENOUVELLEMENT', periode: 'CDD du 01/04 au 15/10/2027', date: '2027-09-17', statut: 'REALISE', niv: [A, C, A, A, R, C, A], pp: '2028-03-31', reussites: 'Portefeuille de 40 clients suivi, très bons retours.', objectifs: 'Relancer systématiquement les clients sous 48 h ; suivre les impayés de loyers.' },
  { nom: 'OSSETE', type: 'PERIODIQUE', periode: 'Mai – septembre 2027', date: '2027-09-15', statut: 'PLANIFIE', niv: [C, A, C, C], objectifs: '' },
  { nom: 'MALONGA', type: 'AVANT_RENOUVELLEMENT', periode: 'CDD du 15/04 au 14/10/2027', date: '2027-09-22', statut: 'PLANIFIE' },
  { nom: 'BIKINDOU', type: 'PERIODIQUE', periode: 'Avril – septembre 2027', date: '2027-09-24', statut: 'PLANIFIE' },
];

export async function seedEntretiens(pool: pg.Pool) {
  let n = 0;
  for (const e of LISTE) {
    const p = (await pool.query(`SELECT p.id, en.prenom || ' ' || en.nom AS ev FROM personnes p LEFT JOIN personnes en ON en.id = p.encadreur_id
                                 WHERE p.nom = $1 AND p.statut = 'Salarié' LIMIT 1`, [e.nom])).rows[0];
    if (!p) continue;
    const ev = p.ev ?? 'Direction RH';
    const criteres = e.niv ? Object.fromEntries(Object.entries(crit([...e.niv, ...Array(7 - e.niv.length).fill(C)])).slice(0, e.niv.length)) : {};
    await pool.query(
      `INSERT INTO entretiens (personne_id, type, periode, date_entretien, evaluateur, criteres, reussites, difficultes, besoins_formation, objectifs, prochain_point, statut, connaissance_le, commentaire_collab, vise_par, vise_le, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$4::date - 14)`,
      [p.id, e.type, e.periode, e.date, ev, JSON.stringify(criteres), e.reussites ?? null, e.difficultes ?? null, e.formation ?? null, e.objectifs || null,
        e.pp ?? null, e.statut, e.connaissance ?? null, e.commentaire ?? null, e.vise ? 'Direction RH' : null, e.vise ?? null]);
    const fait = e.statut !== 'PLANIFIE';
    await pool.query(`INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable, fait) VALUES ($1,$2,$3,$4,'Direction RH',$5)`,
      [p.id, "Entretien d'évaluation", e.date, `Entretien avec ${ev}`, fait]);
    if (fait && e.pp) await pool.query(`INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable) VALUES ($1,'Point de suivi',$2,'Faire le point sur les objectifs fixés en entretien',$3)`, [p.id, e.pp, ev]);
    n++;
  }
  return n;
}
