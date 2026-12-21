/**
 * Données fictives réalistes pour la démo.
 * Scénario : nous sommes le 20 septembre 2027 (DEMO_TODAY), en pleine fin de stage vacances.
 * Usage : npm run db:seed            (ne fait rien si la base contient déjà des données)
 *         npm run db:seed -- --force (vide et recharge)
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { seedBilans } from './bilans.js';
import { seedFormations } from './formations.js';
import { seedMouvements } from './mouvements.js';
import { seedPresencesSuivi } from './presences.js';
import { seedEntretiens } from './entretiens.js';
import { seedDiscipline } from './discipline.js';
import { seedDemandes } from './demandes.js';
import { seedVitrine } from './vitrine.js';
import { seedLogistique } from './logistique.js';
import { seedEnergie } from './energie.js';
import { seedCarrieres } from './carrieres.js';
import { seedIntegrations } from './integrations.js';
import { seedPlan, seedRecrutement } from './recrutement.js';
import { seedSuivis } from './suivis.js';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_URL?.includes('sslmode=require') ? { rejectUnauthorized: false } : undefined });
const force = process.argv.includes('--force');

// ---------- Mode production (pas de DEMO_TODAY) : jamais de données fictives ----------
// On s'assure seulement qu'un compte Service informatique existe pour créer les autres comptes.
if (!process.env.DEMO_TODAY) {
  const { rows: [{ ninfo }] } = await pool.query("SELECT count(*)::int AS ninfo FROM utilisateurs WHERE role = 'INFORMATIQUE'");
  if (!ninfo) {
    const email = (process.env.ADMIN_EMAIL || 'informatique@styfer.cg').toLowerCase();
    const L = 'abcdefghjkmnpqrstuvwxyz23456789';
    const mdp = process.env.ADMIN_PASSWORD || Array.from({ length: 12 }, () => L[Math.floor(Math.random() * L.length)]).join('');
    await pool.query(`INSERT INTO utilisateurs (email, mot_de_passe, nom, role, titre, doit_changer) VALUES ($1,$2,'Service informatique','INFORMATIQUE','Chef du service informatique', true)
      ON CONFLICT (email) DO NOTHING`, [email, await bcrypt.hash(mdp, 10)]);
    console.log(`✔ Mode production : compte administrateur ${email} créé${process.env.ADMIN_PASSWORD ? '' : ` (mot de passe provisoire : ${mdp})`}, à changer à la première connexion.`);
  } else console.log('ℹ Mode production : aucune donnée de démonstration chargée.');
  await pool.end();
  process.exit(0);
}

const { rows: [{ n }] } = await pool.query('SELECT count(*)::int AS n FROM personnes');
if (n > 0 && !force) {
  console.log(`ℹ La base contient déjà ${n} personnes : seed ignoré (utilisez --force pour recharger).`);
  // Données ajoutées après la mise en ligne : chargées une seule fois si la table est vide
  const { rows: [{ k }] } = await pool.query('SELECT count(*)::int AS k FROM suivis_hebdo');
  if (!k) console.log(`✔ ${await seedSuivis(pool)} fiches de suivi hebdomadaire ajoutées.`);
  const { rows: [{ np }] } = await pool.query('SELECT count(*)::int AS np FROM postes');
  if (!np) console.log(`✔ ${await seedRecrutement(pool)} candidatures ajoutées.`);
  const { rows: [{ nb }] } = await pool.query('SELECT count(*)::int AS nb FROM bilans');
  if (!nb) console.log(`✔ ${await seedBilans(pool)} bilans mensuels ajoutés.`);
  const { rows: [{ nf }] } = await pool.query('SELECT count(*)::int AS nf FROM formations');
  if (!nf) console.log(`✔ ${await seedFormations(pool)} formations ajoutées.`);
  const { rows: [{ nm }] } = await pool.query('SELECT count(*)::int AS nm FROM mouvements');
  if (!nm) console.log(`✔ ${await seedMouvements(pool)} mouvements ajoutés.`);
  const { rows: [{ ns }] } = await pool.query('SELECT count(*)::int AS ns FROM feuilles_jour');
  if (!ns) console.log('✔ Suivi des présences :', await seedPresencesSuivi(pool, process.env.DEMO_TODAY || new Date().toISOString().slice(0, 10)));
  const { rows: [{ ne }] } = await pool.query('SELECT count(*)::int AS ne FROM entretiens');
  if (!ne) console.log(`✔ ${await seedEntretiens(pool)} entretiens d'évaluation ajoutés.`);
  const { rows: [{ ni }] } = await pool.query('SELECT count(*)::int AS ni FROM integrations');
  if (!ni) console.log(`✔ ${await seedIntegrations(pool)} parcours d'intégration ajoutés.`);
  const { rows: [{ nd }] } = await pool.query('SELECT count(*)::int AS nd FROM procedures_disciplinaires');
  if (!nd) console.log(`✔ ${await seedDiscipline(pool)} dossiers disciplinaires ajoutés.`);
  const { rows: [{ ndi }] } = await pool.query('SELECT count(*)::int AS ndi FROM demandes_internes');
  if (!ndi) console.log(`✔ ${await seedDemandes(pool)} demandes internes ajoutées.`);
  const { rows: [{ npe }] } = await pool.query('SELECT count(*)::int AS npe FROM propositions_evolution');
  if (!npe) console.log(`✔ ${await seedCarrieres(pool)} propositions d'évolution ajoutées.`);
  const { rows: [{ nv }] } = await pool.query('SELECT count(*)::int AS nv FROM vitrine_elements');
  if (!nv) console.log(`✔ Vitrine client : ${await seedVitrine(pool)} publications ajoutées.`);
  const { rows: [{ ni2 }] } = await pool.query("SELECT count(*)::int AS ni2 FROM utilisateurs WHERE role = 'INFORMATIQUE'");
  if (!ni2) {
    await pool.query(`INSERT INTO utilisateurs (email, mot_de_passe, nom, role, titre) VALUES ('informatique@styfer.cg', $1, 'Service informatique', 'INFORMATIQUE', 'Chef du service informatique') ON CONFLICT (email) DO NOTHING`, [await bcrypt.hash('styfer2027', 10)]);
    console.log('✔ Compte Service informatique ajouté (informatique@styfer.cg).');
  }
  const { rows: [{ ndep }] } = await pool.query('SELECT count(*)::int AS ndep FROM depenses');
  if (!ndep) console.log(`✔ Finances & Logistique : ${await seedLogistique(pool)} éléments ajoutés.`);
  const { rows: [{ nen }] } = await pool.query('SELECT count(*)::int AS nen FROM energie_mouvements');
  if (!nen) { await seedEnergie(pool); console.log('✔ STYFER Énergie : stocks et commandes de démonstration ajoutés.'); }
  const np28 = await seedPlan(pool);
  if (np28) console.log(`✔ Plan prévisionnel : ${np28} besoins exprimés pour 2028.`);
  await pool.end();
  process.exit(0);
}
await pool.query('TRUNCATE energie_mouvements, commandes_energie, parametres, depenses, budgets, flotte, materiels, notifications, echeances_pret, prets, vitrine_elements, vitrine_medias, demandes_clients, clients, propositions_evolution, demandes_internes, procedures_disciplinaires, pieces_fichiers, integrations, entretiens, feuilles_jour, signalements_retard, sorties, mouvements, formation_participants, formations, bilans, candidatures, postes, suivis_hebdo, journal, documents, decisions, evaluations, absences, presences, echeances, pieces, personnes, utilisateurs RESTART IDENTITY CASCADE');

// PRNG déterministe pour des données stables d'un chargement à l'autre
let s = 20270920;
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

const TODAY = new Date(process.env.DEMO_TODAY || new Date().toISOString().slice(0, 10));
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, k: number) => new Date(d.getTime() + k * 86400000);

// ---------- Utilisateurs (comptes de démo) ----------
const hash = await bcrypt.hash('styfer2027', 10);
await pool.query(
  `INSERT INTO utilisateurs (email, mot_de_passe, nom, role, titre) VALUES
   ('rh@styfer.cg', $1, 'Direction RH', 'DRH', 'Directeur général chargé des RH et de la communication'),
   ('finances@styfer.cg', $1, 'Direction Finances', 'DAF', 'Directeur général chargé des finances et de la logistique'),
   ('secretariat@styfer.cg', $1, 'Secrétariat', 'SECRETARIAT', 'Secrétaire de direction'),
   ('informatique@styfer.cg', $1, 'Service informatique', 'INFORMATIQUE', 'Chef du service informatique')`, [hash]);

// ---------- Personnel ----------
type P = { nom: string; prenom: string; sexe: 'F' | 'M'; branche: string; fonction: string; statut: string; contrat: string; entree: string; fin?: string; salaire: number; encadreur?: string; etab?: string; formation?: string; situation?: string };

const salaries: P[] = [
  { nom: 'MABIALA', prenom: 'Arsène', sexe: 'M', branche: 'DIRECTION', fonction: 'Directeur général RH & Communication', statut: 'Salarié', contrat: 'CDI', entree: '2026-10-01', salaire: 950000 },
  { nom: 'OKEMBA', prenom: 'Rodrigue', sexe: 'M', branche: 'DIRECTION', fonction: 'Directeur général Finances & Logistique', statut: 'Salarié', contrat: 'CDI', entree: '2026-10-01', salaire: 950000 },
  { nom: 'LOUBAKI', prenom: 'Nadège', sexe: 'F', branche: 'DIRECTION', fonction: 'Secrétaire de direction', statut: 'Salarié', contrat: 'CDI', entree: '2026-11-02', salaire: 280000, encadreur: 'MABIALA' },
  { nom: 'NKOUNKOU', prenom: 'Pascaline', sexe: 'F', branche: 'DIRECTION', fonction: 'Assistante comptable', statut: 'Salarié', contrat: 'CDD', entree: '2027-03-01', fin: '2028-02-29', salaire: 260000, encadreur: 'OKEMBA' },
  { nom: 'MASSAMBA', prenom: 'Herman', sexe: 'M', branche: 'IMMOBILIER', fonction: 'Responsable commercial immobilier', statut: 'Salarié', contrat: 'CDI', entree: '2027-02-01', salaire: 450000, encadreur: 'MABIALA' },
  { nom: 'BOUANGA', prenom: 'Grâce', sexe: 'F', branche: 'IMMOBILIER', fonction: 'Chargée de clientèle', statut: 'Salarié', contrat: 'CDD', entree: '2027-04-01', fin: '2027-10-15', salaire: 230000, encadreur: 'MASSAMBA' },
  { nom: 'ITOUA', prenom: 'Fortuné', sexe: 'M', branche: 'IMMOBILIER', fonction: 'Agent de visite', statut: 'Salarié', contrat: 'CDD', entree: '2027-05-02', fin: '2028-05-01', salaire: 180000, encadreur: 'MASSAMBA' },
  { nom: 'NGOMA', prenom: 'Patrick', sexe: 'M', branche: 'AUTO', fonction: 'Responsable de flotte', statut: 'Salarié', contrat: 'CDI', entree: '2027-02-15', salaire: 420000, encadreur: 'OKEMBA' },
  { nom: 'MAVOUNGOU', prenom: 'Exaucé', sexe: 'M', branche: 'AUTO', fonction: 'Agent de réservation', statut: 'Salarié', contrat: 'CDD', entree: '2027-06-01', fin: '2027-11-30', salaire: 190000, encadreur: 'NGOMA' },
  { nom: 'SAMBA', prenom: 'Jordy', sexe: 'M', branche: 'AUTO', fonction: 'Chauffeur – convoyeur', statut: 'Salarié', contrat: 'CDD', entree: '2027-08-16', fin: '2028-02-15', salaire: 170000, encadreur: 'NGOMA' },
  { nom: 'ELENGA', prenom: 'Chancel', sexe: 'M', branche: 'ENERGIE', fonction: 'Responsable approvisionnement', statut: 'Salarié', contrat: 'CDI', entree: '2027-03-01', salaire: 430000, encadreur: 'OKEMBA' },
  { nom: 'MALONGA', prenom: 'Divine', sexe: 'F', branche: 'ENERGIE', fonction: 'Gestionnaire des commandes', statut: 'Salarié', contrat: 'CDD', entree: '2027-04-15', fin: '2027-10-14', salaire: 220000, encadreur: 'ELENGA' },
  { nom: 'OSSETE', prenom: 'Prince', sexe: 'M', branche: 'ENERGIE', fonction: 'Livreur carburant (habilité)', statut: 'Salarié', contrat: 'CDD', entree: '2027-05-01', fin: '2028-04-30', salaire: 200000, encadreur: 'ELENGA', situation: 'Suspendu / absent' },
  { nom: 'KIMBEMBE', prenom: 'Ornella', sexe: 'F', branche: 'SERVICE', fonction: "Coordinatrice d'exploitation", statut: 'Salarié', contrat: 'CDI', entree: '2027-02-01', salaire: 400000, encadreur: 'MABIALA' },
  { nom: 'TCHICAYA', prenom: 'Dorcas', sexe: 'F', branche: 'SERVICE', fonction: 'Agent de ménage', statut: 'Salarié', contrat: 'CDD', entree: '2027-03-15', fin: '2027-09-30', salaire: 120000, encadreur: 'KIMBEMBE' },
  { nom: 'BIKINDOU', prenom: 'Junior', sexe: 'M', branche: 'SERVICE', fonction: 'Agent de sécurité', statut: 'Salarié', contrat: 'CDD', entree: '2027-04-01', fin: '2028-03-31', salaire: 140000, encadreur: 'KIMBEMBE' },
  { nom: 'MAMPOUYA', prenom: 'Bénie', sexe: 'F', branche: 'SERVICE', fonction: 'Agent de ménage', statut: 'Salarié', contrat: 'CDD', entree: '2027-06-01', fin: '2027-11-30', salaire: 120000, encadreur: 'KIMBEMBE' },
];

const etabs = ['Université Marien Ngouabi', 'ISG Brazzaville', 'ESGAE', 'IUT de Brazzaville', 'Université Denis Sassou Nguesso', 'Lycée technique 1er Mai'];
const formations: Record<string, string[]> = {
  IMMOBILIER: ['Licence 2 Gestion commerciale', 'BTS Action commerciale', 'Licence 3 Droit des affaires'],
  AUTO: ['BTS Logistique et transport', 'Licence 2 Gestion', 'DUT Maintenance'],
  ENERGIE: ['Licence 3 Logistique', 'BTS Commerce international', 'Master 1 QHSE'],
  SERVICE: ['BTS Assistant de gestion', 'Licence 2 Management', 'BTS Communication'],
};
const stagNoms: [string, string, 'F' | 'M', string][] = [
  ['NZABA', 'Merveille', 'F', 'IMMOBILIER'], ['ONDONGO', 'Christ', 'M', 'IMMOBILIER'], ['KOUKA', 'Glodie', 'F', 'IMMOBILIER'], ['MBEMBA', 'Destin', 'M', 'IMMOBILIER'],
  ['BAZEBI', 'Arnaud', 'M', 'AUTO'], ['NGOULOU', 'Sandrine', 'F', 'AUTO'], ['MOUKOKO', 'Fabrice', 'M', 'AUTO'], ['IBARA', 'Rebecca', 'F', 'AUTO'],
  ['OBAMBI', 'Darcy', 'M', 'ENERGIE'], ['MIAKALOUBANZA', 'Lyse', 'F', 'ENERGIE'], ['GOMA', 'Stany', 'M', 'ENERGIE'], ['YOKA', 'Prisca', 'F', 'ENERGIE'],
  ['NSONDE', 'Emmanuella', 'F', 'SERVICE'], ['BATANTOU', 'Gédéon', 'M', 'SERVICE'], ['OYO', 'Christelle', 'F', 'SERVICE'], ['MOUNGALA', 'Josué', 'M', 'SERVICE'],
];
const tuteurs: Record<string, string> = { IMMOBILIER: 'MASSAMBA', AUTO: 'NGOMA', ENERGIE: 'ELENGA', SERVICE: 'KIMBEMBE' };
const fonctionStage: Record<string, string> = { IMMOBILIER: 'Stagiaire – assistant commercial', AUTO: 'Stagiaire – suivi des réservations', ENERGIE: 'Stagiaire – assistant administratif', SERVICE: "Stagiaire – assistant d'exploitation" };
const stagiaires: P[] = stagNoms.map(([nom, prenom, sexe, b]) => ({
  nom, prenom, sexe, branche: b, fonction: fonctionStage[b], statut: 'Stagiaire', contrat: 'Convention de stage',
  entree: '2027-07-01', fin: '2027-09-30', salaire: 50000, encadreur: tuteurs[b], etab: pick(etabs), formation: pick(formations[b]),
}));

const all = [...salaries, ...stagiaires];
const idByNom: Record<string, number> = {};
let k = 0;
for (const p of all) {
  k++;
  const ref = `STYFER-RH-DIP-${String(k).padStart(4, '0')}`;
  const yob = p.statut === 'Stagiaire' ? 2002 + Math.floor(rnd() * 4) : 1978 + Math.floor(rnd() * 22);
  const tel = `+242 06 ${Math.floor(100 + rnd() * 899)} ${Math.floor(10 + rnd() * 89)} ${Math.floor(10 + rnd() * 89)}`;
  const mail = `${p.prenom.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')}.${p.nom.toLowerCase()}@${p.statut === 'Stagiaire' ? 'gmail.com' : 'styfer.cg'}`;
  const quartier = pick(['Bacongo', 'Poto-Poto', 'Moungali', 'Ouenzé', 'Talangaï', 'Makélékélé', 'Mfilou', 'Djiri', 'Plateau des 15 ans', 'Centre-ville']);
  const { rows } = await pool.query(
    `INSERT INTO personnes (ref, nom, prenom, sexe, date_naissance, telephone, email, adresse, branche, fonction, statut, type_contrat, date_entree, date_fin, encadreur_id, situation, salaire, etablissement, formation)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19) RETURNING id`,
    [ref, p.nom, p.prenom, p.sexe, `${yob}-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 27)).padStart(2, '0')}`,
      tel, mail, `${quartier}, Brazzaville`, p.branche, p.fonction, p.statut, p.contrat, p.entree, p.fin ?? null,
      p.encadreur ? idByNom[p.encadreur] : null, p.situation ?? 'En activité', p.salaire, p.etab ?? null, p.formation ?? null]);
  idByNom[p.nom] = rows[0].id;
}
const ids = Object.values(idByNom);
const stagIds = stagiaires.map((p) => idByNom[p.nom]);

// ---------- Pièces du dossier (check-list d'ouverture) ----------
const PIECES = [
  ['FICHE', 'Fiche individuelle renseignée'], ['IDENTITE', "Pièce d'identité"], ['CV', 'CV / parcours'], ['DIPLOME', 'Diplôme(s) / attestation(s)'],
  ['CONTRAT', 'Contrat ou convention signé(e)'], ['FICHE_POSTE', 'Fiche de poste remise'], ['REGLES', 'Règles internes présentées'], ['SECURITE', 'Consignes de sécurité présentées'],
];
for (const id of ids) {
  const incomplet = rnd() < 0.3;
  for (const [code, lib] of PIECES) {
    const recu = incomplet ? rnd() > 0.35 : true;
    await pool.query('INSERT INTO pieces (personne_id, code, libelle, recu, date_verif) VALUES ($1,$2,$3,$4,$5)', [id, code, lib, recu, recu ? '2027-07-05' : null]);
  }
}

// ---------- Présences : jours ouvrés du 1er juillet à aujourd'hui ----------
const personnesActives = await pool.query('SELECT id, date_entree, situation FROM personnes');
const values: string[] = [];
for (let d = new Date('2027-07-01'); d <= TODAY; d = addDays(d, 1)) {
  const wd = d.getUTCDay();
  if (wd === 0 || wd === 6) continue;
  const isToday = iso(d) === iso(TODAY);
  const ferie = ['2027-08-15'].includes(iso(d));
  if (ferie) continue;
  for (const p of personnesActives.rows) {
    if (new Date(p.date_entree) > d) continue;
    if (isToday && rnd() < 0.35) continue; // une partie du pointage du jour reste à faire pendant la démo
    let statut = 'PRESENT', arr = `07:${String(40 + Math.floor(rnd() * 20)).padStart(2, '0')}`, dep = `17:${String(Math.floor(rnd() * 30)).padStart(2, '0')}`, motif = '';
    const r = rnd();
    if (p.situation === 'Suspendu / absent' && d >= new Date('2027-09-13')) { statut = 'ABSENT'; arr = ''; dep = ''; motif = 'Arrêt maladie (justifié)'; }
    else if (r < 0.06) { statut = 'RETARD'; arr = `08:${String(10 + Math.floor(rnd() * 45)).padStart(2, '0')}`; motif = pick(['Embouteillage', 'Problème de transport', 'Pluie', '']); }
    else if (r < 0.085) { statut = 'ABSENT'; arr = ''; dep = ''; motif = pick(['Absence non signalée', 'Raison familiale', 'Malade']); }
    else if (r < 0.1) { statut = 'CONGE'; arr = ''; dep = ''; motif = 'Congé validé'; }
    if (isToday) dep = '';
    values.push(`(${p.id}, '${iso(d)}', '${statut}', ${arr ? `'${arr}'` : 'NULL'}, ${dep ? `'${dep}'` : 'NULL'}, ${motif ? `'${motif.replace(/'/g, "''")}'` : 'NULL'})`);
  }
}
for (let i = 0; i < values.length; i += 500) {
  await pool.query(`INSERT INTO presences (personne_id, jour, statut, heure_arrivee, heure_depart, motif) VALUES ${values.slice(i, i + 500).join(',')}`);
}

// ---------- Absences avec circuit de validation ----------
const h = (etape: string, par: string, date: string, note = '') => ({ etape, par, date, note });
const abs = [
  { nom: 'OSSETE', type: 'Maladie', d1: '2027-09-13', d2: '2027-09-24', motif: 'Arrêt de travail transmis', just: true, fin: false, statut: 'VALIDEE', hist: [h('SOUMISE', 'Prince OSSETE', '2027-09-13'), h('ANALYSE_RH', 'Direction RH', '2027-09-13', 'Justificatif reçu'), h('VALIDEE', 'Direction RH', '2027-09-14')] },
  { nom: 'BOUANGA', type: 'Congé', d1: '2027-09-27', d2: '2027-10-01', motif: 'Congé annuel', just: false, fin: false, statut: 'SOUMISE', hist: [h('SOUMISE', 'Grâce BOUANGA', '2027-09-17')] },
  { nom: 'NGOMA', type: 'Autorisation', d1: '2027-09-23', d2: '2027-09-23', motif: 'Rendez-vous administratif (assurance flotte)', just: true, fin: true, statut: 'AVIS_DAF', hist: [h('SOUMISE', 'Patrick NGOMA', '2027-09-15'), h('ANALYSE_RH', 'Direction RH', '2027-09-16', 'Impact sur la disponibilité de la flotte : avis Finances requis')] },
  { nom: 'KOUKA', type: 'Absence justifiée', d1: '2027-09-22', d2: '2027-09-22', motif: 'Examen de rattrapage à l\'université', just: true, fin: false, statut: 'ANALYSE_RH', hist: [h('SOUMISE', 'Glodie KOUKA', '2027-09-18')] },
  { nom: 'MAVOUNGOU', type: 'Congé', d1: '2027-08-09', d2: '2027-08-13', motif: 'Congé', just: false, fin: false, statut: 'VALIDEE', hist: [h('SOUMISE', 'Exaucé MAVOUNGOU', '2027-07-28'), h('ANALYSE_RH', 'Direction RH', '2027-07-29'), h('VALIDEE', 'Direction RH', '2027-07-30')] },
  { nom: 'ELENGA', type: 'Congé', d1: '2027-10-11', d2: '2027-10-22', motif: 'Congé annuel', just: false, fin: true, statut: 'SOUMISE', hist: [h('SOUMISE', 'Chancel ELENGA', '2027-09-19')] },
  { nom: 'BATANTOU', type: 'Absence justifiée', d1: '2027-08-23', d2: '2027-08-24', motif: 'Décès dans la famille', just: true, fin: false, statut: 'VALIDEE', hist: [h('SOUMISE', 'Gédéon BATANTOU', '2027-08-23'), h('VALIDEE', 'Direction RH', '2027-08-25')] },
  { nom: 'SAMBA', type: 'Autorisation', d1: '2027-09-03', d2: '2027-09-03', motif: 'Convenance personnelle (période critique de la flotte)', just: false, fin: true, statut: 'REFUSEE', hist: [h('SOUMISE', 'Jordy SAMBA', '2027-08-30'), h('ANALYSE_RH', 'Direction RH', '2027-08-31'), h('AVIS_DAF', 'Direction Finances', '2027-09-01', 'Défavorable : flotte réservée'), h('REFUSEE', 'Direction RH', '2027-09-01')] },
];
for (const a of abs) {
  await pool.query('INSERT INTO absences (personne_id, type, date_debut, date_fin, motif, justificatif, impact_finances, statut, historique, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [idByNom[a.nom], a.type, a.d1, a.d2, a.motif, a.just, a.fin, a.statut, JSON.stringify(a.hist), a.hist[0].date]);
}

// ---------- Évaluations de stage (grille 8.3) ----------
const note = (base: number) => Math.max(6, Math.min(19.5, Math.round((base + (rnd() - 0.5) * 5) * 2) / 2));
const finalesFaites = new Set(stagIds.slice(0, 16).filter((_, i) => i % 3 !== 2)); // ~2/3 ont déjà leur évaluation finale
const niveaux: Record<number, number> = {};
for (const id of stagIds) {
  const niv = 10 + rnd() * 7; // niveau propre au stagiaire
  niveaux[id] = niv;
  const mk = (type: string, date: string, b: number, com: string) => pool.query(
    `INSERT INTO evaluations (personne_id, type, date_eval, evaluateur, discipline, comportement, technique, apprentissage, equipe, initiative, qualite, commentaire)
     VALUES ($1,$2,$3,'Tuteur de branche',$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, type, date, note(b), note(b), note(b - 0.5), note(b + 0.5), note(b), note(b - 1), note(b), com]);
  await mk('INTERMEDIAIRE', '2027-08-' + String(16 + Math.floor(rnd() * 10)), niv - 1, pick(['Bonne intégration, doit gagner en autonomie.', 'Sérieux et ponctuel. Progression régulière.', 'Quelques retards à corriger, bonne attitude client.', 'Très bonne capacité d\'apprentissage.']));
  if (finalesFaites.has(id)) await mk('FINALE', '2027-09-' + String(13 + Math.floor(rnd() * 6)), niv + 0.8, pick(['Recommandé pour un poste dans la branche.', 'Progression nette depuis août, à confirmer.', 'Résultats corrects, profil à garder en vivier.', 'Excellent stagiaire, force de proposition.']));
}

// ---------- Propositions de recrutement (préparation d'octobre) ----------
for (const id of stagIds) {
  if (!finalesFaites.has(id)) continue;
  const niv = niveaux[id];
  if (niv > 14.5) await pool.query("INSERT INTO decisions (personne_id, proposition, poste_propose, avis_budget, statut) VALUES ($1,'Recruter',$2,$3,'PROPOSEE')", [id, 'Assistant(e) – CDD 6 mois', rnd() > 0.5 ? 'FAVORABLE' : 'EN_ATTENTE']);
  else if (niv > 12.5) await pool.query("INSERT INTO decisions (personne_id, proposition, poste_propose, statut) VALUES ($1,'Prolonger',NULL,'PROPOSEE')", [id]);
}

// ---------- Échéances ----------
for (const p of all) {
  const id = idByNom[p.nom];
  if (p.statut === 'Stagiaire') {
    await pool.query("INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable, fait) VALUES ($1,'Fin de stage',$2,'Remettre l''attestation de stage et clôturer le dossier','Direction RH',false)", [id, p.fin]);
    await pool.query("INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable, fait) VALUES ($1,'Évaluation finale','2027-09-24','Conduire l''entretien de bilan avec le tuteur','Tuteur',$2)", [id, finalesFaites.has(id)]);
  } else if (p.fin) {
    await pool.query("INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable, fait) VALUES ($1,'Fin de CDD',$2,'Décider : renouvellement, CDI ou fin de contrat','Direction RH',false)", [id, p.fin]);
  }
  if (p.contrat === 'CDD' && new Date(p.entree) > new Date('2027-07-01')) {
    await pool.query("INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable, fait) VALUES ($1,'Fin de période d''essai',$2,'Confirmer l''engagement par écrit','Direction RH',false)", [id, iso(addDays(new Date(p.entree), 45))]);
  }
}
await pool.query("INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable, fait) VALUES ($1,'Évaluation annuelle','2027-10-05','Préparer la grille d''évaluation','Direction RH',false)", [idByNom['LOUBAKI']]);

// ---------- Documents déjà émis ----------
const docs = [['CT', 'Contrat de travail', 'SAMBA'], ['CS', 'Convention de stage', 'NZABA'], ['CS', 'Convention de stage', 'BAZEBI'], ['DA', "Décision d'affectation", 'OBAMBI'], ['AT', 'Attestation de travail', 'MASSAMBA']];
let dn = 0;
for (const [code, modele, nom] of docs) {
  dn++;
  await pool.query('INSERT INTO documents (ref, modele, personne_id, cree_par, created_at) VALUES ($1,$2,$3,$4,$5)', [`STYFER-RH-${code}-${String(dn).padStart(4, '0')}`, modele, idByNom[nom], 'Direction RH', `2027-0${6 + (dn % 3)}-1${dn}`]);
}

// ---------- Journal des activités RH ----------
const journal = [
  ['Stage', 'Évaluations finales lancées dans les 4 branches', '2027-09-13'],
  ['Absences', 'Arrêt maladie de P. OSSETE enregistré et validé', '2027-09-14'],
  ['Recrutement', 'Expression des besoins reçue de STYFER AUTO (2 postes)', '2027-09-15'],
  ['Formation', 'Module « Relation client » animé pour 16 stagiaires', '2027-09-16'],
  ['Communication', 'Note de service sur les horaires de fin de stage diffusée', '2027-09-17'],
  ['Dossiers', '3 dossiers individuels complétés (pièces reçues)', '2027-09-17'],
];
for (const [d, m, t] of journal) await pool.query('INSERT INTO journal (domaine, message, auteur, created_at) VALUES ($1,$2,$3,$4)', [d, m, 'Direction RH', t + 'T09:00:00Z']);

await seedSuivis(pool);
await seedRecrutement(pool);
await seedPlan(pool);
await seedBilans(pool);
await seedFormations(pool);
await seedMouvements(pool);
await seedPresencesSuivi(pool, iso(TODAY));
await seedEntretiens(pool);
await seedIntegrations(pool);
await seedDiscipline(pool);
await seedDemandes(pool);
await seedCarrieres(pool);
await seedVitrine(pool);
await seedLogistique(pool);
await seedEnergie(pool);
console.log(`✔ Seed terminé : ${all.length} personnes, ${values.length} pointages, ${abs.length} absences.`);
await pool.end();
