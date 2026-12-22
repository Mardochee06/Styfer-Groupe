# Plan et décisions · STYFER RH

Fichier de suivi à lire **avant de reprendre le travail**, depuis l'ordinateur ou depuis Claude sur téléphone.
Il complète `CLAUDE.md` (architecture et règles techniques). À mettre à jour à chaque étape terminée.

## Règles de travail

- **Ordre des étapes** : coder, vérifier en thème clair et sombre et en **390 px** (téléphone), tester l'API sur la base **locale**, puis supprimer les données de test.
- **Avant de commiter** : toujours demander. Ensuite, pousser sur `main` ; Render redéploie seul, puis on vérifie la version en ligne.
- **Fichiers à ne jamais commiter** : les documents sources à la racine (`*.docx`, `*.xlsx`, le PDF du dossier de gouvernance).
- **Production** : ne **jamais** lancer `db:reset` sur la base de production. Les nouvelles tables passent par `server/db/migrations.sql`, et le seed n'ajoute des données que si la table est vide.
- **Fiche à ne pas toucher** : Mardochee BASSA (id 34) est la fiche personnelle de l'utilisateur.
- **Design** :
  - le mobile est obligatoire ;
  - pas de halo en thème clair ;
  - des badges sobres ;
  - on s'inspire de l'esprit « premium » (photos, cartes arrondies, une seule carte en dégradé) sans copier le site d'une autre agence ni ses images.
- **Principe métier** : l'application **facilite** mais ne remplace pas le présentiel. Les paiements en espèces, la signature et le décaissement des prêts, la remise des clés, ainsi que les originaux papier des pièces, passent par l'agence.

## Partie RH : déjà fait (en ligne sur Render)

- **Socle** : personnel et dossiers individuels, pointage, absences (circuit RH → DAF), stage 2027 (suivi hebdomadaire, évaluation pondérée), recrutement, formations, documents RH (modèles 01 à 08), échéances, bilan mensuel, journal.
- **Sortie du personnel** : mouvements, restitutions et contrôle final.
- **Présences** : heure de départ, fiches de retard, visa de la fiche journalière.
- **Entretiens d'évaluation** (3.9 A) et **parcours d'intégration** (3.12 C et D).
- **Design premium** : photos des branches, carte en dégradé, connexion photo, thème clair lavande, barre d'onglets flottante.
- **Compte** : page « Mon profil » ; avatar par défaut et photo de profil.
- **Pièces justificatives numérisées** : scan ou photo par pièce, 4 Mo maximum, stockées en base.
- **Discipline** (3.9 C) : faits, explications, examen, transmission, décision, notification. Confidentiel, réservé à la DRH.
- **Demandes internes** (3.7) : fiche de demande, analyse RH, avis Finances obligatoire si coût (matériel, avance, formation), décision de l'autorité habilitée (concertation tracée si avis Finances défavorable), exécution, notification, archivage, export .docx.
- **Suivi des carrières** (3.9 B) : parcours professionnel (entrée, mouvements, formations, entretiens) dans la fiche et la page Carrières ; propositions d'évolution (promotion vers un poste ouvert et autorisé, ou revalorisation) exigeant un entretien visé de moins de 12 mois, avis Finances si hausse de salaire, décision ; acceptée, elle met à jour la fiche et trace le mouvement.
- **Plan prévisionnel de recrutement** (3.10 D) : page `/recrutement/plan` par année ; besoins par branche et par trimestre, budget mensuel par poste, coût estimé sur l'année, avis budgétaire (DAF directement depuis le plan), postes pourvus, export .docx. Besoins 2028 d'exemple.

## Partie RH : reste à faire

Les missions du guide (3.7 à 3.12) sont toutes couvertes.

- **Plus tard** : notifications par e-mail ou SMS des échéances, tests (Vitest + Supertest) et intégration continue.

## Partie client : décidée, à faire après la RH

Une application pour la **clientèle** de STYFER GROUPE, pour réserver et commander. Elle doit être simple et soignée, mobile d'abord, dans la **même direction artistique** que l'application RH.

**Architecture** :
- même serveur, même base et même service Render ;
- espace client public, sans connexion pour consulter ; un compte (téléphone +242) n'est demandé qu'au moment de réserver ou de commander ;
- les demandes des clients arrivent dans l'application STYFER actuelle (module « Demandes clients », classées par branche).

**Accueil** : logo et accroche, **carrousel d'affiches publicitaires** (concerts et showcases d'artistes, promotions), bouton « Diffuser ma pub » pour les annonceurs, puis tuiles des branches.

**Branches** :
- **Immobilier** (c'est bien « Immobilier », pas « Hébergement ») :
  - appartements et terrains, avec photos **et vidéos d'environ 1 minute** ;
  - « Demander une visite » (choix d'un créneau) ou « Réserver » (durée) ;
  - formule **VIP** : appartement avec ménagère incluse ;
  - visite à distance possible par WhatsApp vidéo.
- **Auto** : **achat** (photos, vidéo, prix) et **location** (prix par jour, dates) ; « Demander un essai ».
- **Service** :
  - agents de sécurité et dames de ménage, à la journée, à la semaine ou au mois ;
  - **devis instantané** ;
  - profils « vérifiés STYFER » ;
  - contrat qui se renouvelle chaque mois.
- **Online** :
  - achat d'abonnés et de likes (Instagram, Snap, TikTok), à garder comme le directeur le demande ;
  - conception de sites et d'applications ;
  - formules à prix affiché, ou devis.
- **Finance** :
  - prêts de **500 000 à 10 000 000 FCFA** ; l'agrément est en négociation, on peut déjà développer ;
  - **simulateur** à curseurs (montant, durée, puis mensualité, intérêts et coût total) ;
  - demande guidée, contrat généré ;
  - **signature et décaissement en agence**, sur rendez-vous ;
  - échéancier visible dans l'espace client.

**Partout** :
- un bouton **WhatsApp** avec un message déjà rédigé ;
- « Mon espace » pour suivre les commandes, réservations et prêts ;
- les parcours qui impliquent de l'argent ou une remise physique se terminent par un **rendez-vous en agence** ;
- paiement Mobile Money (MTN, Airtel) **simulé** pour la démo.

**Étapes** :
1. **Vitrine** : accueil, affiches, catalogues des branches.
2. **Réservations et commandes** : compte client, « Mon espace », réception côté STYFER.
3. **Finance** : simulateur, demande, contrat, rendez-vous.

**À obtenir de la direction** : photos, vidéos et prix réels, taux d'intérêt, captures de la vidéo de l'existant. Sinon, on utilise des exemples crédibles.

## Où on en est

Dernière étape terminée : **espace client, étape 2 (réservations et commandes)**.
- Étape 1 (vitrine) : `/client`, code dans `client/src/client/`, données d'exemple dans `data.ts`, médias libres dans `client/public/client/`.
- Étape 2 : compte client par téléphone +242 et code à 4 chiffres (5 essais, puis déblocage par l'équipe) ; chaque fiche (visite, réservation, location, essai, devis Service, commande Online, rendez-vous Finance, affiche) enregistre une demande `STYFER-CL-xxxxx`, puis propose de prévenir aussi sur WhatsApp ; « Mon espace » (`/client/espace`) suit les demandes, le rendez-vous en agence, l'annulation ; paiement Mobile Money **simulé** pour les seules commandes Online confirmées. Côté équipe : page « Demandes clients » (`/clients`, DRH et Secrétariat ; DAF en lecture), « À traiter aujourd'hui ».
- Administration de la vitrine : page « Publications » (`/publications`, DRH et Secrétariat ; DAF en lecture) pour les biens, véhicules et affiches (ajout, photos réduites dans le navigateur, vidéo MP4 25 Mo max, ordre, mise en ligne/retrait, période de diffusion des affiches). Contenu en base (`vitrine_elements`, médias dans `vitrine_medias`), lu par la vitrine via `GET /api/vitrine`.
- Images : contexte africain (terrains, villas, personnel, concerts, finance, réseaux) ; affiches d'exemple avec des artistes et lieux de Brazzaville (Roga-Roga & Extra Musica, Mariusca, Les Bantous de la Capitale), marquées « Exemple de démonstration ».
- À fournir par la direction : numéro WhatsApp (`VITE_STYFER_WHATSAPP`), prix réels, taux du prêt (2 %/mois provisoire).

- Étape 3 (Finance) : demande de prêt guidée en 3 étapes (projet, situation et reste à vivre, compte) sur `/client/finance` ; dossier `STYFER-FIN-xxxx` : DEMANDE → ETUDE (rendez-vous d'étude en agence, 4 pièces vues en original, avis) → A_DECIDER → ACCORDE (décision du DG Finances, montant/durée ajustables, rendez-vous de signature) | REFUSE → EN_COURS (contrat .docx signé et fonds remis en agence, échéancier créé) → SOLDE. Encaissement des échéances par le Secrétariat ou le DAF ; retards dans « À traiter ». Le client suit tout dans Mon espace (étapes, rendez-vous, échéancier). Paramètres dans `server/src/finance.ts` (2 %/mois et 2 % de frais, provisoires).

- Notifications WhatsApp : page « Messages clients » (`/messages`) ; messages préparés aux événements et rappels planifiés (veille et jour des rendez-vous, échéances à J-3, J, J+1, J+7). Envoi en un geste par l'équipe (wa.me) tant que l'API WhatsApp Business n'est pas configurée (variables `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE`, voir README).

- Tableau de bord par branche : page « Branches » (`/branches`, `?b=IMMOBILIER`…) : vue d'ensemble comparée (effectif salariés/stagiaires, présence 30 jours, tableau comparatif), puis détail par branche : personnel et présence (série hebdomadaire, aujourd'hui, absences en attente, dossiers incomplets, masse salariale pour les directeurs), activité clients et publications (Immobilier, Auto, Service, Online), portefeuille de prêts (Finance).

- Finances & Logistique (interne) : page `/logistique`, trois volets. Dépenses : DEMANDEE (toute l'équipe) → APPROUVEE | REJETEE (DAF seul, motif obligatoire) → PAYEE (DAF ou Secrétariat, référence de facture obligatoire), budget mensuel par branche modifiable par le DAF, barres payé/engagé avec dépassement en rouge, série des 6 derniers mois. Flotte : assurance et contrôle technique (alerte à 30 jours, rouge si expiré), vidange au kilométrage, chauffeur, état ; le kilométrage ne peut pas baisser. Matériel : inventaire par branche, affectation, valeur, état (réformé = désaffecté). « À traiter » : dépenses à approuver (DAF), à payer, papiers de véhicules à renouveler.

- Réglages : les conditions des prêts (taux mensuel, frais, montants, pas du curseur, durées, endettement conseillé) sont réglées par le **DAF** dans la page Prêts ; elles s'appliquent aux nouvelles demandes et au simulateur de la vitrine (un dossier garde les conditions du jour de sa demande). Le contenu du site relève du **chef du service informatique** (compte `informatique@styfer.cg`, rôle `INFORMATIQUE`) : publications (biens, véhicules, affiches) et page « Contenu du site » (numéro WhatsApp de l'agence, adresse, horaires, tarifs Service, formules Online, offres web, tarifs des annonceurs). Ce rôle n'a accès à aucune donnée RH ni financière (`cloisonner` dans `auth.ts`).

- Préparation de la mise en service (13/12/2026) : salaires masqués pour le Secrétariat (lecture et écriture), journal « Discipline » réservé à la DRH (filtre `confidentialite` sur toutes les réponses), comptes gérés par le Service informatique (page « Comptes » : création avec mot de passe provisoire, réinitialisation, changement de rôle, désactivation à effet immédiat), mot de passe provisoire à remplacer à la première connexion, limite des tentatives de connexion, en-têtes de sécurité, clé JWT obligatoire en production, mode production sans données fictives (`seed.ts` sans `DEMO_TODAY` ne crée que le compte administrateur). Procédure dans le README (« Mise en service réelle »). Matrice des droits vérifiée par l'API sur les 4 rôles.

- Rôle « Personnel STYFER » (EMPLOYE, 13/12/2026) : compte rattaché à la fiche du registre (`utilisateurs.personne_id`, créé par le Service informatique dans « Comptes »). Espace personnel (`/api/moi`, `pages/EspacePersonnel.tsx`) : accueil (à faire, présence 30 j, congés pris, démarches en cours), présences des deux derniers mois, congés et absences (demande → circuit habituel des absences), demandes internes (circuit 3.7), parcours (entretiens avec prise de connaissance signée, formations, évolution, documents), fiche (dont salaire propre, pièces, signalement d'erreur à la RH), photo. Aucun accès hors `/moi`.
- Photo du personnel : sur la fiche (DRH, Secrétariat) ou par le collaborateur ; recadrée 512 px + vignette 96 px (`lib/photo.ts`, colonnes `photo`, `photo_mini`), la liste n'envoie que la vignette.
- Séparation gestion / site client : `APP_MODE` (serveur) et `VITE_APP_MODE` (front) = `gestion` | `client` ; vide = démo complète. Même base pour les deux services. Liens croisés et profils de démo retirés en mode gestion/client.

- Production (13/12/2026) : base Neon **styfer-production** (projet `shy-smoke-97480142`, branche `production`, base `styfer`, Francfort) créée et initialisée : tables vides, seul le compte `informatique@styfer.cg` existe (mot de passe provisoire à changer à la première connexion). Restauration à une date : 6 h (offre gratuite).

- Production en ligne (13/12/2026) : services Render **styfer-gestion** (https://styfer-gestion.onrender.com, APP_MODE=gestion) et **styfer-client** (https://styfer-client.onrender.com, APP_MODE=client), base styfer-production. Comptes : informatique@styfer.cg (chef du service informatique, mot de passe personnel choisi) et secours.informatique@styfer.cg (secours, mot de passe provisoire).
- Copilote (aide intégrée gratuite, Gemini en option), signature Chemardo Dev, œil sur les mots de passe.
- **STYFER Énergie (client + gestion, 21/12/2026)** :
  - Côté client (`/client/energie`, tuile accueil, menu, `Mon espace`) : commande de carburant au litre (Super, Gasoil, Pétrole) avec choix **Livraison / Retrait sur place** en haut, compteur litre par litre (`−` / `+` / saisie directe / raccourcis) et calcul du prix + livraison offerte en temps réel ; onglet **Approvisionnement pro / sur mesure** (devis gros volumes ou récurrents) ; suivi des commandes `STYFER-EN-xxxx` dans Mon espace.
  - Côté gestion (`/energie`, menu « STYFER Énergie », `Tableau de bord` « À traiter », `Branches`, `Demandes clients`, `Messages clients`) : vente comptoir / commande rapide avec prix en direct au litre, cycle `NOUVELLE → CONFIRMEE → EN_LIVRAISON (livreur) | PRETE → LIVREE` (encaissement + déduction automatique du stock) ou `ANNULEE` avec notifications WhatsApp ; gestion des **stocks & approvisionnements** (jauges, seuils d'alerte, entrées, sorties internes, ajustements d'inventaire, journal) ; réglages **tarifs & livraison** (prix/L, seuils, frais et livraison offerte — DAF et DRH). Tables `energie_carburants`, `commandes_energie`, `energie_mouvements` ajoutées dans `migrations.sql`.
- **Notifications internes & Rapports journaliers (22/12/2026)** :
  - **Notifications internes** (`notifications_internes`, `routes/notifsInternes.ts`, `components/NotifsCloche.tsx`) : cloche dans l'en-tête pour tous les rôles (DRH, DAF, Secrétariat, Service informatique, Personnel STYFER), envoi à une personne, une branche ou toute l'équipe, priorité Normal/Urgent, réponse en 1 clic et accusé de lecture.
  - **Rapports journaliers de fin de journée** (`rapports_journaliers`, `routes/rapports.ts`, `routes/moi.ts`, `pages/Rapports.tsx`, `pages/EspacePersonnel.tsx`) : saisie rapide par le personnel (activités, difficultés, priorités demain, photo/PDF facultatif 4 Mo max) ; suivi par jour et par branche côté direction, liste des non envoyés avec **Relancer** en 1 clic, commentaire + **Viser** ou **À compléter** (DRH et Secrétariat ; DAF en lecture), relié automatiquement aux notifications internes et à « À traiter aujourd'hui ».
  - **Modification & suppression de profil** (`Dossier.tsx`, `personnes.ts`, `Comptes.tsx`, `comptes.ts`) : édition complète d'une fiche et suppression sécurisée en cas d'erreur de saisie (DRH pour les fiches, Service informatique pour les comptes).

Prochaine étape : clé Gemini (facultative) à ajouter au service gestion ; création des comptes de la direction et saisie des vraies données.
