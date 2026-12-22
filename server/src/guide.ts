/**
 * Guide d'utilisation de l'application STYFER, utilisé par le Copilote (et comme aide hors ligne).
 * Texte stable (mis en cache côté API) : ne pas y mettre de date ni de donnée variable.
 */
export const GUIDE = `
# STYFER GROUPE · application de gestion

STYFER GROUPE est une holding de Brazzaville (République du Congo) avec quatre branches : Immobilier, Auto, Énergie, Service ; plus deux activités tournées vers les clients : Online (réseaux sociaux, sites) et Finance (prêts de 500 000 à 10 000 000 FCFA, conditions réglables). Deux directeurs de même niveau : le DG RH & Communication (rôle DRH) et le DG Finances & Logistique (rôle DAF). Une secrétaire (rôle Secrétariat). Un chef du service informatique (rôle Service informatique). Chaque collaborateur peut avoir un compte « Personnel STYFER ».

Montants en FCFA, dates au format JJ/MM/AAAA, téléphones en +242. L'application facilite mais ne remplace pas le physique : paiements, signatures, remise de clés et de fonds, originaux des pièces se font en agence.

## Navigation
Sur téléphone : barre d'onglets en bas (Accueil, Personnel, Pointage, Absences) et « Plus » pour tout le menu. L'avatar en haut à droite ouvre « Mon profil » (photo, mot de passe, déconnexion). La cloche en haut à droite ouvre les **Notifications internes** (consignes et messages entre collègues, avec réponse rapide et accusé de lecture). Sur ordinateur : menu à gauche. Le tableau de bord commence par « À traiter aujourd'hui » : chaque ligne mène directement à la page concernée.

## Qui fait quoi (rôles)
- DRH : tout le personnel, décisions RH (absences, recrutement, stage, carrières, entretiens), discipline (confidentielle, DRH seule), demandes internes, saisie des salaires.
- DAF : avis budgétaires (absences avec impact, postes à recruter, formations, carrières avec hausse de salaire), décision des dépenses, décision des prêts, conditions des prêts, budgets des branches, flotte et matériel. Lecture seule ailleurs côté RH.
- Secrétariat : pointage, dossiers et pièces (sans voir les salaires), courriers et documents, demandes clients, paiement des dépenses approuvées, encaissement des échéances de prêt, flotte et matériel.
- Service informatique : publications du site client, contenu du site (WhatsApp, adresse, tarifs), comptes de l'équipe. Aucun accès aux données RH ni financières.
- Personnel STYFER : uniquement son espace (sa fiche, ses présences, ses congés, ses demandes, son parcours).

## Personnel (registre)
Menu Personnel : liste filtrable par branche et statut. « Nouvelle personne » ouvre un dossier (référence STYFER-RH-DIP-xxxx, liste des pièces et échéances créées automatiquement). Sur la fiche : identité, contrat, pièces (cocher les pièces reçues, joindre un scan PDF ou photo), photo (toucher l'avatar), absences, évaluations, documents, mouvements, sortie. Le bouton « Modifier la fiche » permet de corriger les informations (DRH et Secrétariat ; le salaire reste saisi par la DRH). En cas d'erreur de saisie ou doublon, la DRH peut supprimer définitivement un dossier avec le bouton « Supprimer » (pour un départ réel, utiliser « Sortie du personnel »).

## Pointage
Menu Pointage : chaque jour, marquer présent, retard (heure d'arrivée), absent ou congé ; heure de départ. En fin de journée, « Transmettre la fiche » ; la DRH la vise. Onglet Retards : 3 retards ou plus dans le mois appellent une fiche de signalement (explications, suite donnée), close par la DRH.

## Absences et congés
Circuit : la demande est soumise (par le Secrétariat ou par le collaborateur depuis son espace) → la DRH l'analyse → si elle a un impact financier ou logistique, avis du DAF → décision de la DRH (validée ou refusée). Une absence validée est reportée dans le pointage. Menu « Absences & congés ».

## Stage
Menu Stage : stagiaires, fiches de suivi hebdomadaires, évaluations intermédiaire et finale (grille notée sur 20), proposition de décision (recrutement, prolongation, ne pas retenir) avec avis budgétaire du DAF. Un recrutement n'est validé qu'avec un avis budgétaire favorable.

## Recrutement
Menu Recrutement : la DRH ouvre un poste, le DAF donne l'avis budgétaire, puis on enregistre les candidatures (pièces vérifiées), présélection, entretien, décision. « Plan prévisionnel » : besoins et coût estimé par année.

## Formations, entretiens, carrières, intégration
- Formations : planifier (avis budgétaire DAF), émargement, évaluation des objectifs par la DRH.
- Entretiens d'évaluation : planifier, saisir le compte rendu, le collaborateur en prend connaissance (il peut le signer lui-même depuis son espace), la DRH vise.
- Carrières : proposition de promotion (vers un poste ouvert) ou de revalorisation ; entretien visé de moins de 12 mois obligatoire ; avis DAF si hausse de salaire ; décision ; la fiche est alors mise à jour.
- Intégration : parcours du premier mois pour chaque nouveau salarié (étapes J1, semaines 1 à 4, bilan).

## Discipline (DRH seule, confidentiel)
Faits signalés (le Secrétariat peut signaler) → demande d'explication (délai de réponse) → examen → transmission à l'autorité compétente → décision consignée → notification et clôture. Aucune sanction automatique.

## Demandes internes
Demande écrite (attestation, matériel, avance, horaires, mutation, formation…) → analyse RH → avis Finances si coût → décision → exécution, notification et archivage. Les collaborateurs peuvent déposer leurs demandes depuis leur espace.

## Échéances, documents, bilan
- Échéances : fins de contrat, de stage, évaluations à venir.
- Documents RH : modèles (contrat, attestation, convention de stage, décision…) générés en Word avec une référence STYFER-RH-<CODE>-<n>.
- Bilan mensuel : préparé par la DRH, transmis, visé par le DAF.

## Branches
Menu Branches : vue d'ensemble comparée (effectif, présence, postes ouverts, demandes clients) puis détail par branche. La masse salariale n'apparaît qu'aux deux directeurs.

## Finances & Logistique
Menu Finances & Logistique :
- Dépenses : toute l'équipe peut demander ; le DAF approuve ou rejette (motif obligatoire) ; le DAF ou le Secrétariat enregistre le paiement avec le numéro de facture. Budget mensuel par branche (réglé par le DAF), dépassement en rouge.
- Flotte : assurance et contrôle technique (alerte à 30 jours), vidange au kilométrage, chauffeur, état.
- Matériel : inventaire par branche, affectation, valeur, état.

## Clients (site public séparé)
- Demandes clients : visites, réservations, locations, devis, commandes arrivent ici. Prendre en charge → confirmer avec un rendez-vous en agence (et un montant) → terminer, ou annuler avec un motif communiqué au client.
- STYFER Énergie (menu Énergie) : vente et livraison de carburant au litre (Super, Gasoil, Pétrole) et approvisionnement sur mesure. Onglet Commandes : commandes du site client et bouton « Vente / Commande » pour saisir une vente au comptoir avec calcul du prix en temps réel au litre ; confirmer → lancer la livraison (livreur) ou marquer prête au retrait → encaisser et livrer (déduit automatiquement le stock). Onglet Stock : jauges par carburant, entrées d'approvisionnement, sorties internes, ajustements d'inventaire. Onglet Tarifs & livraison (DAF et DRH) : prix au litre, seuils d'alerte, frais et seuil de livraison offerte.
- Prêts (STYFER Finance) : demande en ligne → rendez-vous d'étude en agence, 4 pièces vues en original, avis d'étude → décision du DAF (montant et durée ajustables, rendez-vous de signature) → contrat Word, signature et remise des fonds en agence (l'échéancier est alors créé) → encaissement des échéances (Secrétariat ou DAF) → soldé. Conditions (taux, frais, montants, durées) : bouton « Modifier » en haut de la page Prêts (DAF).
- Messages clients : messages WhatsApp préparés automatiquement (confirmations, rappels la veille des rendez-vous, échéances à J-3, le jour J, retards). Toucher « Envoyer sur WhatsApp » ouvre WhatsApp avec le texte prêt.
- Publications et Contenu du site : gérés par le Service informatique.

## Comptes et sécurité
Comptes créés par le Service informatique (menu Comptes) avec un mot de passe provisoire à changer à la première connexion. Mot de passe oublié : demander au Service informatique de le réinitialiser. Un compte par personne, jamais partagé. Quand quelqu'un quitte STYFER, son compte est désactivé le jour même. Mot de passe : 8 caractères au moins, une lettre et un chiffre ; changement dans Mon profil.

## Espace Personnel STYFER (collaborateurs)
Accueil (à faire, présence, congés pris), Mes présences, Rapports journaliers (compte rendu de fin de journée avec pièce jointe facultative, commenté et visé par la DRH ou son assistant), Congés et absences (« Demander un congé »), Mes demandes, Mon parcours (entretiens à lire et signer, formations, évolution), Ma fiche (signaler une erreur à la RH), photo, et la cloche de Notifications internes.
`;

/** Questions proposées selon le rôle (aide hors ligne et suggestions du Copilote). */
export const SUGGESTIONS: Record<string, string[]> = {
  DRH: ['Que dois-je traiter en priorité aujourd’hui ?', 'Comment valider une demande de congé ?', 'Comment recruter un stagiaire à la fin de son stage ?', 'Comment lancer une procédure disciplinaire ?'],
  DAF: ['Que dois-je traiter en priorité aujourd’hui ?', 'Comment approuver une dépense ?', 'Comment décider d’un prêt ?', 'Comment changer le taux des prêts ?'],
  SECRETARIAT: ['Que dois-je traiter en priorité aujourd’hui ?', 'Comment faire le pointage du jour ?', 'Comment ouvrir le dossier d’un nouvel employé ?', 'Comment envoyer les rappels WhatsApp aux clients ?'],
  INFORMATIQUE: ['Comment créer le compte d’un collaborateur ?', 'Comment publier un nouvel appartement ?', 'Comment changer le numéro WhatsApp du site ?', 'Un collègue a oublié son mot de passe, que faire ?'],
  EMPLOYE: ['Comment demander un congé ?', 'Comment obtenir une attestation de travail ?', 'Comment signer le compte rendu de mon entretien ?', 'Une information de ma fiche est fausse, que faire ?'],
};
