/**
 * Fiche 9 du dossier individuel : affectation des stagiaires (19/07/2027), renouvellement d'un CDD
 * chez STYFER Auto, et un ancien salarié sorti fin août dont le dossier est clôturé (fiche 10).
 */
import type pg from 'pg';

const LABEL: Record<string, string> = { IMMOBILIER: 'STYFER Immobilier', AUTO: 'STYFER Auto', ENERGIE: 'STYFER Énergie', SERVICE: 'STYFER Service', DIRECTION: 'Direction / Admin' };
const PIECES: [string, string][] = [
  ['FICHE', 'Fiche individuelle renseignée'], ['IDENTITE', "Pièce d'identité"], ['CV', 'CV / parcours'], ['DIPLOME', 'Diplôme(s) / attestation(s)'],
  ['CONTRAT', 'Contrat ou convention signé(e)'], ['FICHE_POSTE', 'Fiche de poste remise'], ['REGLES', 'Règles internes présentées'], ['SECURITE', 'Consignes de sécurité présentées'],
];

export async function seedMouvements(pool: pg.Pool) {
  let n = 0;
  const { rows: stag } = await pool.query(
    `SELECT p.id, p.branche, e.prenom || ' ' || e.nom AS tuteur FROM personnes p LEFT JOIN personnes e ON e.id = p.encadreur_id WHERE p.statut = 'Stagiaire' ORDER BY p.id`);
  for (const s of stag) {
    await pool.query(`INSERT INTO mouvements (personne_id, date, type, ancienne, nouvelle, justificatif, auteur) VALUES ($1,'2027-07-19','AFFECTATION',$2,$3,$4,'Direction RH')`,
      [s.id, 'Formation générale commune (siège)', `${LABEL[s.branche]}${s.tuteur ? `, tuteur ${s.tuteur}` : ''}`, "Décision d'affectation"]);
    n++;
  }
  const cdd = (await pool.query(`SELECT id, date_fin FROM personnes WHERE branche = 'AUTO' AND type_contrat = 'CDD' AND statut = 'Salarié' ORDER BY id LIMIT 1`)).rows[0];
  if (cdd) {
    await pool.query(`INSERT INTO mouvements (personne_id, date, type, ancienne, nouvelle, justificatif, auteur) VALUES ($1,'2027-08-20','AUTRE',$2,$3,'Avenant de renouvellement signé','Direction RH')`,
      [cdd.id, 'CDD en cours', `CDD renouvelé jusqu'au ${String(cdd.date_fin ?? '').slice(0, 10).split('-').reverse().join('/') || '—'}`]);
    n++;
  }

  // Ancien salarié : CDD terminé le 31/08/2027, dossier clôturé
  const { rows: [{ k }] } = await pool.query("SELECT coalesce(max(substring(ref from '\\d+$')::int), 0) + 1 AS k FROM personnes");
  const encadreur = (await pool.query(`SELECT id FROM personnes WHERE branche = 'AUTO' AND statut = 'Salarié' ORDER BY id LIMIT 1`)).rows[0]?.id ?? null;
  const { rows: [p] } = await pool.query(
    `INSERT INTO personnes (ref, nom, prenom, sexe, date_naissance, telephone, email, adresse, branche, fonction, statut, type_contrat, date_entree, date_fin, encadreur_id, situation, salaire)
     VALUES ($1,'MPASSI','Ghislain','M','1994-03-12','+242 06 512 44 18','ghislain.mpassi@gmail.com','Moungali, Brazzaville','AUTO','Agent de comptoir location','Salarié','CDD','2027-03-01','2027-08-31',$2,'Sorti',180000) RETURNING id`,
    [`STYFER-RH-DIP-${String(k).padStart(4, '0')}`, encadreur]);
  for (const [code, lib] of PIECES) await pool.query("INSERT INTO pieces (personne_id, code, libelle, recu, date_verif) VALUES ($1,$2,$3,true,'2027-03-01')", [p.id, code, lib]);
  await pool.query(`INSERT INTO echeances (personne_id, nature, date_prevue, action, responsable, fait) VALUES ($1,'Fin de contrat','2027-08-31','Décider du renouvellement','Direction RH',true)`, [p.id]);
  const { rows: [{ d }] } = await pool.query('SELECT count(*)::int + 1 AS d FROM documents');
  const ref = `STYFER-RH-AT-${String(d).padStart(4, '0')}`;
  await pool.query(`INSERT INTO documents (ref, modele, personne_id, cree_par, created_at) VALUES ($1,'Attestation de travail',$2,'Direction RH','2027-08-31T10:00:00Z')`, [ref, p.id]);
  await pool.query(`INSERT INTO mouvements (personne_id, date, type, ancienne, nouvelle, justificatif, auteur) VALUES ($1,'2027-08-31','SORTIE','Agent de comptoir location (CDD)','Fin de contrat (CDD arrivé à terme)',$2,'Direction RH')`, [p.id, ref]);
  await pool.query(
    `INSERT INTO sorties (personne_id, date_sortie, motif, entretien_fin, documents_remis, materiel_restitue, archive, controle, observations, statut, prepare_par, cloture_par, cloture_le, created_at)
     VALUES ($1,'2027-08-31','Fin de contrat (CDD arrivé à terme)',true,$2,true,'Armoire RH n°2, classeur « Sorties 2027 »',$3,'Badge et clés du comptoir restitués le 31/08.','CLOTURE','Direction RH','Direction RH','2027-09-03','2027-08-25')`,
    [p.id, `Attestation de travail ${ref} ; dernier bulletin de paie`, JSON.stringify({ rubriques: true, pieces: true, concordance: true, echeances: true, registre: true, classe: true })]);
  n++;
  return n;
}
