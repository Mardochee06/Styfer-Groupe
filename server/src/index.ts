import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { cloisonner, confidentialite, requireAuth } from './auth.js';
import { pool, today } from './db.js';
import absences from './routes/absences.js';
import auth from './routes/auth.js';
import dashboard from './routes/dashboard.js';
import misc from './routes/misc.js';
import personnes from './routes/personnes.js';
import presences from './routes/presences.js';
import bilan from './routes/bilan.js';
import formations from './routes/formations.js';
import entretiens from './routes/entretiens.js';
import discipline from './routes/discipline.js';
import demandes from './routes/demandes.js';
import carrieres from './routes/carrieres.js';
import integrations from './routes/integrations.js';
import recrutement from './routes/recrutement.js';
import stage from './routes/stage.js';
import espace from './routes/espace.js';
import clients from './routes/clients.js';
import prets from './routes/prets.js';
import comptes from './routes/comptes.js';
import moi from './routes/moi.js';
import copilote from './routes/copilote.js';
import messages from './routes/messages.js';
import branches from './routes/branches.js';
import logistique from './routes/logistique.js';
import energie from './routes/energie.js';
import notifsInternes from './routes/notifsInternes.js';
import rapports from './routes/rapports.js';
import { planifier } from './notifications.js';
import { gestion as publications, publique as vitrine, site } from './routes/vitrine.js';

const app = express();
// Origines autorisées (séparées par des virgules). Le joker est accepté : https://*.vercel.app
const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);
const allowed = origins.map((o) => new RegExp('^' + o.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^.]+') + '$'));
app.use(cors({ origin: (origin, cb) => cb(null, !origin || allowed.some((r) => r.test(origin))) }));
app.set('trust proxy', 1); // derrière le proxy de Render : vraie adresse IP pour la limite des connexions
// En-têtes de sécurité de base
app.use((_req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()' });
  if (process.env.NODE_ENV === 'production') res.set('Strict-Transport-Security', 'max-age=15552000');
  next();
});
app.use(express.json({ limit: '300kb' }));

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, today: today(), mode: process.env.APP_MODE || 'complet' });
});
/**
 * Séparation des applications (APP_MODE) :
 *  - 'gestion' : application interne de l'équipe (aucune route du site client) ;
 *  - 'client'  : site public STYFER (vitrine et espace client uniquement, aucune route de l'équipe) ;
 *  - non défini : les deux ensemble (démonstration).
 * Les deux services partagent la même base : une demande faite sur le site arrive dans l'application de gestion.
 */
const MODE = process.env.APP_MODE === 'gestion' || process.env.APP_MODE === 'client' ? process.env.APP_MODE : 'complet';
app.use('/api/vitrine', vitrine); // contenu public de la vitrine (et médias des publications)
if (MODE !== 'gestion') app.use('/api/espace', espace); // espace client : jeton client distinct
if (MODE !== 'client') {
  app.use('/api/auth', auth);
  app.use('/api', requireAuth);
  app.use('/api', cloisonner);
  app.use('/api', confidentialite);
  app.use('/api/dashboard', dashboard);
  app.use('/api/personnes', personnes);
  app.use('/api/presences', presences);
  app.use('/api/absences', absences);
  app.use('/api/stage', stage);
  app.use('/api/recrutement', recrutement);
  app.use('/api/bilan', bilan);
  app.use('/api/formations', formations);
  app.use('/api/entretiens', entretiens);
  app.use('/api/discipline', discipline);
  app.use('/api/demandes', demandes);
  app.use('/api/carrieres', carrieres);
  app.use('/api/integrations', integrations);
  app.use('/api/clients', clients);
  app.use('/api/prets', prets);
  app.use('/api/messages', messages);
  app.use('/api/branches', branches);
  app.use('/api/logistique', logistique);
  app.use('/api/energie', energie);
  app.use('/api/notifs-internes', notifsInternes);
  app.use('/api/rapports', rapports);
  app.use('/api/publications', publications);
  app.use('/api/site', site);
  app.use('/api/comptes', comptes);
  app.use('/api/moi', moi);
  app.use('/api/copilote', copilote);
  app.use('/api', misc);
}

// Déploiement en un seul service : si le front a été compilé (client/dist), l'API le sert aussi.
const clientDist = fileURLToPath(new URL('../../client/dist', import.meta.url));
if (existsSync(clientDist)) {
  app.use(express.static(clientDist, { maxAge: '1h', index: false }));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile('index.html', { root: clientDist }));
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    // Message rédigé en français dans le schéma (ex. « Indiquez le montant ») : on le montre tel quel ; sinon message générique
    const m = err.issues[0]?.message ?? '';
    const francais = m && !/^(Too|Invalid|Expected|Required|Number must|String must)/i.test(m);
    return res.status(400).json({ error: francais ? m : 'Données invalides', details: err.issues });
  }
  if ((err as { type?: string }).type === 'entity.too.large') return res.status(413).json({ error: 'Fichier trop lourd' });
  console.error(err);
  res.status(500).json({ error: 'Erreur serveur' });
});

const port = Number(process.env.PORT) || 4000;
// Rappels WhatsApp (rendez-vous, échéances) : au démarrage puis toutes les heures
const planification = () => planifier().catch((e) => console.error('Planification des messages :', e.message));
if (MODE !== 'client') { // une seule planification : celle de l'application de gestion
  setTimeout(planification, 5000);
  setInterval(planification, 60 * 60 * 1000);
}

app.listen(port, () => console.log(`API STYFER RH prête sur http://localhost:${port} (date du jour : ${today()})`));
