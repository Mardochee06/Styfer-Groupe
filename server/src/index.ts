import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import { requireAuth } from './auth.js';
import { pool, today } from './db.js';
import absences from './routes/absences.js';
import auth from './routes/auth.js';
import dashboard from './routes/dashboard.js';
import misc from './routes/misc.js';
import personnes from './routes/personnes.js';
import presences from './routes/presences.js';
import stage from './routes/stage.js';

const app = express();
const origins = (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim());
app.use(cors({ origin: origins }));
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, today: today() });
});
app.use('/api/auth', auth);
app.use('/api', requireAuth);
app.use('/api/dashboard', dashboard);
app.use('/api/personnes', personnes);
app.use('/api/presences', presences);
app.use('/api/absences', absences);
app.use('/api/stage', stage);
app.use('/api', misc);

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) return res.status(400).json({ error: 'Données invalides', details: err.issues });
  console.error(err);
  res.status(500).json({ error: 'Erreur serveur' });
});

const port = Number(process.env.PORT) || 4000;
app.listen(port, () => console.log(`API STYFER RH prête sur http://localhost:${port} (date du jour : ${today()})`));
