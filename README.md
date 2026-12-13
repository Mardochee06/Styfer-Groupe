# STYFER GROUPE · Plateforme RH

Démo fonctionnelle d'une application de gestion du personnel pour **STYFER GROUPE** (Brazzaville), construite à partir du kit RH existant (dossier de gouvernance, bibliothèque de modèles, registres Excel).

> Données **fictives** · scénario simulé au **20 septembre 2027**, en pleine fin du stage vacances.

## Ce que fait l'application

| Module | Remplace | Points clés |
|---|---|---|
| **Tableau de bord** | `Tableau de bord mensuel.xlsx` | Indicateurs calculés en temps réel, courbe de présence, effectifs par branche, échéances, alertes, journal d'activité |
| **Registre du personnel** | `Registre général des effectifs.xlsx` | Une fiche unique par personne (réf. `STYFER-RH-DIP-xxxx`), filtres par branche/statut, création de dossier |
| **Dossier individuel** | `Dossier individuel du personnel.docx` | Identification, check-list d'ouverture (pièces manquantes), assiduité, échéances, absences, évaluations, documents |
| **Pointage** | `Présences et retards.xlsx` | Fiche du jour par branche, retard détecté automatiquement après 08:00, synthèse mensuelle |
| **Absences & congés** | Fiche de justification d'absence | Circuit de validation à deux directeurs (guide RH, mission 3.7) : demande → analyse RH → avis Finances → décision. Une absence validée alimente le pointage |
| **Stage 2027** | `Échéances et évaluations.xlsx` | Frise juillet → novembre, grille pondérée de la section 8.3, classement, propositions de recrutement, avis budgétaire du DG Finances, validation |
| **Échéances** | Onglet échéances | Fins de stage, CDD, périodes d'essai, évaluations · en retard / J-7 / J-30 |
| **Documents RH** | `Bibliothèque des documents RH.docx` | Contrat, convention de stage, décision d'affectation, attestations remplis en un clic, référence unique, export **PDF** (impression) et **Word (.docx)** |

### Comptes de démonstration (mot de passe `styfer2027`, démo uniquement)

| Compte | Rôle |
|---|---|
| `rh@styfer.cg` | DG chargé des RH et de la communication : tout, valide absences et décisions |
| `finances@styfer.cg` | DG chargé des finances et de la logistique : avis sur les absences et avis budgétaire des recrutements |
| `secretariat@styfer.cg` | Secrétariat : pointage, dossiers, documents |
| `informatique@styfer.cg` | Service informatique : publications de la vitrine et contenu du site (tarifs, coordonnées), sans accès aux données RH |

**Scénario de démo conseillé (5 min)** : tableau de bord → registre → dossier d'un stagiaire → pointage du jour (« marquer les restants présents ») → absences (transmettre une demande aux Finances) → se reconnecter en DG Finances et donner l'avis → stage 2027 (évaluer, proposer un recrutement, « Budget OK ») → générer une attestation en PDF/Word.

## Stack

- **client/** : React 19 + Vite + TypeScript, Tailwind CSS v4, Recharts, Motion (animations), lucide-react, `docx` (export Word) → **Vercel**
  - Thèmes **sombre** et **clair** (bouton dans l'en-tête), polices Bricolage Grotesque + Manrope + JetBrains Mono auto-hébergées
- **server/** : Node 20+ / Express 5 + TypeScript, `pg`, JWT, Zod → **Render**
- **Base de données** : PostgreSQL → **Neon**

Tout fonctionne sur les offres gratuites.

## Lancer en local

Prérequis : Node.js 20+ et une base Postgres (au choix : une base Neon gratuite, ou Postgres en local / Docker).

```bash
# 1. Installer
npm install          # outils racine (concurrently)
npm run install:all  # dépendances server + client

# 2. Configurer l'API
cp server/.env.example server/.env
# puis éditer DATABASE_URL (ex. la chaîne Neon, ou postgres://postgres@localhost:5432/styfer_rh)

#    Postgres local avec Docker (optionnel) :
#    docker run -d --name styfer-pg -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_DB=styfer_rh -p 5432:5432 postgres:16

# 3. Créer les tables et charger les données fictives
npm run db:reset

# 4. Démarrer API (port 4000) + front (port 5173)
npm run dev
```

Ouvrir http://localhost:5173. En local, Vite redirige `/api` vers `localhost:4000`.

## Déployer en ligne (gratuit) · 2 étapes, ~10 minutes

L'application est déployée comme **un seul service Render** qui sert l'API et l'interface à la même adresse, avec une base **Neon**.

### 1. Base de données · Neon
1. Créer un compte sur https://neon.tech (connexion possible avec GitHub).
2. Créer un projet : nom `styfer-rh`, Postgres 16 ou plus, région **AWS Europe (Frankfurt)**.
3. Sur le tableau de bord du projet, cliquer **Connect** et copier la chaîne de connexion. Elle ressemble à :
   `postgresql://neondb_owner:xxxx@ep-xxxx.eu-central-1.aws.neon.tech/neondb?sslmode=require`

### 2. Application · Render
1. Créer un compte sur https://render.com avec **GitHub** et autoriser l'accès au dépôt `Styfer-Groupe`.
2. **New + → Blueprint**, choisir le dépôt `Styfer-Groupe` (branche `main`). Render lit `render.yaml`.
3. Render demande `DATABASE_URL` : coller la chaîne Neon, puis **Deploy Blueprint**.
4. Attendre la fin du premier déploiement (5 à 8 min) : le build compile l'API et l'interface, crée les tables et charge les données de démo.
5. Ouvrir l'URL affichée (ex. `https://styfer-rh.onrender.com`). Connexion avec `rh@styfer.cg` / `styfer2027`.

Les redéploiements ne réinitialisent pas la base. Pour repartir de zéro : `npm run db:reset` en local avec la `DATABASE_URL` de Neon dans `server/.env`.

> ⚠️ Offre gratuite Render : le service s'endort après 15 min sans visite (réveil ≈ 50 s). **Avant une présentation, ouvrez l'URL une minute avant.**

### Option : envoi automatique des messages WhatsApp
Sans configuration, les messages aux clients (confirmations, rappels de rendez-vous, échéances de prêt) sont préparés dans la page « Messages clients » et envoyés en un geste par l'équipe. Pour un envoi automatique par l'API WhatsApp Business (Meta) :
1. Créer un compte Meta Business, ajouter un numéro WhatsApp Business et récupérer l'identifiant du numéro et un jeton d'accès permanent.
2. Faire valider un modèle de message en français (catégorie « Utilitaire »), par exemple `styfer_notification`, dont le corps est `{{1}}` (éventuellement précédé de « STYFER GROUPE : »).
3. Dans Render, ajouter les variables `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_TEMPLATE` (nom du modèle), éventuellement `WHATSAPP_LANG` (`fr` par défaut) et `PUBLIC_URL` (adresse du site, pour le lien vers « Mon espace »).

Le numéro de l'agence affiché sur la vitrine se règle avec `VITE_STYFER_WHATSAPP` (ex. `242061234567`).

### Option : Copilote avec IA (Google Gemini, niveau gratuit)
Le Copilote (bouton en bas à droite de l'application de gestion) fonctionne sans configuration en **aide intégrée** : il retrouve dans le guide de l'application la rubrique qui répond à la question, et liste les tâches du jour. Pour des réponses rédigées par une IA :
1. Créer une clé gratuite sur Google AI Studio (aistudio.google.com → *Get API key*).
2. Dans Render (service **gestion**), ajouter `GEMINI_API_KEY` ; éventuellement `GEMINI_MODEL` (par défaut `gemini-flash-latest`).

Le niveau gratuit limite le nombre de questions par jour et Google peut utiliser les questions pour améliorer ses produits : le Copilote n'envoie ni nom ni donnée du personnel (rôle, page ouverte et intitulés des tâches seulement) et rappelle de ne pas saisir de données personnelles. Si Gemini ne répond pas (quota atteint…), l'aide intégrée prend le relais automatiquement.

### Option : interface sur Vercel
Si vous préférez servir l'interface depuis Vercel : **Add New → Project**, dépôt `Styfer-Groupe`, Root Directory `client`, variable `VITE_API_URL` = URL Render. Les domaines `*.vercel.app` sont déjà autorisés par l'API (`CORS_ORIGIN`).

## Mise en service réelle (deux services séparés, base vide, à côté de la démo)

La démo actuelle (`DEMO_TODAY`, données fictives, comptes partagés) reste en place pour les présentations. La production comprend **deux services Render** branchés sur **la même base Neon**, sans aucun chevauchement :

| Service | `APP_MODE` / `VITE_APP_MODE` | Contenu |
|---|---|---|
| Application de gestion (équipe) | `gestion` | Toute l'application interne ; aucune page ni route du site client, aucun profil de démo |
| Site client (public) | `client` | Vitrine, Mon espace, prêts ; aucune connexion ni route de l'équipe |

Une demande faite sur le site client arrive dans l'application de gestion (même base).

1. **Neon** : une nouvelle base vide ; copier sa chaîne de connexion.
2. **Render · gestion** : *New → Web Service* sur ce dépôt, commandes de `render.yaml` (build et start), variables : `DATABASE_URL`, `JWT_SECRET` (*Generate*), `NODE_ENV=production`, `APP_MODE=gestion`, `VITE_APP_MODE=gestion`, `VITE_SITE_CLIENT_URL` (adresse du site client), `CLIENT_URL` (même adresse, pour les liens des messages WhatsApp), `ADMIN_EMAIL` (chef du service informatique), éventuellement `ADMIN_PASSWORD`. **Pas de `DEMO_TODAY`.**
3. **Render · client** : un second service identique avec `DATABASE_URL` (la même), `JWT_SECRET` (la même valeur que le service gestion), `NODE_ENV=production`, `APP_MODE=client`, `VITE_APP_MODE=client`. **Pas de `DEMO_TODAY`.**
4. Au premier déploiement du service gestion, seul le compte Service informatique existe (mot de passe provisoire dans les journaux du déploiement si `ADMIN_PASSWORD` n'est pas fourni). À la première connexion, il choisit son mot de passe puis crée dans **Comptes** : les directions, le Secrétariat et un compte **Personnel STYFER** par collaborateur (rattaché à sa fiche du registre). Chacun remplace son mot de passe provisoire à la première connexion.
5. La Direction RH saisit le personnel (avec photo) ; le Service informatique saisit le contenu du site et les publications ; le DG Finances règle les conditions des prêts.

Sécurité en place : mots de passe personnels (8 caractères, lettre et chiffre), limite de 8 tentatives de connexion par 15 minutes, comptes désactivables (effet immédiat), salaires invisibles pour le Secrétariat, discipline réservée à la Direction RH, Service informatique sans accès aux données RH ni financières, Personnel STYFER limité à sa propre fiche. Activez les sauvegardes (restauration à une date) dans Neon.

## Structure

```
styfer-rh/
├── client/                 # Front React (Vercel)
│   ├── public/             # Logos STYFER (extraits du dossier de gouvernance)
│   └── src/
│       ├── components/     # Layout, UI (cartes verre, anneaux, compteurs…), formulaires
│       ├── lib/            # API, auth, constantes (branches, couleurs), modèles de documents
│       └── pages/          # Dashboard, Personnel, Dossier, Pointage, Absences, Stage, Echeances, Documents
├── server/                 # API Express (Render)
│   ├── db/                 # schema.sql, setup.ts, seed.ts (données fictives)
│   └── src/                # index.ts, auth.ts, scoring.ts, routes/*
├── render.yaml             # Blueprint Render (API + interface en un service)
└── CLAUDE.md               # Contexte pour continuer avec Claude Code
```

## Feuille de route proposée

1. **RH (cette démo)** → mise en production avec les vraies données, comptes nominatifs, sauvegardes.
2. **Finances & logistique** : demandes d'achat, circuit de validation des dépenses, inventaire, flotte.
3. **Vue par branche** : Immobilier (biens, visites), Auto (réservations, véhicules), Énergie (commandes, stocks), Service (plannings, prestations).
4. **Communication** : notes de service, circuit de validation des publications.

---
Les modèles de documents reprennent la bibliothèque RH interne et doivent être vérifiés (droit du travail congolais, pouvoirs de signature) avant tout usage officiel.
