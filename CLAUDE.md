# CLAUDE.md · STYFER RH

Démo d'application RH pour STYFER GROUPE (holding à Brazzaville, 4 branches : Immobilier, Auto, Énergie, Service ; deux directeurs de même niveau : DG RH & Communication, DG Finances & Logistique ; une secrétaire). Objectif : convaincre la direction, puis étendre vers une application complète (finances, branches).

**Avant de reprendre : lire `docs/PLAN.md`** (décisions, règles de travail, étape en cours ; le mettre à jour à chaque étape terminée).

## Langue et ton
- Toute l'interface, les messages d'erreur, les commentaires métier et la doc sont **en français**.
- Montants en FCFA, dates affichées JJ/MM/AAAA, téléphone +242.

## Commandes
- `npm run dev` (racine) : API sur :4000 + Vite sur :5173 (proxy `/api`).
- `npm run db:reset` : recrée le schéma et recharge les données fictives (`server/db/seed.ts`).
- `npm run build` : compile server (`tsc` → `server/dist`) et client (`client/dist`).
- Vérifier les types : `cd client && npx tsc -b` et `cd server && npx tsc -p tsconfig.json --noEmit`.

## Architecture
- `server/src/index.ts` monte les routes ; tout sous `/api` sauf `/api/auth/*` et `/api/health` exige un JWT (`requireAuth`).
- Rôles : `DRH`, `DAF`, `SECRETARIAT`, `INFORMATIQUE` (`server/src/auth.ts`, `requireRole`). Le DAF est en lecture seule côté RH sauf avis (absences, budget recrutement) ; il décide des dépenses et des prêts et règle les conditions des prêts. `INFORMATIQUE` (chef du service informatique) ne gère que le site : `cloisonner` limite ce rôle à `/api/publications` et `/api/site`, et le front ne lui montre que Publications, Contenu du site et Mon profil.
- **Paramètres réglables** (`server/src/parametres.ts`, table `parametres`) : `pret` (conditions des prêts, `PUT /api/prets/parametres`, DAF) et `site` (coordonnées et tarifs de la vitrine, `PUT /api/site`, INFORMATIQUE, page `pages/SiteContenu.tsx`). Tous deux sont renvoyés par `GET /api/vitrine` ; côté vitrine, `useReglages()` (`client/vitrine.ts`) avec valeurs de repli dans `client/data.ts`.
- SQL brut via `q()` / `one()` (`server/src/db.ts`). Les colonnes DATE reviennent en chaîne `AAAA-MM-JJ`, NUMERIC en number.
- **Date du jour** : toujours `today()` côté serveur (lit `DEMO_TODAY`), jamais `new Date()` directement. Le front lit `today` renvoyé par l'API.
- Toute action métier importante écrit une ligne dans `journal` via `journal(domaine, message, auteur)`.
- Circuit des absences : `SOUMISE → ANALYSE_RH → AVIS_DAF → AVIS_FAVORABLE|AVIS_DEFAVORABLE → VALIDEE|REFUSEE` (`routes/absences.ts`). Une absence validée écrit dans `presences`.
- Grille d'évaluation des stagiaires : `server/src/scoring.ts` (pondérations de la section 8.3 du dossier de gouvernance). Un recrutement ne peut être validé qu'avec un avis budgétaire `FAVORABLE`.
- Plan prévisionnel (guide 3.10 D, `GET /api/recrutement/plan?annee=`, `pages/PlanRecrutement.tsx`) : vue par année des `postes` (colonne `budget_mensuel`), coût estimé = budget × nombre × mois restants de l'année ; pourvus = candidatures `RETENUE` + promotions acceptées sur le poste.
- Carrières (guide 3.9 B, `routes/carrieres.ts`, `pages/Carrieres.tsx`) : `propositions_evolution` PROMOTION (poste `postes` autorisé et ouvert) ou REVALORISATION ; entretien VISE < 12 mois obligatoire ; `AVIS_DAF` si hausse de salaire → `A_DECIDER` → `ACCEPTEE` (met à jour `personnes`, écrit un `mouvement`, ferme le poste) | `REFUSEE`.
- Demandes internes (guide 3.7, `routes/demandes.ts`, `pages/Demandes.tsx`) : `SOUMISE → AVIS_DAF (si coût ou MATERIEL/AVANCE/FORMATION) → A_DECIDER → ACCORDEE|REFUSEE → CLOSE`. Accorder malgré un avis DAF défavorable exige une concertation écrite.
- Discipline (guide 3.9 C, `routes/discipline.ts`, `pages/Discipline.tsx`) : `OUVERTE → EXPLICATIONS → EXAMEN → TRANSMISE → DECIDEE → CLOSE`. Confidentiel : lecture DRH seule, le Secrétariat peut signaler des faits. La RH instruit et transmet ; la décision de l'autorité compétente est consignée. Aucune sanction automatique. Courriers préparés via `/documents?modele=CR&objet=…&corps=…`.
- Pièces justificatives : scans dans `pieces_fichiers` (BYTEA, 4 Mo max, PDF/JPEG/PNG/WebP), envoi binaire `PUT /api/personnes/pieces/:id/fichier` (`apiUpload`), lecture via `apiBlob` ; photos réduites à 1 800 px côté navigateur (`components/Pieces.tsx`). L'original papier reste au dossier physique.
- Documents : `client/src/lib/documents.ts` construit le contenu des modèles (aperçu HTML + export `.docx`) ; l'API ne fait qu'attribuer la référence `STYFER-RH-<CODE>-<n>` et archiver.

- **Espace client** (public, sans connexion) : `/client/*` rendu par `client/src/client/Site.tsx` avant la vérification de session (`App.tsx`). Valeurs de repli dans `client/src/client/data.ts` ; le numéro WhatsApp de l'agence vient du « Contenu du site » (sinon `VITE_STYFER_WHATSAPP`). Paiements, signatures et remises de clés restent en agence.
- **Prêts STYFER Finance** (`routes/prets.ts`, `pages/Prets.tsx`, côté client `client/Pret.tsx` et `/api/espace/prets`) : tables `prets` et `echeances_pret`, règles dans `server/src/finance.ts`. `DEMANDE → ETUDE → A_DECIDER → ACCORDE | REFUSE → EN_COURS → SOLDE` (ou ANNULE). Seul le DAF décide ; signature et décaissement en agence uniquement (l'échéancier est créé à la signature) ; encaissement des échéances : Secrétariat ou DAF. Contrat généré en .docx (`toDocx`).
- **Finances & Logistique** (`routes/logistique.ts`, `pages/Logistique.tsx`, données d'exemple `server/db/logistique.ts`) : tables `depenses` (`DEMANDEE → APPROUVEE | REJETEE → PAYEE`, seul le DAF décide, paiement par DAF ou Secrétariat avec n° de facture), `budgets` (branche × mois AAAA-MM, DAF), `flotte` (assurance, contrôle technique, vidange, chauffeur) et `materiels` (inventaire, affectation). Flotte et matériel modifiables par DAF et Secrétariat. Les erreurs de validation zod rédigées en français sont renvoyées telles quelles par le gestionnaire d'erreurs (`index.ts`).
- **Tableau de bord par branche** (`GET /api/branches`, `routes/branches.ts`, `pages/Branches.tsx`) : branches RH (Direction, Immobilier, Auto, Énergie, Service) et branches clients (Online, Finance). Masse salariale renvoyée seulement au DRH et au DAF. Les demandes Finance passent par les prêts, pas par `demandes_clients`.
- **Messages WhatsApp aux clients** (`server/src/notifications.ts`, `routes/messages.ts`, `pages/Messages.tsx`) : table `notifications` (clé unique = pas de doublon). `notifier()` est appelé aux événements (confirmation de demande, rendez-vous d'étude, accord, refus, signature, annulation) ; `planifier()` (au démarrage, toutes les heures et à l'ouverture de la page) crée les rappels la veille et le jour des rendez-vous, et pour les échéances à J-3, J, J+1 et J+7. Envoi automatique par l'API WhatsApp Business si `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` et `WHATSAPP_TEMPLATE` sont définis, sinon envoi manuel en un geste (lien wa.me).
- **Publications de la vitrine** (`routes/vitrine.ts`) : lecture publique `GET /api/vitrine` (+ `/api/vitrine/media/:id`, requêtes partielles pour la vidéo sur iPhone) et gestion `/api/publications` (Service informatique). Table `vitrine_elements` (genre BIEN | VEHICULE | AFFICHE, `contenu` JSONB au format des types de `client/data.ts`, `publie`, `ordre`, période `debut`/`fin` pour les affiches) ; médias envoyés dans `vitrine_medias`. Front : `client/vitrine.ts` (`useVitrine`, `media()`), page `pages/Publications.tsx`. Contenu initial : `server/db/vitrine.ts`.
- **Comptes et demandes clients** (`routes/espace.ts`, `/api/espace/*`, avant `requireAuth`) : compte téléphone +242 + code à 4 chiffres, jeton signé avec une clé distincte (`JWT_SECRET + ':espace-client'`) qui n'ouvre jamais l'API de l'équipe ; session côté navigateur `styfer_client_session` (`client/src/client/espace.ts`), composant `Envoyer` (`client/ui.tsx`). Demandes `demandes_clients` : `NOUVELLE → EN_COURS → CONFIRMEE (rendez-vous en agence, montant) → TERMINEE | ANNULEE`, traitées dans `routes/clients.ts` / `pages/DemandesClients.tsx` (DRH, Secrétariat). Paiement Mobile Money simulé réservé aux commandes Online confirmées.

## Design system (front)
- Polices auto-hébergées (`@fontsource-variable`) : **Bricolage Grotesque** pour les titres (`font-display`), **Manrope** pour le texte, **JetBrains Mono** pour les références.
- Deux thèmes, bascule dans l'en-tête et sur la page de connexion (mémorisée dans `localStorage` `styfer_theme`) :
  - **Sombre** « futuriste » : fond `ink-900`, cartes `.glass` (verre dépoli), accent bleu électrique.
  - **Clair** : fond lavande très pâle (#F3F5FC avec deux voiles bleu et violet à peine visibles), cartes blanches aux angles arrondis (22 px) avec une bordure bleutée discrète et une ombre douce, textes bleu nuit, gris neutres, accent bleu. Pas de fond crème/ivoire ni de dégradé jaunâtre ; les halos décoratifs y sont très atténués. Il est obtenu en redéfinissant les variables de couleur Tailwind sous `html.light` dans `index.css` : écrire les classes une seule fois (`text-white`, `bg-white/5`, `text-slate-400`…) suffit pour les deux thèmes.
- **Couleur d'accent : bleu, pas d'or.** Jetons Tailwind `accent-100…600` (`index.css`, redéfinis sous `html.light`), `--accent-rgb` pour les halos/ombres (`rgba(var(--accent-rgb),.6)`), `text-on-accent` (blanc dans les deux thèmes) sur fond `accent-500/600`, `C.accent` en JS. L'or ne subsiste que dans le logo et la couleur de la branche Immobilier.
- **Une couleur = un sens** : les couleurs vives (or, cyan, rose, violet) sont réservées aux branches ; les icônes d'indicateurs et d'actions sont en `C.accent` ; ambre/rouge uniquement pour les alertes (dossiers incomplets, retards, urgences) ; vert/ambre/rouge/bleu pour les statuts de présence.
- **Couleur des textes** : titres, textes principaux et messages d'accueil en `text-white` (blanc en sombre, bleu nuit en clair), d'une seule couleur, sans dégradé de texte. Textes secondaires en `text-slate-300/400/500`. L'accent bleu et les couleurs de branche sont réservés aux icônes, indicateurs, graphiques, badges, bordures lumineuses et éléments interactifs.
- Couleurs utilisées en JS (graphiques, badges, styles inline) : toujours via `C` de `client/src/lib/theme.tsx` (`C.accent`, `C.green`, `C.branche('AUTO')`…), jamais un hexadécimal en dur, sinon la couleur ne suit pas le thème. Changer de thème remonte l'arbre React pour redessiner les graphiques.
- Couleurs de branche (validées pour le daltonisme), fixes par branche, jamais selon le rang : sombre Direction #e2e8f0, Immobilier #ecc35f, Auto #22d3ee, Énergie #f472b6, Service #a78bfa ; clair #1e293b, #b7791f, #0891b2, #db2777, #7c3aed.
- L'aperçu A4 des documents garde des couleurs fixes (papier blanc) dans les deux thèmes.
- **Pièces vedettes** (mêmes couleurs dans les deux thèmes, classes dans `index.css`) : la carte d'accueil du tableau de bord en dégradé bleu → indigo → violet (`.hero-gradient`, texte blanc fixe, boutons pilule `.hero-btn`) est la seule carte en dégradé ; le panneau photo de la connexion (`.login-photo`) porte l'accroche en deux tons (`.hero-accent`), seule exception à la règle des titres d'une seule couleur.
- **Photos des branches** : `client/public/branches/*.jpg` (Unsplash, licence libre, ~1000 px), en tuiles `.photo-tile` (voile sombre en bas, numéro 01-04, nom en capitales, trait de la couleur de la branche) sous la carte d'accueil et sur la connexion ; un clic ouvre `/personnel?branche=…`. Dans ces pièces, ne pas utiliser `text-white` (remappé en bleu nuit dans le thème clair) : le blanc vient de la classe.
- Composants réutilisables dans `client/src/components/ui.tsx` : `Card`, `CardTitle`, `PageHeader`, `Button` (primary/ghost/secondary/danger), `Badge`, `BrancheBadge`, `Avatar`, `Ring`, `Counter`, `Modal`, `chartTooltip`.
- **Mobile d'abord** (le directeur utilise surtout son téléphone) : sous `lg`, barre d'onglets en pilule flottante en bas (`Layout.tsx`, `.tabbar`, `TABS` + « Plus » qui ouvre le menu complet, défilant ; l'avatar de l'en-tête ouvre « Mon profil », d'où l'on se déconnecte), en-tête avec titre de page et date, `Modal` en feuille du bas. Les tableaux larges ont une version en cartes sur téléphone (`Stage.tsx`), les rangées de filtres défilent horizontalement. Vérifier chaque écran en 390 px de large (iPhone 13) sans débordement horizontal.
- Le tableau de bord commence par « À traiter aujourd'hui » (`aFaire` renvoyé par `/api/dashboard`, différent selon le rôle).
- PWA légère : `client/public/manifest.webmanifest` + icônes `app-icon-*.png` (ajout à l'écran d'accueil).
- Animations avec `motion/react` ; graphiques avec Recharts.
- Tailwind v4 : thème dans `client/src/index.css` (`@theme`), classes maison dans `@layer components`.

## Déploiement
Neon (Postgres) + un seul service Render (`render.yaml`) : l'API Express sert aussi `client/dist` (fallback SPA hors `/api`). Vercel reste possible pour le client (`VITE_API_URL`) ; `CORS_ORIGIN` accepte les jokers (`https://*.vercel.app`). Voir README.

## Idées de suite
- Upload des pièces justificatives (stockage objet), signature électronique.
- Notifications e-mail/SMS des échéances.
- Tests (Vitest + Supertest) et CI GitHub Actions.
