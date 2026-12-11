/**
 * Demandes internes de démonstration (guide 3.7) : une à chaque étape du circuit.
 */
import type pg from 'pg';

export async function seedDemandes(pool: pg.Pool) {
  const id = async (nom: string) => (await pool.query('SELECT id FROM personnes WHERE nom = $1 LIMIT 1', [nom])).rows[0]?.id ?? null;
  const DG = 'Direction générale de STYFER GROUPE';
  const L = [
    { date: '2027-09-17', service: 'AUTO', demandeur: 'Patrick NGOMA, responsable de flotte', p: 'MAVOUNGOU', cat: 'ATTESTATION', objet: 'Attestation de travail pour un dossier bancaire', motif: 'Ouverture d’un compte épargne logement : la banque demande une attestation datée de moins d’un mois.', statut: 'SOUMISE' },
    { date: '2027-09-15', service: 'SERVICE', demandeur: "Ornella KIMBEMBE, coordinatrice d'exploitation", p: null, cat: 'MATERIEL', objet: 'Deux torches et deux gilets réfléchissants pour les agents de nuit', motif: 'Rondes de nuit sur le site client de Mpila : l’éclairage est insuffisant côté parking.', pieces: 'Devis Quincaillerie du Centre', cout: 85000, statut: 'AVIS_DAF',
      avis: 'Besoin justifié par la sécurité des agents ; conforme aux consignes de sécurité. Coût modéré.', analyse: '2027-09-16' },
    { date: '2027-09-13', service: 'IMMOBILIER', demandeur: 'Herman MASSAMBA, responsable commercial', p: 'BOUANGA', cat: 'AVANCE', objet: 'Avance sur salaire de septembre', motif: 'Frais médicaux imprévus pour un parent ; remboursement proposé en deux retenues.', pieces: 'Demande manuscrite', cout: 100000, statut: 'A_DECIDER',
      avis: 'Première demande d’avance, ancienneté suffisante. Montant inférieur à la moitié du salaire.', analyse: '2027-09-14', daf: 'FAVORABLE', dafMotif: 'Retenue en deux fois sur octobre et novembre.', dafLe: '2027-09-15' },
    { date: '2027-09-08', service: 'ENERGIE', demandeur: 'Chancel ELENGA, responsable approvisionnement', p: 'MALONGA', cat: 'HORAIRES', objet: 'Horaires décalés le samedi (7 h – 12 h)', motif: 'Les livraisons du samedi arrivent dès 7 h ; la gestionnaire des commandes doit être présente à la réception.', statut: 'ACCORDEE',
      avis: 'Pas d’impact sur la durée hebdomadaire ; accord de la salariée recueilli.', analyse: '2027-09-09', decision: 'ACCORDEE', decide: '2027-09-10', motifD: 'À compter du samedi 18/09/2027, pour trois mois.' },
    { date: '2027-08-23', service: 'DIRECTION', demandeur: 'Nadège LOUBAKI, secrétaire de direction', p: 'LOUBAKI', cat: 'FORMATION', objet: 'Formation bureautique avancée (tableur)', motif: 'Besoin identifié en entretien d’évaluation : tenue des tableaux de bord RH.', pieces: 'Programme du centre de formation', cout: 150000, statut: 'CLOSE',
      avis: 'Besoin inscrit au compte rendu d’entretien du 21/06/2027.', analyse: '2027-08-24', daf: 'FAVORABLE', dafLe: '2027-08-25', decision: 'ACCORDEE', decide: '2027-08-26', exec: 'Inscription à la session d’octobre ; ajoutée au plan de formation.', notifie: '2027-08-27' },
    { date: '2027-08-16', service: 'AUTO', demandeur: 'Patrick NGOMA, responsable de flotte', p: null, cat: 'MATERIEL', objet: 'Tablette pour l’état des lieux des véhicules', motif: 'Photos des états des lieux de location à centraliser.', cout: 220000, statut: 'CLOSE',
      avis: 'Utile mais non prioritaire : les téléphones de service suffisent pour l’instant.', analyse: '2027-08-17', daf: 'DEFAVORABLE', dafMotif: 'Budget équipement du trimestre épuisé ; à revoir au budget 2028.', dafLe: '2027-08-18', decision: 'REFUSEE', decide: '2027-08-19', motifD: 'Reportée au budget 2028.', notifie: '2027-08-20' },
  ];
  let n = 0;
  for (const d of L) {
    await pool.query(`INSERT INTO demandes_internes (date_demande, service, demandeur, personne_id, categorie, objet, motif, pieces, cout, statut, saisi_par,
        avis_rh, analyse_par, analyse_le, avis_daf, avis_daf_motif, avis_daf_le, decision, autorite, decision_motif, decide_le, execution, notifie_le, archive_par)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'Secrétariat',$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`,
      [d.date, d.service, d.demandeur, d.p ? await id(d.p) : null, d.cat, d.objet, d.motif, d.pieces ?? null, d.cout ?? null, d.statut,
        d.avis ?? null, d.avis ? 'Direction RH' : null, d.analyse ?? null, d.daf ?? null, d.dafMotif ?? null, d.dafLe ?? null,
        d.decision ?? null, d.decision ? DG : null, d.motifD ?? null, d.decide ?? null, d.exec ?? null, d.notifie ?? null, d.notifie ? 'Secrétariat' : null]);
    n++;
  }
  return n;
}
