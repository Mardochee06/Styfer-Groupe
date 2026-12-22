import { Router } from 'express';
import { q, today } from '../db.js';
import { scorePondere } from '../scoring.js';
import { prochaine } from './integrations.js';

const r = Router();

r.get('/', async (req, res) => {
  const t = today();
  const [effBranche, effStatut, pres30, presJour, echeances, absAttente, incomplets, evals, journal, stagiairesCount, docsMois, suivisManquants, recrut, bilans, form, sorties, presSuivi, entr, integ] = await Promise.all([
    q(`SELECT branche, statut, count(*)::int n FROM personnes WHERE situation <> 'Sorti' GROUP BY 1,2`),
    q(`SELECT statut, count(*)::int n FROM personnes WHERE situation <> 'Sorti' GROUP BY 1`),
    // taux de présence par jour sur les 30 derniers jours ouvrés
    q(`SELECT jour, count(*) FILTER (WHERE statut IN ('PRESENT','RETARD'))::int presents,
              count(*) FILTER (WHERE statut = 'RETARD')::int retards,
              count(*) FILTER (WHERE statut = 'ABSENT')::int absents,
              count(*)::int total
       FROM presences WHERE jour > $1::date - 45 AND jour <= $1::date GROUP BY jour ORDER BY jour`, [t]),
    q(`SELECT statut, count(*)::int n FROM presences WHERE jour = $1 GROUP BY 1`, [t]),
    q(`SELECT e.*, p.nom, p.prenom, p.branche, p.ref, (e.date_prevue - $1::date) AS jours
       FROM echeances e JOIN personnes p ON p.id = e.personne_id
       WHERE NOT e.fait AND e.date_prevue <= $1::date + 30 ORDER BY e.date_prevue LIMIT 12`, [t]),
    q(`SELECT count(*)::int n FROM absences WHERE statut IN ('SOUMISE','ANALYSE_RH','AVIS_DAF')`),
    q(`SELECT p.id, p.nom, p.prenom, p.branche, count(*) FILTER (WHERE NOT pi.recu)::int manquantes
       FROM personnes p JOIN pieces pi ON pi.personne_id = p.id GROUP BY p.id HAVING count(*) FILTER (WHERE NOT pi.recu) > 0 ORDER BY 5 DESC`),
    q(`SELECT e.*, p.branche FROM evaluations e JOIN personnes p ON p.id = e.personne_id WHERE e.type = 'FINALE'`),
    q(`SELECT * FROM journal ORDER BY created_at DESC LIMIT 6`),
    q(`SELECT count(*)::int n FROM personnes WHERE statut = 'Stagiaire'`),
    q(`SELECT count(*)::int n FROM documents`),
    // Fiches de suivi de la semaine écoulée non reçues (pendant le stage uniquement)
    q(`SELECT count(*)::int n FROM personnes p
       WHERE p.statut = 'Stagiaire' AND p.situation <> 'Sorti' AND $1::date BETWEEN '2027-07-12' AND '2027-10-03'
         AND NOT EXISTS (SELECT 1 FROM suivis_hebdo s WHERE s.personne_id = p.id AND s.semaine = date_trunc('week', $1::date)::date - 7)`, [t]),
    q(`SELECT (SELECT count(*) FROM postes WHERE avis_budget = 'EN_ATTENTE' AND NOT cloture)::int postes_budget,
              count(*) FILTER (WHERE c.etape = 'RECUE' AND NOT c.pieces_verifiees)::int pieces,
              count(*) FILTER (WHERE c.etape = 'RECUE' AND c.pieces_verifiees)::int a_examiner
       FROM candidatures c JOIN postes p ON p.id = c.poste_id WHERE NOT p.cloture`),
    q(`SELECT mois, statut FROM bilans WHERE mois < to_char($1::date, 'YYYY-MM') ORDER BY mois`, [t]),
    q(`SELECT count(*) FILTER (WHERE f.statut = 'PLANIFIEE' AND f.avis_budget = 'EN_ATTENTE')::int budget,
              count(*) FILTER (WHERE f.statut = 'REALISEE' AND EXISTS (SELECT 1 FROM formation_participants fp WHERE fp.formation_id = f.id AND fp.present AND fp.objectifs IS NULL))::int a_evaluer
       FROM formations f`),
    q(`SELECT (SELECT count(*) FROM sorties WHERE statut = 'EN_COURS' AND date_sortie <= $1)::int a_cloturer,
              (SELECT count(*) FROM personnes p WHERE p.situation <> 'Sorti' AND p.date_fin BETWEEN $1 AND $1::date + 10
                 AND NOT EXISTS (SELECT 1 FROM sorties s WHERE s.personne_id = p.id)
                 AND NOT EXISTS (SELECT 1 FROM decisions d WHERE d.personne_id = p.id AND d.statut = 'VALIDEE' AND d.proposition <> 'Ne pas retenir'))::int a_preparer`, [t]),
    // Fiches journalières : jours passés non transmis, transmis non visés ; retards répétés du mois sans fiche
    q(`SELECT (SELECT count(DISTINCT pr.jour) FROM presences pr WHERE pr.jour < $1 AND NOT EXISTS (SELECT 1 FROM feuilles_jour f WHERE f.jour = pr.jour AND f.transmis_par IS NOT NULL))::int a_transmettre,
              (SELECT min(pr.jour)::text FROM presences pr WHERE pr.jour < $1 AND NOT EXISTS (SELECT 1 FROM feuilles_jour f WHERE f.jour = pr.jour AND f.transmis_par IS NOT NULL)) premier_a_transmettre,
              (SELECT count(*) FROM feuilles_jour WHERE transmis_par IS NOT NULL AND vise_par IS NULL)::int a_viser,
              (SELECT min(jour)::text FROM feuilles_jour WHERE transmis_par IS NOT NULL AND vise_par IS NULL) premier_a_viser,
              (SELECT count(*) FROM (SELECT pr.personne_id FROM presences pr WHERE pr.statut = 'RETARD' AND to_char(pr.jour, 'YYYY-MM') = to_char($1::date, 'YYYY-MM')
                 AND NOT EXISTS (SELECT 1 FROM signalements_retard sr WHERE sr.personne_id = pr.personne_id AND to_char(sr.jour, 'YYYY-MM') = to_char($1::date, 'YYYY-MM'))
                 GROUP BY 1 HAVING count(*) >= 3) x)::int retards_repetes,
              (SELECT count(*) FROM signalements_retard WHERE statut = 'OUVERT')::int fiches_ouvertes`, [t]),
    // Entretiens d'évaluation : compte rendu à saisir (date passée), prise de connaissance, visa
    q(`SELECT count(*) FILTER (WHERE statut = 'PLANIFIE' AND date_entretien <= $1)::int a_saisir,
              count(*) FILTER (WHERE statut = 'REALISE')::int connaissance,
              count(*) FILTER (WHERE statut = 'SIGNE')::int a_viser
       FROM entretiens`, [t]),
    q(`SELECT i.personne_id, i.date_prise_fonction::text date_prise_fonction, i.etapes, i.statut FROM integrations i JOIN personnes p ON p.id = i.personne_id
       WHERE i.statut = 'EN_COURS' AND p.situation <> 'Sorti'`),
  ]);

  // Demandes internes : analyse et décision (DRH), avis (DAF), notification et archivage (DRH, Secrétariat)
  const dem = (await q(`SELECT count(*) FILTER (WHERE statut = 'SOUMISE')::int soumises, count(*) FILTER (WHERE statut = 'AVIS_DAF')::int avis,
       count(*) FILTER (WHERE statut = 'A_DECIDER')::int a_decider, count(*) FILTER (WHERE statut IN ('ACCORDEE','REFUSEE'))::int a_cloturer FROM demandes_internes`))[0];
  const evo = (await q(`SELECT count(*) FILTER (WHERE statut = 'AVIS_DAF')::int avis, count(*) FILTER (WHERE statut = 'A_DECIDER')::int a_decider FROM propositions_evolution`))[0];
  // Demandes des clients (espace client) : nouvelles à prendre en charge
  const cli = (await q(`SELECT count(*) FILTER (WHERE statut = 'NOUVELLE')::int nouvelles FROM demandes_clients`))[0];
  // STYFER Finance : nouvelles demandes de prêt, décisions (DG Finances), échéances en retard
  const fin = (await q(`SELECT count(*) FILTER (WHERE statut = 'DEMANDE')::int demandes, count(*) FILTER (WHERE statut = 'A_DECIDER')::int a_decider,
       (SELECT count(*)::int FROM echeances_pret e JOIN prets p ON p.id = e.pret_id WHERE p.statut = 'EN_COURS' AND e.paye_le IS NULL AND e.date_echeance < $1) retards FROM prets`, [t]))[0];
  const msgs = (await q(`SELECT count(*) FILTER (WHERE statut IN ('A_ENVOYER','ECHEC'))::int n FROM notifications`))[0];
  // Finances & Logistique : dépenses à décider (DAF) ou à payer, alertes de flotte (assurance, contrôle technique sous 30 jours)
  const lg = (await q(`SELECT (SELECT count(*) FROM depenses WHERE statut = 'DEMANDEE')::int a_decider, (SELECT count(*) FROM depenses WHERE statut = 'APPROUVEE')::int a_payer,
       (SELECT count(*) FROM flotte WHERE etat <> 'HORS_SERVICE' AND (assurance_fin <= $1::date + 30 OR controle_fin <= $1::date + 30))::int flotte`, [t]))[0];
  // STYFER Énergie : nouvelles commandes carburant et carburants en stock bas
  const nrj = (await q(`SELECT (SELECT count(*) FROM commandes_energie WHERE statut = 'NOUVELLE')::int nouvelles,
       (SELECT count(*) FROM commandes_energie WHERE statut IN ('CONFIRMEE','EN_LIVRAISON','PRETE'))::int en_cours,
       (SELECT count(*) FROM energie_carburants WHERE actif AND stock_litres <= seuil_alerte)::int stock_bas`))[0];
  // Rapports journaliers de fin de journée soumis et en attente de visa (DRH et Secrétariat)
  const rap = (await q(`SELECT count(*) FILTER (WHERE statut = 'SOUMIS')::int a_viser FROM rapports_journaliers`))[0];
  // Discipline (DRH seule) : délais de réponse échus, dossiers à instruire, décisions à notifier
  const disc = req.user.role === 'DRH' ? (await q(`SELECT count(*) FILTER (WHERE statut = 'OUVERTE')::int ouvertes,
       count(*) FILTER (WHERE statut = 'EXPLICATIONS' AND date_limite < $1)::int echues,
       count(*) FILTER (WHERE statut = 'EXAMEN')::int examen, count(*) FILTER (WHERE statut = 'DECIDEE')::int a_notifier
     FROM procedures_disciplinaires`, [t]))[0] : null;

  // « À traiter aujourd'hui » : actions concrètes selon le rôle connecté
  const role = req.user.role;
  const [absParStatut, decisions, ech7, ech30] = await Promise.all([
    q(`SELECT statut, count(*)::int n FROM absences GROUP BY 1`),
    q(`SELECT d.statut, d.avis_budget, d.proposition FROM decisions d`),
    q(`SELECT count(*)::int n FROM echeances WHERE NOT fait AND date_prevue <= $1::date + 7`, [t]),
    // Total réel (la liste `echeances` est limitée à 12 lignes pour l'affichage)
    q(`SELECT count(*)::int n FROM echeances WHERE NOT fait AND date_prevue <= $1::date + 30`, [t]),
  ]);
  const nAbs = (...st: string[]) => absParStatut.filter((x) => st.includes(x.statut)).reduce((s, x) => s + x.n, 0);
  const pointesJour = presJour.reduce((s, x) => s + x.n, 0);
  const aFaire: { cle: string; titre: string; detail: string; n: number; lien: string; urgent?: boolean }[] = [];
  if (role === 'DRH') {
    const absRH = nAbs('SOUMISE', 'ANALYSE_RH', 'AVIS_FAVORABLE', 'AVIS_DEFAVORABLE');
    if (absRH) aFaire.push({ cle: 'absences', titre: absRH > 1 ? 'Absences à traiter' : 'Absence à traiter', detail: 'Analyse RH ou décision finale', n: absRH, lien: '/absences', urgent: true });
    const aValider = decisions.filter((d) => d.statut === 'PROPOSEE' && d.avis_budget === 'FAVORABLE').length;
    if (aValider) aFaire.push({ cle: 'decisions', titre: 'Recrutements à valider', detail: 'Avis budgétaire favorable reçu', n: aValider, lien: '/stage', urgent: true });
  }
  if (role === 'DAF') {
    const absDaf = nAbs('AVIS_DAF');
    if (absDaf) aFaire.push({ cle: 'absences', titre: 'Avis financiers attendus', detail: 'Absences transmises par la RH', n: absDaf, lien: '/absences', urgent: true });
    const budget = decisions.filter((d) => d.statut === 'PROPOSEE' && d.proposition === 'Recruter' && d.avis_budget === 'EN_ATTENTE').length;
    if (budget) aFaire.push({ cle: 'decisions', titre: 'Avis budgétaires à rendre', detail: 'Propositions de recrutement', n: budget, lien: '/stage', urgent: true });
  }
  if (ech7[0].n) aFaire.push({ cle: 'echeances', titre: 'Échéances sous 7 jours', detail: 'Fins de stage, évaluations, essais', n: ech7[0].n, lien: '/echeances', urgent: role !== 'DAF' });
  if (role !== 'DAF' && actifsCount(effStatut) - pointesJour > 0)
    aFaire.push({ cle: 'pointage', titre: 'Personnes non pointées', detail: 'Fiche de présence du jour', n: actifsCount(effStatut) - pointesJour, lien: '/pointage' });
  const ps = presSuivi[0];
  if (role !== 'DAF' && ps.a_transmettre)
    aFaire.push({ cle: 'feuilles', titre: ps.a_transmettre > 1 ? 'Fiches journalières à transmettre' : 'Fiche journalière à transmettre', detail: 'Pointage des jours passés · à la Direction RH', n: ps.a_transmettre, lien: `/pointage?jour=${ps.premier_a_transmettre}`, urgent: role === 'SECRETARIAT' });
  if (role === 'DRH' && ps.a_viser)
    aFaire.push({ cle: 'feuilles', titre: ps.a_viser > 1 ? 'Fiches journalières à viser' : 'Fiche journalière à viser', detail: 'Transmises par le responsable du pointage', n: ps.a_viser, lien: `/pointage?jour=${ps.premier_a_viser}` });
  if (role !== 'DAF' && ps.retards_repetes)
    aFaire.push({ cle: 'retards', titre: 'Retards répétés', detail: '3 retards ou plus ce mois · fiche de signalement', n: ps.retards_repetes, lien: '/pointage?vue=retards' });
  if (role === 'DRH' && ps.fiches_ouvertes)
    aFaire.push({ cle: 'retards', titre: ps.fiches_ouvertes > 1 ? 'Fiches de retard à clore' : 'Fiche de retard à clore', detail: 'Explications et suite donnée', n: ps.fiches_ouvertes, lien: '/pointage?vue=retards' });
  if (role !== 'DAF' && cli.nouvelles) aFaire.push({ cle: 'clients', titre: cli.nouvelles > 1 ? 'Demandes clients à prendre en charge' : 'Demande client à prendre en charge', detail: 'Visites, réservations, devis, commandes', n: cli.nouvelles, lien: '/clients', urgent: true });
  if (nrj.nouvelles) aFaire.push({ cle: 'energie', titre: nrj.nouvelles > 1 ? 'Commandes carburant à confirmer' : 'Commande carburant à confirmer', detail: 'STYFER Énergie · livraison ou retrait', n: nrj.nouvelles, lien: '/energie', urgent: true });
  if (nrj.stock_bas) aFaire.push({ cle: 'energie-stock', titre: nrj.stock_bas > 1 ? 'Carburants en stock bas' : 'Carburant en stock bas', detail: 'STYFER Énergie · prévoir un approvisionnement', n: nrj.stock_bas, lien: '/energie?vue=stock', urgent: true });
  if (role !== 'DAF' && rap.a_viser) aFaire.push({ cle: 'rapports', titre: rap.a_viser > 1 ? 'Rapports journaliers à viser' : 'Rapport journalier à viser', detail: 'Comptes rendus de fin de journée du personnel', n: rap.a_viser, lien: '/rapports' });
  if (role !== 'DAF' && fin.demandes) aFaire.push({ cle: 'prets', titre: fin.demandes > 1 ? 'Demandes de prêt à étudier' : 'Demande de prêt à étudier', detail: 'STYFER Finance · rendez-vous d’étude', n: fin.demandes, lien: '/prets' });
  if (role === 'DAF' && fin.a_decider) aFaire.push({ cle: 'prets', titre: fin.a_decider > 1 ? 'Prêts à décider' : 'Prêt à décider', detail: 'STYFER Finance · dossiers étudiés', n: fin.a_decider, lien: '/prets', urgent: true });
  if (role !== 'DRH' && fin.retards) aFaire.push({ cle: 'prets', titre: fin.retards > 1 ? 'Échéances de prêt en retard' : 'Échéance de prêt en retard', detail: 'STYFER Finance · relancer le client', n: fin.retards, lien: '/prets', urgent: true });
  if (role !== 'DAF' && msgs.n) aFaire.push({ cle: 'messages', titre: msgs.n > 1 ? 'Messages WhatsApp à envoyer' : 'Message WhatsApp à envoyer', detail: 'Rappels de rendez-vous et d’échéances aux clients', n: msgs.n, lien: '/messages' });
  if (role === 'DAF' && lg.a_decider) aFaire.push({ cle: 'logistique', titre: lg.a_decider > 1 ? 'Dépenses à approuver' : 'Dépense à approuver', detail: 'Finances & Logistique', n: lg.a_decider, lien: '/logistique', urgent: true });
  if (role !== 'DRH' && lg.a_payer) aFaire.push({ cle: 'logistique', titre: lg.a_payer > 1 ? 'Dépenses approuvées à payer' : 'Dépense approuvée à payer', detail: 'Paiement et facture', n: lg.a_payer, lien: '/logistique' });
  if (role !== 'DRH' && lg.flotte) aFaire.push({ cle: 'logistique', titre: lg.flotte > 1 ? 'Véhicules : papiers à renouveler' : 'Véhicule : papiers à renouveler', detail: 'Assurance ou contrôle technique sous 30 jours', n: lg.flotte, lien: '/logistique?vue=flotte', urgent: true });
  if (req.user.role === 'DRH' && dem.soumises) aFaire.push({ cle: 'demandes', titre: dem.soumises > 1 ? 'Demandes internes à analyser' : 'Demande interne à analyser', detail: 'Circuit 3.7 · avis RH', n: dem.soumises, lien: '/demandes' });
  if (req.user.role === 'DRH' && dem.a_decider) aFaire.push({ cle: 'demandes', titre: dem.a_decider > 1 ? 'Demandes internes à décider' : 'Demande interne à décider', detail: "Décision de l'autorité habilitée", n: dem.a_decider, lien: '/demandes', urgent: true });
  if (req.user.role === 'DAF' && dem.avis) aFaire.push({ cle: 'demandes', titre: dem.avis > 1 ? 'Demandes internes : avis attendus' : 'Demande interne : avis attendu', detail: 'Demandes avec un coût', n: dem.avis, lien: '/demandes', urgent: true });
  if (req.user.role !== 'DAF' && dem.a_cloturer) aFaire.push({ cle: 'demandes', titre: dem.a_cloturer > 1 ? 'Décisions à notifier et archiver' : 'Décision à notifier et archiver', detail: 'Demandes internes', n: dem.a_cloturer, lien: '/demandes' });
  if (req.user.role === 'DAF' && evo.avis) aFaire.push({ cle: 'carrieres', titre: evo.avis > 1 ? 'Évolutions de carrière : avis attendus' : 'Évolution de carrière : avis attendu', detail: 'Incidence salariale', n: evo.avis, lien: '/carrieres', urgent: true });
  if (req.user.role === 'DRH' && evo.a_decider) aFaire.push({ cle: 'carrieres', titre: evo.a_decider > 1 ? 'Évolutions de carrière à décider' : 'Évolution de carrière à décider', detail: "Décision de l'autorité habilitée", n: evo.a_decider, lien: '/carrieres' });
  if (disc?.echues) aFaire.push({ cle: 'discipline', titre: disc.echues > 1 ? 'Délais de réponse échus' : 'Délai de réponse échu', detail: "Demandes d'explication · discipline", n: disc.echues, lien: '/discipline', urgent: true });
  if (disc && disc.ouvertes + disc.examen) aFaire.push({ cle: 'discipline', titre: 'Dossiers disciplinaires à instruire', detail: 'Faits signalés ou explications reçues', n: disc.ouvertes + disc.examen, lien: '/discipline' });
  if (disc?.a_notifier) aFaire.push({ cle: 'discipline', titre: disc.a_notifier > 1 ? 'Décisions à notifier' : 'Décision à notifier', detail: 'Discipline · notification par la voie appropriée', n: disc.a_notifier, lien: '/discipline', urgent: true });
  // Parcours d'intégration : étape du premier mois arrivée à échéance
  const etapesDues = integ.map((i) => ({ i, e: prochaine(i) })).filter((x) => x.e && x.e.date <= t);
  if (role !== 'DAF' && etapesDues.length)
    aFaire.push({ cle: 'integrations', titre: etapesDues.length > 1 ? "Étapes d'intégration à valider" : "Étape d'intégration à valider", detail: `${etapesDues[0].e!.label}${etapesDues[0].e!.k === 'S4' ? " · bilan d'intégration" : ''} · nouvelles recrues`, n: etapesDues.length, lien: `/personnel/${etapesDues[0].i.personne_id}`, urgent: etapesDues.some((x) => x.e!.k === 'S4') && role === 'DRH' });
  const en = entr[0];
  if (role !== 'DAF' && en.a_saisir)
    aFaire.push({ cle: 'entretiens', titre: en.a_saisir > 1 ? "Comptes rendus d'entretien à saisir" : "Compte rendu d'entretien à saisir", detail: 'Entretiens passés · grille 3.9', n: en.a_saisir, lien: '/entretiens', urgent: true });
  if (role !== 'DAF' && en.connaissance)
    aFaire.push({ cle: 'entretiens', titre: 'Prises de connaissance à recueillir', detail: "Comptes rendus d'entretien à faire lire", n: en.connaissance, lien: '/entretiens' });
  if (role === 'DRH' && en.a_viser)
    aFaire.push({ cle: 'entretiens', titre: en.a_viser > 1 ? "Comptes rendus d'entretien à viser" : "Compte rendu d'entretien à viser", detail: 'Lus par le collaborateur', n: en.a_viser, lien: '/entretiens' });
  if (role === 'DRH' && stagiairesCount[0].n - evals.length > 0)
    aFaire.push({ cle: 'evaluations', titre: 'Évaluations finales manquantes', detail: 'Grille pondérée 8.3', n: stagiairesCount[0].n - evals.length, lien: '/stage' });
  const rc = recrut[0];
  if (role === 'DRH' && sorties[0].a_cloturer)
    aFaire.push({ cle: 'sorties', titre: sorties[0].a_cloturer > 1 ? 'Dossiers de sortie à clôturer' : 'Dossier de sortie à clôturer', detail: 'Restitutions et contrôle final', n: sorties[0].a_cloturer, lien: '/personnel?situation=sortie', urgent: true });
  if (role === 'DRH' && sorties[0].a_preparer)
    aFaire.push({ cle: 'sorties', titre: 'Sorties à préparer', detail: 'Fins de stage ou de contrat sous 10 jours', n: sorties[0].a_preparer, lien: '/personnel?situation=sortie' });
  if (role === 'DAF' && form[0].budget)
    aFaire.push({ cle: 'formations', titre: form[0].budget > 1 ? 'Formations à budgéter' : 'Formation à budgéter', detail: 'Plan de formation', n: form[0].budget, lien: '/formations', urgent: true });
  if (role === 'DRH' && form[0].a_evaluer)
    aFaire.push({ cle: 'formations', titre: form[0].a_evaluer > 1 ? 'Formations à évaluer' : 'Formation à évaluer', detail: 'Objectifs atteints par participant', n: form[0].a_evaluer, lien: '/formations' });
  // Bilan du mois écoulé : à transmettre par le DG RH, puis à viser par le DG Finances
  const ecoule = bilans.at(-1);
  if (role === 'DRH' && ecoule && ecoule.statut === 'BROUILLON')
    aFaire.push({ cle: 'bilan', titre: 'Bilan mensuel à transmettre', detail: 'Mois écoulé · à faire viser', n: 1, lien: `/bilan?mois=${ecoule.mois}` });
  const aViser = bilans.filter((b) => b.statut === 'TRANSMIS');
  if (role === 'DAF' && aViser.length)
    aFaire.push({ cle: 'bilan', titre: aViser.length > 1 ? 'Bilans mensuels à viser' : 'Bilan mensuel à viser', detail: 'Transmis par la Direction RH', n: aViser.length, lien: `/bilan?mois=${aViser[0].mois}`, urgent: true });
  if (role === 'DAF' && rc.postes_budget)
    aFaire.push({ cle: 'postes', titre: rc.postes_budget > 1 ? 'Postes à budgéter' : 'Poste à budgéter', detail: 'Avant ouverture des candidatures', n: rc.postes_budget, lien: '/recrutement', urgent: true });
  if (role === 'DRH' && rc.a_examiner)
    aFaire.push({ cle: 'candidatures', titre: 'Candidatures à examiner', detail: 'Pièces vérifiées · présélection', n: rc.a_examiner, lien: '/recrutement' });
  if (rc.pieces && role !== 'DAF')
    aFaire.push({ cle: 'pieces-cand', titre: 'Pièces de candidature à vérifier', detail: 'Registre des candidatures', n: rc.pieces, lien: '/recrutement' });
  if (role !== 'DAF' && suivisManquants[0].n)
    aFaire.push({ cle: 'suivis', titre: suivisManquants[0].n > 1 ? 'Fiches de suivi à saisir' : 'Fiche de suivi à saisir', detail: 'Semaine écoulée · tuteurs de stage', n: suivisManquants[0].n, lien: '/stage?suivi=manquants' });
  if (role !== 'DAF' && incomplets.length) aFaire.push({ cle: 'dossiers', titre: 'Dossiers incomplets', detail: 'Pièces à réclamer', n: incomplets.length, lien: '/personnel' });

  const actifs = effStatut.reduce((s, x) => s + x.n, 0);
  const totalPres = pres30.reduce((s, x) => s + x.total, 0);
  const presents = pres30.reduce((s, x) => s + x.presents, 0);
  const retards = pres30.reduce((s, x) => s + x.retards, 0);
  const moyBranche: Record<string, { somme: number; n: number }> = {};
  for (const e of evals) {
    const sc = scorePondere(e);
    if (sc == null) continue;
    moyBranche[e.branche] ??= { somme: 0, n: 0 };
    moyBranche[e.branche].somme += sc;
    moyBranche[e.branche].n++;
  }

  res.json({
    today: t,
    kpis: {
      effectif: actifs,
      salaries: effStatut.find((x) => x.statut === 'Salarié')?.n ?? 0,
      stagiaires: stagiairesCount[0].n,
      tauxPresence: totalPres ? Math.round((presents / totalPres) * 1000) / 10 : 0,
      retards30: retards,
      absencesEnAttente: absAttente[0].n,
      echeances30: ech30[0].n,
      dossiersIncomplets: incomplets.length,
      evaluationsFinales: evals.length,
      documents: docsMois[0].n,
    },
    effectifsParBranche: effBranche,
    presenceSerie: pres30.slice(-30).map((d) => ({ jour: d.jour, taux: Math.round((d.presents / d.total) * 1000) / 10, retards: d.retards, absents: d.absents })),
    pointageDuJour: Object.fromEntries(presJour.map((x) => [x.statut, x.n])),
    echeances,
    dossiersIncomplets: incomplets.slice(0, 6),
    moyennesStage: Object.entries(moyBranche).map(([branche, v]) => ({ branche, moyenne: Math.round((v.somme / v.n) * 10) / 10, n: v.n })),
    journal,
    aFaire,
  });
});

function actifsCount(rows: { n: number }[]) {
  return rows.reduce((s, x) => s + x.n, 0);
}

export default r;
