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

### Comptes de démonstration (mot de passe `styfer2027`)

| Compte | Rôle |
|---|---|
| `rh@styfer.cg` | DG chargé des RH et de la communication : tout, valide absences et décisions |
| `finances@styfer.cg` | DG chargé des finances et de la logistique : avis sur les absences et avis budgétaire des recrutements |
| `secretariat@styfer.cg` | Secrétariat : pointage, dossiers, documents |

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

## Déployer en ligne (gratuit)

### 1. Base de données · Neon
1. Créer un projet sur https://neon.tech (région Europe, la plus proche du Congo).
2. Copier la **connection string** (elle se termine par `?sslmode=require`).

### 2. API · Render
1. Pousser ce dépôt sur GitHub.
2. Sur https://render.com : **New → Blueprint**, choisir le dépôt (le fichier `render.yaml` est détecté).
   Ou **New → Web Service** avec : Root Directory `server`, Build `npm install && npm run build && npm run db:setup && npm run db:seed`, Start `npm start`.
3. Variables d'environnement :
   - `DATABASE_URL` = chaîne Neon
   - `JWT_SECRET` = une longue valeur aléatoire (générée automatiquement par le blueprint)
   - `CORS_ORIGIN` = l'URL Vercel (étape 3), ex. `https://styfer-rh.vercel.app`
   - `DEMO_TODAY` = `2027-09-20` (laisser vide pour utiliser la vraie date)
4. Vérifier `https://<votre-api>.onrender.com/api/health`.

`db:setup` et `db:seed` ne touchent pas une base déjà remplie : les redéploiements ne perdent pas les données. Pour repartir de zéro : `npm run db:reset` en local avec la `DATABASE_URL` de Neon.

> ⚠️ Sur l'offre gratuite, Render met l'API en veille après 15 min d'inactivité (premier appel ≈ 50 s). **Avant une présentation, ouvrez l'URL `/api/health` une minute avant.**

### 3. Front · Vercel
1. Sur https://vercel.com : **Add New → Project**, choisir le dépôt.
2. **Root Directory** : `client` (framework Vite détecté).
3. Variable d'environnement : `VITE_API_URL` = `https://<votre-api>.onrender.com`
4. Déployer. Le fichier `client/vercel.json` gère les routes de la SPA.
5. Revenir sur Render et mettre l'URL Vercel dans `CORS_ORIGIN`.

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
├── render.yaml             # Blueprint Render
└── CLAUDE.md               # Contexte pour continuer avec Claude Code
```

## Feuille de route proposée

1. **RH (cette démo)** → mise en production avec les vraies données, comptes nominatifs, sauvegardes.
2. **Finances & logistique** : demandes d'achat, circuit de validation des dépenses, inventaire, flotte.
3. **Vue par branche** : Immobilier (biens, visites), Auto (réservations, véhicules), Énergie (commandes, stocks), Service (plannings, prestations).
4. **Communication** : notes de service, circuit de validation des publications.

---
Les modèles de documents reprennent la bibliothèque RH interne et doivent être vérifiés (droit du travail congolais, pouvoirs de signature) avant tout usage officiel.
