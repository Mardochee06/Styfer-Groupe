/**
 * « Mon espace » du client : connexion (téléphone + code), suivi des demandes, rendez-vous en agence,
 * annulation et paiement Mobile Money SIMULÉ des commandes Online confirmées.
 */
import clsx from 'clsx';
import { CalendarCheck, CheckCircle2, LogOut, Smartphone, UserRound, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Modal, MotDePasse } from '../components/ui';
import { C } from '../lib/theme';
import { fcfa } from './data';
import { acceder, ecrireSession, espace } from './espace';
import { MesCommandesEnergie } from './Energie';
import { MesPrets } from './Pret';
import { NoteAgence, Titre, useSession } from './ui';

type D = Record<string, any>;
const BR: Record<string, string> = { IMMOBILIER: 'Immobilier', AUTO: 'Auto', ENERGIE: 'Énergie', SERVICE: 'Service', ONLINE: 'Online', FINANCE: 'Finance' };
const TY: Record<string, string> = { VISITE: 'Visite', RESERVATION: 'Réservation', LOCATION: 'Location', ESSAI: 'Essai', DEVIS: 'Devis', COMMANDE: 'Commande', RENDEZ_VOUS: 'Rendez-vous' };
const ST: Record<string, [string, () => string, string]> = {
  NOUVELLE: ['Envoyée', () => C.amber, 'Un conseiller va prendre votre demande en charge.'],
  EN_COURS: ['En cours', () => C.accent, 'Un conseiller étudie votre demande.'],
  CONFIRMEE: ['Confirmée', () => C.green, ''],
  TERMINEE: ['Terminée', () => C.slate, 'Merci de votre confiance.'],
  ANNULEE: ['Annulée', () => C.red, ''],
};
const date = (s?: string) => (s ? s.split('-').reverse().join('/') : '');

export default function MonEspace() {
  const session = useSession();
  return session ? <Suivi /> : <Connexion />;
}

function Connexion() {
  const [f, setF] = useState({ nom: '', tel: '', code: '' });
  const [nouveau, setNouveau] = useState(false);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setErr(''); setBusy(true);
    try { await acceder(f.nom.trim(), f.tel, f.code); }
    catch (e) { const m = (e as Error).message; if (m.includes('créer votre espace')) setNouveau(true); setErr(m); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-md">
      <Titre surtitre="Mon espace" titre="Suivez vos demandes">Réservations, visites, devis, commandes et rendez-vous : tout au même endroit.</Titre>
      <div className="glass space-y-3 !p-5">
        <div><label className="label">Téléphone</label><input className="input" inputMode="tel" autoComplete="tel" value={f.tel} onChange={(e) => setF({ ...f, tel: e.target.value })} placeholder="06 123 45 67" /></div>
        <div><label className="label">Code personnel</label><MotDePasse className="tracking-[0.5em]" inputMode="numeric" maxLength={4} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="••••" /></div>
        {nouveau && <div><label className="label">Votre nom (création de l'espace)</label><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} placeholder="Prénom et nom" /></div>}
        {err && <p className="text-sm" style={{ color: C.red }}>{err}</p>}
        <button disabled={busy || f.code.length !== 4 || f.tel.replace(/\D/g, '').length < 9} onClick={go} className="w-full rounded-full bg-accent-500 px-5 py-3 text-sm font-semibold text-on-accent transition hover:bg-accent-600 disabled:opacity-40">{nouveau ? 'Créer mon espace' : 'Se connecter'}</button>
        {!nouveau && <button onClick={() => setNouveau(true)} className="w-full text-center text-xs text-slate-400 hover:text-white">Première visite ? Créez votre espace</button>}
      </div>
      <p className="mt-4 text-center text-xs text-slate-500">Code oublié ou compte bloqué ? Passez à l'agence : un conseiller vous aide après vérification de votre identité.</p>
    </div>
  );
}

function Suivi() {
  const [data, setData] = useState<{ today: string; client: { nom: string; telephone: string }; demandes: D[]; prets: D[]; energie: D[] } | null>(null);
  const [err, setErr] = useState('');
  const [payer, setPayer] = useState<D | null>(null);
  const charger = useCallback(() => Promise.all([espace('/demandes'), espace('/prets'), espace('/energie')]).then(([d, p, en]) => setData({ ...d, prets: p.prets, energie: en.commandes })).catch((e) => setErr(e.message)), []);
  useEffect(() => { charger(); }, [charger]);
  const annuler = async (d: D) => {
    if (!confirm(`Annuler la demande ${d.ref} ?`)) return;
    try { await espace(`/demandes/${d.id}/annuler`, { method: 'POST', body: {} }); charger(); } catch (e) { alert((e as Error).message); }
  };
  const annulerPret = async (p: D) => {
    if (!confirm(`Annuler la demande de prêt ${p.ref} ?`)) return;
    try { await espace(`/prets/${p.id}/annuler`, { method: 'POST', body: {} }); charger(); } catch (e) { alert((e as Error).message); }
  };
  const annulerEnergie = async (c: D) => {
    if (!confirm(`Annuler la commande ${c.ref} ?`)) return;
    try { await espace(`/energie/${c.id}/annuler`, { method: 'POST', body: {} }); charger(); } catch (e) { alert((e as Error).message); }
  };
  if (err) return <p className="text-slate-400">{err}</p>;
  if (!data) return <div className="h-40 animate-pulse rounded-3xl bg-white/5" />;
  const actives = data.demandes.filter((d) => !['TERMINEE', 'ANNULEE'].includes(d.statut));
  const closes = data.demandes.filter((d) => ['TERMINEE', 'ANNULEE'].includes(d.statut));
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-start gap-3">
        <div className="min-w-0 flex-1"><Titre surtitre="Mon espace" titre={`Bonjour ${data.client.nom.split(' ')[0]}`} /></div>
        <button onClick={() => ecrireSession(null)} className="mt-1 flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-400 hover:text-white"><LogOut className="h-3.5 w-3.5" />Déconnexion</button>
      </div>
      <MesCommandesEnergie commandes={data.energie} onAnnuler={annulerEnergie} />
      <MesPrets prets={data.prets} today={data.today} onAnnuler={annulerPret} />
      {data.demandes.length === 0 && data.prets.length === 0 && data.energie.length === 0 && (
        <div className="glass !p-6 text-center">
          <UserRound className="mx-auto h-8 w-8 text-accent-400" />
          <p className="mt-2 text-sm text-slate-400">Aucune demande pour l'instant.</p>
          <Link to="/client" className="mt-3 inline-block rounded-full bg-accent-500 px-5 py-2.5 text-sm font-semibold text-on-accent">Découvrir nos services</Link>
        </div>
      )}
      <div className="space-y-3">{actives.map((d) => <Carte key={d.id} d={d} onAnnuler={() => annuler(d)} onPayer={() => setPayer(d)} />)}</div>
      {closes.length > 0 && <>
        <h2 className="mb-3 mt-8 font-display text-lg font-semibold text-white">Historique</h2>
        <div className="space-y-3">{closes.map((d) => <Carte key={d.id} d={d} />)}</div>
      </>}
      <div className="mt-6"><NoteAgence>Paiements (hors Online), signatures et remises des clés se font en agence, au rendez-vous confirmé par votre conseiller.</NoteAgence></div>
      {payer && <Paiement d={payer} onClose={() => setPayer(null)} onDone={() => { setPayer(null); charger(); }} />}
    </div>
  );
}

function Carte({ d, onAnnuler, onPayer }: { d: D; onAnnuler?: () => void; onPayer?: () => void }) {
  const [lib, col, aide] = ST[d.statut];
  const aPayer = d.branche === 'ONLINE' && d.statut === 'CONFIRMEE' && d.montant_confirme && !d.paye_le;
  return (
    <div className="glass !p-4">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: C.branche(d.branche) }} />
        <span className="truncate">{BR[d.branche]} · {TY[d.type]} · {date(d.date_demande)}</span>
        <span className="ml-auto shrink-0"><Badge color={col()}>{lib}</Badge></span>
      </div>
      <div className="mt-1.5 font-semibold text-white">{d.objet}</div>
      <div className="font-mono text-[11px] text-slate-500">{d.ref}</div>
      {d.statut === 'CONFIRMEE' && d.rdv_le && (
        <div className="mt-3 flex gap-3 rounded-2xl border p-3 text-sm" style={{ borderColor: `${C.green}55` }}>
          <CalendarCheck className="h-5 w-5 shrink-0" style={{ color: C.green }} />
          <div className="min-w-0"><div className="font-medium text-white">Rendez-vous en agence le {date(d.rdv_le)} à {d.rdv_heure.replace(':', ' h ')}</div>{d.message_staff && <p className="mt-0.5 text-slate-400">{d.message_staff}</p>}</div>
        </div>
      )}
      {aide && <p className="mt-2 text-sm text-slate-400">{aide}</p>}
      {d.statut === 'ANNULEE' && <p className="mt-2 text-sm text-slate-400">{d.annule_par === 'CLIENT' ? 'Vous avez annulé cette demande.' : `Motif : ${d.motif_annulation}`}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {(d.montant_confirme ?? d.montant_estime) != null && <span className="text-slate-400">{d.montant_confirme != null ? 'Montant' : 'Estimé'} : <span className="font-semibold text-white">{fcfa(d.montant_confirme ?? d.montant_estime)}</span></span>}
        {d.paye_le && <span className="flex items-center gap-1" style={{ color: C.green }}><CheckCircle2 className="h-4 w-4" />Payé le {date(d.paye_le)}</span>}
      </div>
      {(aPayer || (onAnnuler && !d.paye_le)) && (
        <div className="mt-3 flex gap-2">
          {aPayer && <button onClick={onPayer} className="flex items-center gap-1.5 rounded-full bg-accent-500 px-4 py-2 text-sm font-semibold text-on-accent"><Smartphone className="h-4 w-4" />Payer {fcfa(d.montant_confirme)}</button>}
          {onAnnuler && !d.paye_le && <button onClick={onAnnuler} className="flex items-center gap-1 rounded-full border border-white/10 px-4 py-2 text-sm text-slate-400 hover:text-white"><X className="h-4 w-4" />Annuler</button>}
        </div>
      )}
    </div>
  );
}

/** Paiement Mobile Money : SIMULATION pour la démonstration, aucun débit réel. */
function Paiement({ d, onClose, onDone }: { d: D; onClose: () => void; onDone: () => void }) {
  const [op, setOp] = useState<'MTN' | 'AIRTEL'>('MTN');
  const [etape, setEtape] = useState<'choix' | 'attente' | 'ok'>('choix');
  const [err, setErr] = useState(''); const [ref, setRef] = useState('');
  const go = async () => {
    setErr(''); setEtape('attente');
    await new Promise((r) => setTimeout(r, 1800)); // le temps de « valider sur le téléphone »
    try { const r = await espace<{ ref: string }>(`/demandes/${d.id}/payer`, { method: 'POST', body: { operateur: op } }); setRef(r.ref); setEtape('ok'); }
    catch (e) { setErr((e as Error).message); setEtape('choix'); }
  };
  return (
    <Modal open onClose={etape === 'ok' ? onDone : onClose} title="Paiement Mobile Money">
      {etape === 'ok' ? (
        <div className="py-4 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10" style={{ color: C.green }} />
          <div className="mt-2 font-display text-xl font-semibold text-white">Paiement reçu</div>
          <div className="font-mono text-xs text-slate-400">{ref}</div>
          <button onClick={onDone} className="mt-4 rounded-full bg-accent-500 px-6 py-2.5 text-sm font-semibold text-on-accent">Terminer</button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-baseline justify-between rounded-2xl border border-white/10 p-4"><span className="text-sm text-slate-400">{d.objet}</span><span className="shrink-0 pl-3 font-display text-2xl font-bold text-white">{fcfa(d.montant_confirme)}</span></div>
          <div className="grid grid-cols-2 gap-2">
            {([['MTN', 'MTN MoMo'], ['AIRTEL', 'Airtel Money']] as const).map(([k, l]) => (
              <button key={k} disabled={etape === 'attente'} onClick={() => setOp(k)} className={clsx('rounded-xl border px-3 py-3 text-sm font-medium transition', op === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{l}</button>
            ))}
          </div>
          {etape === 'attente'
            ? <p className="animate-pulse text-center text-sm text-slate-300">Validez le paiement sur votre téléphone…</p>
            : <button onClick={go} className="w-full rounded-full bg-accent-500 px-5 py-3 text-sm font-semibold text-on-accent">Payer</button>}
          {err && <p className="text-center text-sm" style={{ color: C.red }}>{err}</p>}
          <p className="text-center text-xs text-slate-500">Démonstration : paiement simulé, aucun débit réel.</p>
        </div>
      )}
    </Modal>
  );
}
