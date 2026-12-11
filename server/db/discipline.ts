/**
 * Dossiers disciplinaires de démonstration (guide 3.9 C) : un dossier en attente d'explications,
 * un dossier décidé à notifier, un dossier classé sans suite après explications.
 */
import type pg from 'pg';

export async function seedDiscipline(pool: pg.Pool) {
  const id = async (nom: string) => (await pool.query('SELECT id FROM personnes WHERE nom = $1 LIMIT 1', [nom])).rows[0]?.id;
  const L = [
    { nom: 'SAMBA', nature: 'SECURITE', faits: '2027-09-14', lieu: 'Parc Auto, Mpila', texte: 'Véhicule de convoyage stationné moteur tournant, clés sur le contact, sans surveillance pendant environ 20 minutes.', elements: 'Constat du responsable de flotte ; photo du véhicule.', statut: 'EXPLICATIONS', demande: '2027-09-16', limite: '2027-09-22' },
    { nom: 'MAMPOUYA', nature: 'ABSENCE', faits: '2027-09-06', lieu: 'Site client Plateau', texte: 'Absence sur le site client toute la journée du 06/09/2027, sans information préalable du coordinateur.', elements: 'Fiche de présence du 06/09 ; appel du client.', statut: 'DECIDEE', demande: '2027-09-07', limite: '2027-09-09',
      explications: 'Enfant malade ; téléphone déchargé, n’a pas pu prévenir. Reconnaît ne pas avoir informé le lendemain matin.', explLe: '2027-09-09',
      avis: 'Faits établis, première absence non signalée. Explications partiellement recevables. Rappel des règles d’information proposé.', transmis: '2027-09-10', decision: 'RAPPEL', motifs: 'Absence non signalée ; contexte familial pris en compte, premier manquement.', decide: '2027-09-15' },
    { nom: 'ITOUA', nature: 'COMPORTEMENT', faits: '2027-08-18', lieu: 'Agence Immobilier', texte: 'Échange verbal vif avec un client lors d’une visite, signalé par le client par téléphone.', elements: 'Appel du client ; témoignage de la chargée de clientèle.', statut: 'CLOSE', demande: '2027-08-19', limite: '2027-08-23',
      explications: 'Le client refusait de quitter le bien à l’heure prévue ; reconnaît avoir haussé le ton.', explLe: '2027-08-21',
      avis: 'Faits mineurs, contexte de tension avec le client. Pas de manquement caractérisé ; rappel des bonnes pratiques en entretien.', transmis: '2027-08-24', decision: 'SANS_SUITE', motifs: 'Contexte établi, pas de faute retenue ; point d’accompagnement réalisé.', decide: '2027-08-26', notifie: '2027-08-27' },
  ];
  const v = JSON.stringify({ reglement: true, contrat: true, procedures: true, antecedents: true, proportionnalite: true });
  let n = 0;
  for (const d of L) {
    const pid = await id(d.nom); if (!pid) continue;
    await pool.query(`INSERT INTO procedures_disciplinaires (personne_id, nature, date_faits, lieu, faits, elements, signale_par, statut, demande_le, date_limite,
        explications, explications_le, verifications, avis_rh, transmis_le, autorite, decision, motifs_decision, decide_le, notifie_le, mode_notification)
      VALUES ($1,$2,$3,$4,$5,$6,'Secrétariat',$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)`,
      [pid, d.nature, d.faits, d.lieu, d.texte, d.elements, d.statut, d.demande, d.limite, d.explications ?? null, d.explLe ?? null,
        d.avis ? v : '{}', d.avis ?? null, d.transmis ?? null, d.transmis ? 'Direction générale de STYFER GROUPE' : null, d.decision ?? null, d.motifs ?? null, d.decide ?? null, d.notifie ?? null, d.notifie ? 'MAIN_PROPRE' : null]);
    n++;
  }
  return n;
}
