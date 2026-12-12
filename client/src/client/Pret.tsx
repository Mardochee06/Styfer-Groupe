/**
 * STYFER Finance côté client : demande de prêt guidée (projet, situation, compte) et suivi du dossier
 * dans « Mon espace » (étapes, rendez-vous en agence, échéancier). Signature et décaissement en agence.
 */
import clsx from 'clsx';
import { CalendarCheck, Check, CheckCircle2, ChevronDown, Landmark, Send, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Modal } from '../components/ui';
import { C } from '../lib/theme';
import { fcfa, simulerPret } from './data';
import { useReglages } from './vitrine';
import { acceder, espace } from './espace';
import { ChampsContact, NoteAgence, useContact } from './ui';

const date = (s?: string | null) => (s ? s.split('-').reverse().join('/') : '');
const nombre = (v: string) => (v === '' ? 0 : Number(v.replace(/\D/g, '')));
const millier = (n: number) => (n ? n.toLocaleString('fr-FR') : '');

export function DemandePret({ montant, duree, onClose }: { montant: number; duree: number; onClose: () => void }) {
  const c = useContact();
  const [etape, setEtape] = useState(1);
  const [f, setF] = useState({ projet: '', activite: '', employeur: '', revenus: 0, charges: 0 });
  const [ref, setRef] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const { pret: PRET } = useReglages();
  const s = simulerPret(montant, duree, PRET);
  const disponible = f.revenus - f.charges;
  const taux = disponible > 0 ? s.mensualite / disponible : 1;
  const envoyer = async () => {
    setErr(''); setBusy(true);
    try {
      if (!c.session) await acceder(c.saisie.nom.trim(), c.saisie.tel, c.saisie.code);
      const r = await espace<{ ref: string }>('/prets', { method: 'POST', body: { montant, duree, ...f, employeur: f.employeur || null } });
      setRef(r.ref);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={ref ? 'Demande envoyée' : `Demande de prêt · étape ${etape} / 3`}>
      {ref ? (
        <div className="py-2 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10" style={{ color: C.green }} />
          <div className="mt-2 font-mono text-xs text-slate-400">{ref}</div>
          <p className="mt-2 text-sm text-slate-300">Un conseiller vous appelle pour fixer le rendez-vous d'étude en agence. Apportez les originaux des pièces demandées.</p>
          <Link to="/client/espace" className="mt-4 inline-flex rounded-full bg-accent-500 px-6 py-3 text-sm font-semibold text-on-accent">Suivre mon dossier</Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-1">{[1, 2, 3].map((i) => <span key={i} className={clsx('h-1.5 flex-1 rounded-full', i <= etape ? 'bg-accent-400' : 'bg-white/10')} />)}</div>
          <div className="flex items-baseline justify-between rounded-2xl border border-white/10 p-4">
            <div><div className="text-xs text-slate-500">Montant · durée</div><div className="font-semibold text-white">{fcfa(montant)} · {duree} mois</div></div>
            <div className="text-right"><div className="text-xs text-slate-500">Mensualité estimée</div><div className="font-display text-xl font-bold text-white">{fcfa(s.mensualite)}</div></div>
          </div>

          {etape === 1 && <>
            <div><label className="label">Votre projet</label><textarea rows={3} className="input" value={f.projet} onChange={(e) => setF({ ...f, projet: e.target.value })} placeholder="Ex. achat de marchandises pour ma boutique au marché Total, travaux de ma maison…" /></div>
            <button disabled={f.projet.trim().length < 10} onClick={() => setEtape(2)} className="w-full rounded-full bg-accent-500 py-3 text-sm font-semibold text-on-accent disabled:opacity-40">Continuer</button>
          </>}

          {etape === 2 && <>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2 sm:col-span-1"><label className="label">Activité</label><input className="input" value={f.activite} onChange={(e) => setF({ ...f, activite: e.target.value })} placeholder="Commerçante, salarié, artisan…" /></div>
              <div className="col-span-2 sm:col-span-1"><label className="label">Employeur ou commerce</label><input className="input" value={f.employeur} onChange={(e) => setF({ ...f, employeur: e.target.value })} placeholder="facultatif" /></div>
              <div><label className="label">Revenus / mois</label><input inputMode="numeric" className="input" value={millier(f.revenus)} onChange={(e) => setF({ ...f, revenus: nombre(e.target.value) })} placeholder="FCFA" /></div>
              <div><label className="label">Charges / mois</label><input inputMode="numeric" className="input" value={millier(f.charges)} onChange={(e) => setF({ ...f, charges: nombre(e.target.value) })} placeholder="loyer, crédits…" /></div>
            </div>
            {f.revenus > 0 && (
              <div className="rounded-2xl border p-3 text-sm" style={{ borderColor: `${taux <= PRET.tauxEndettement ? C.green : C.amber}66` }}>
                <span className="font-medium text-white">La mensualité représente {Math.round(taux * 100)} % de votre reste à vivre.</span>
                <span className="text-slate-400"> {taux <= PRET.tauxEndettement ? 'C’est raisonnable.' : 'C’est élevé : un montant plus faible ou une durée plus longue facilitera l’accord.'}</span>
              </div>
            )}
            <div className="flex gap-2">
              <button onClick={() => setEtape(1)} className="rounded-full border border-white/10 px-5 py-3 text-sm text-slate-300">Retour</button>
              <button disabled={f.activite.trim().length < 2 || !f.revenus} onClick={() => setEtape(3)} className="flex-1 rounded-full bg-accent-500 py-3 text-sm font-semibold text-on-accent disabled:opacity-40">Continuer</button>
            </div>
          </>}

          {etape === 3 && <>
            <div>
              <div className="mb-1.5 text-sm font-medium text-white">À apporter au rendez-vous d'étude</div>
              <ul className="space-y-1 text-sm text-slate-300">{['Pièce d’identité en cours de validité', 'Justificatif de domicile', 'Justificatif de revenus (bulletins, relevés, activité)', 'Devis ou description du projet'].map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-400" />{t}</li>)}</ul>
            </div>
            <ChampsContact {...c} />
            {err && <p className="text-center text-sm" style={{ color: C.red }}>{err}</p>}
            <div className="flex gap-2">
              <button onClick={() => setEtape(2)} className="rounded-full border border-white/10 px-5 py-3 text-sm text-slate-300">Retour</button>
              <button disabled={!c.ok || busy} onClick={envoyer} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-accent-500 py-3 text-sm font-semibold text-on-accent disabled:opacity-40"><Send className="h-4 w-4" />{busy ? 'Envoi…' : 'Envoyer ma demande'}</button>
            </div>
            <NoteAgence>La demande n'engage à rien. Le contrat est signé et les fonds remis uniquement en agence, après accord.</NoteAgence>
          </>}
        </div>
      )}
    </Modal>
  );
}

type P = Record<string, any>;
const ETAPES: [string, string][] = [['DEMANDE', 'Demande'], ['ETUDE', 'Étude'], ['A_DECIDER', 'Décision'], ['ACCORDE', 'Signature'], ['EN_COURS', 'Remboursement']];
const RANG: Record<string, number> = { DEMANDE: 0, ETUDE: 1, A_DECIDER: 2, ACCORDE: 3, EN_COURS: 4, SOLDE: 5 };
const LIB: Record<string, [string, () => string]> = {
  DEMANDE: ['Envoyée', () => C.amber], ETUDE: ['Étude', () => C.accent], A_DECIDER: ['En décision', () => C.accent], ACCORDE: ['Accordé', () => C.green],
  EN_COURS: ['En cours', () => C.green], SOLDE: ['Soldé', () => C.slate], REFUSE: ['Refusé', () => C.red], ANNULE: ['Annulé', () => C.slate],
};
const AIDE: Record<string, string> = {
  DEMANDE: 'Un conseiller vous appelle pour fixer le rendez-vous d’étude.',
  A_DECIDER: 'Votre dossier est complet ; la direction Finances décide sous quelques jours.',
  SOLDE: 'Prêt entièrement remboursé. Merci de votre confiance.',
};

export function MesPrets({ prets, today, onAnnuler }: { prets: P[]; today: string; onAnnuler: (p: P) => void }) {
  if (!prets.length) return null;
  return (
    <section className="mb-8">
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-white"><Landmark className="h-5 w-5" style={{ color: C.branche('FINANCE') }} />Mes prêts</h2>
      <div className="space-y-3">{prets.map((p) => <CartePret key={p.id} p={p} today={today} onAnnuler={() => onAnnuler(p)} />)}</div>
    </section>
  );
}

function CartePret({ p, today, onAnnuler }: { p: P; today: string; onAnnuler: () => void }) {
  const [ouvert, setOuvert] = useState(false);
  const [lib, col] = LIB[p.statut];
  const ech: P[] = p.echeances ?? [];
  const payees = ech.filter((e) => e.paye_le).length;
  const prochaine = ech.find((e) => !e.paye_le);
  const retard = ech.filter((e) => !e.paye_le && e.date_echeance < today).length;
  const restant = ech.filter((e) => !e.paye_le).reduce((t, e) => t + e.montant, 0);
  const clos = ['REFUSE', 'ANNULE'].includes(p.statut);
  return (
    <div className="glass !p-4">
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <span className="font-mono">{p.ref}</span><span>· {date(p.date_demande)}</span>
        <span className="ml-auto"><Badge color={col()}>{lib}</Badge></span>
      </div>
      <div className="mt-1 font-display text-xl font-bold text-white">{fcfa(p.montant)} <span className="text-sm font-medium text-slate-400">sur {p.duree} mois</span></div>
      <div className="text-sm text-slate-400">Mensualité {fcfa(p.mensualite)} · taux {(Number(p.taux_mensuel) * 100).toLocaleString('fr-FR')} %/mois · frais {fcfa(p.frais_dossier)}</div>
      {!clos && <div className="mt-3 flex gap-1">{ETAPES.map(([k], i) => <span key={k} className={clsx('h-1.5 flex-1 rounded-full', i <= RANG[p.statut] ? 'bg-accent-400' : 'bg-white/10')} />)}</div>}
      {!clos && <div className="mt-1 flex justify-between text-[10px] text-slate-500">{ETAPES.map(([k, l]) => <span key={k}>{l}</span>)}</div>}

      {(p.statut === 'ETUDE' || p.statut === 'ACCORDE') && p.rdv_le && (
        <div className="mt-3 flex gap-3 rounded-2xl border p-3 text-sm" style={{ borderColor: `${C.green}55` }}>
          <CalendarCheck className="h-5 w-5 shrink-0" style={{ color: C.green }} />
          <div><div className="font-medium text-white">{p.statut === 'ETUDE' ? 'Rendez-vous d’étude' : 'Signature du contrat'} en agence le {date(p.rdv_le)} à {String(p.rdv_heure).replace(':', ' h ')}</div>
            <p className="text-slate-400">{p.statut === 'ETUDE' ? 'Apportez les originaux : pièce d’identité, justificatifs de domicile et de revenus, description du projet.' : `Prêt accordé${p.motif ? ` : ${p.motif}` : ''}. Les fonds vous sont remis le jour de la signature.`}</p></div>
        </div>
      )}
      {AIDE[p.statut] && <p className="mt-2 text-sm text-slate-400">{AIDE[p.statut]}</p>}
      {clos && <p className="mt-2 text-sm text-slate-400">{p.annule_par === 'CLIENT' ? 'Vous avez annulé cette demande.' : p.motif}</p>}

      {p.statut === 'EN_COURS' && prochaine && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl border border-white/10 p-3"><div className="text-xs text-slate-500">Prochaine échéance</div><div className="font-semibold text-white">{fcfa(prochaine.montant)}</div><div className="text-xs" style={{ color: prochaine.date_echeance < today ? C.red : undefined }}>le {date(prochaine.date_echeance)}</div></div>
          <div className="rounded-xl border border-white/10 p-3"><div className="text-xs text-slate-500">Reste à rembourser</div><div className="font-semibold text-white">{fcfa(restant)}</div><div className="text-xs text-slate-500">{payees} / {ech.length} payées</div></div>
          {retard > 0 && <p className="col-span-2 text-sm" style={{ color: C.red }}>{retard} échéance{retard > 1 ? 's' : ''} en retard : passez à l'agence pour régulariser.</p>}
        </div>
      )}
      {ech.length > 0 && (
        <>
          <button onClick={() => setOuvert(!ouvert)} className="mt-3 flex items-center gap-1 text-sm text-slate-300">Échéancier <ChevronDown className={clsx('h-4 w-4 transition', ouvert && 'rotate-180')} /></button>
          {ouvert && (
            <div className="mt-2 divide-y divide-white/5 rounded-xl border border-white/10 text-sm">
              {ech.map((e) => (
                <div key={e.numero} className="flex items-center gap-2 px-3 py-2">
                  <span className="w-6 text-xs text-slate-500">{e.numero}</span>
                  <span className="flex-1 text-slate-300">{date(e.date_echeance)}</span>
                  <span className="whitespace-nowrap font-medium text-white">{fcfa(e.montant)}</span>
                  <span className="w-16 shrink-0 text-right text-xs" style={{ color: e.paye_le ? C.green : e.date_echeance < today ? C.red : C.slate }}>{e.paye_le ? 'Payée' : e.date_echeance < today ? 'En retard' : 'À venir'}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {['DEMANDE', 'ETUDE', 'A_DECIDER', 'ACCORDE'].includes(p.statut) && (
        <button onClick={onAnnuler} className="mt-3 flex items-center gap-1 rounded-full border border-white/10 px-4 py-2 text-sm text-slate-400 hover:text-white"><X className="h-4 w-4" />Annuler ma demande</button>
      )}
    </div>
  );
}
