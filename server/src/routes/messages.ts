/**
 * Messages WhatsApp aux clients (page « Messages clients ») : liste, envoi manuel en un geste
 * (lien wa.me pré-rempli, puis marqué envoyé), message ignoré, nouvel essai par l'API.
 */
import { Router } from 'express';
import { journal, one, q, today } from '../db.js';
import { apiConfiguree, envoyerApi, planifier } from '../notifications.js';

const r = Router();
const SELECT = `SELECT n.id, n.type, n.ref, n.lien, n.message, n.cree_le::text cree_le, n.statut, n.canal, n.envoye_le, n.envoye_par, n.erreur,
  c.nom client_nom, c.telephone client_tel FROM notifications n JOIN clients c ON c.id = n.client_id`;

r.get('/', async (_req, res) => {
  await planifier(); // rattrape les rappels du jour même si le serveur était en veille
  res.json({
    today: today(), api: apiConfiguree(),
    messages: await q(`${SELECT} ORDER BY (n.statut IN ('A_ENVOYER','ECHEC')) DESC, n.id DESC LIMIT 300`),
  });
});

r.post('/:id/:action', async (req, res) => {
  const n = await one(`${SELECT} WHERE n.id = $1`, [req.params.id]);
  if (!n) return res.status(404).json({ error: 'Message introuvable' });
  const qui = req.user.nom;
  switch (req.params.action) {
    case 'envoyee':
      if (n.statut === 'ENVOYEE') return res.json({ ok: true });
      await q(`UPDATE notifications SET statut = 'ENVOYEE', canal = 'MANUEL', envoye_le = now(), envoye_par = $2, erreur = NULL WHERE id = $1`, [n.id, qui]);
      break;
    case 'ignorer':
      if (n.statut === 'ENVOYEE') return res.status(409).json({ error: 'Message déjà envoyé' });
      await q(`UPDATE notifications SET statut = 'IGNOREE', envoye_par = $2 WHERE id = $1`, [n.id, qui]);
      await journal('Clients', `Message WhatsApp ignoré (${n.ref ?? n.type}) pour ${n.client_nom}`, qui);
      break;
    case 'renvoyer':
      if (!apiConfiguree()) return res.status(409).json({ error: 'Envoi automatique non configuré : utilisez le bouton WhatsApp' });
      try { await envoyerApi(n.id); } catch (e) { return res.status(502).json({ error: `WhatsApp a refusé l'envoi : ${(e as Error).message}` }); }
      break;
    default: return res.status(404).json({ error: 'Action inconnue' });
  }
  res.json(await one(`${SELECT} WHERE n.id = $1`, [n.id]));
});

export default r;
