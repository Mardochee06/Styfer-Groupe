/**
 * Demandes des clients (espace client, étape 2), classées par branche :
 * prise en charge → confirmation avec rendez-vous en agence (et montant) → terminée, ou annulée avec motif.
 */
import clsx from 'clsx';
import { CalendarCheck, Handshake, MessageCircle, Phone, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate, fmtFCFA } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type D = Record<string, any>;
export const BRANCHES_CLIENT: Record<string, string> = { IMMOBILIER: 'Immobilier', AUTO: 'Auto', ENERGIE: 'Énergie', SERVICE: 'Service', ONLINE: 'Online', FINANCE: 'Finance' };
export const TYPES_CLIENT: Record<string, string> = { VISITE: 'Visite', RESERVATION: 'Réservation', LOCATION: 'Location', ESSAI: 'Essai', DEVIS: 'Devis', COMMANDE: 'Commande', RENDEZ_VOUS: 'Rendez-vous' };
export const STATUT_CLIENT: Record<string, [string, () => string]> = {
  NOUVELLE: ['Nouvelle', () => C.amber], EN_COURS: ['En cours', () => C.accent], CONFIRMEE: ['Confirmée', () => C.green], TERMINEE: ['Terminée', () => C.slate], ANNULEE: ['Annulée', () => C.red],
};
const VUES = [['ACTIVES', 'À traiter'], ['CONFIRMEE', 'Confirmées'], ['CLOSES', 'Closes']] as const;

export default function DemandesClients() {
  const { user } = useAuth();
  const { data, reload } = useApi<{ today: string; demandes: D[]; clients: number }>('/clients');
  const [vue, setVue] = useState<(typeof VUES)[number][0]>('ACTIVES');
  const [branche, setBranche] = useState('TOUTES');
  const [sel, setSel] = useState<number | null>(null);
  if (!data) return <Loader />;
  const ecrit = user?.role !== 'DAF';
  const liste = data.demandes.filter((d) => (branche === 'TOUTES' || d.branche === branche)
    && (vue === 'ACTIVES' ? ['NOUVELLE', 'EN_COURS'].includes(d.statut) : vue === 'CONFIRMEE' ? d.statut === 'CONFIRMEE' : ['TERMINEE', 'ANNULEE'].includes(d.statut)));
  const n = (v: string) => data.demandes.filter((d) => v === 'ACTIVES' ? ['NOUVELLE', 'EN_COURS'].includes(d.statut) : v === 'CONFIRMEE' ? d.statut === 'CONFIRMEE' : ['TERMINEE', 'ANNULEE'].includes(d.statut)).length;
  const d = data.demandes.find((x) => x.id === sel);
  return (
    <div>
      <PageHeader title="Demandes clients" subtitle={`Reçues depuis l'espace client · ${data.clients} compte${data.clients > 1 ? 's' : ''} client${data.clients > 1 ? 's' : ''}`} />
      <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {VUES.map(([k, l]) => <button key={k} onClick={() => setVue(k)} className={clsx('shrink-0 rounded-full border px-4 py-1.5 text-sm transition', vue === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{l} <span className="text-slate-500">{n(k)}</span></button>)}
      </div>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {['TOUTES', ...Object.keys(BRANCHES_CLIENT)].map((b) => (
          <button key={b} onClick={() => setBranche(b)} className={clsx('flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition', branche === b ? 'border-white/25 bg-white/5 text-white' : 'border-white/10 text-slate-400')}>
            {b !== 'TOUTES' && <span className="h-2 w-2 rounded-full" style={{ background: C.branche(b) }} />}{b === 'TOUTES' ? 'Toutes les branches' : BRANCHES_CLIENT[b]}
          </button>
        ))}
      </div>
      {liste.length === 0 ? <Empty>Aucune demande dans cette vue.</Empty> : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {liste.map((x) => (
            <button key={x.id} onClick={() => setSel(x.id)} className="glass block w-full p-4 text-left transition hover:bg-white/[.04]">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: C.branche(x.branche) }} />
                <span>{BRANCHES_CLIENT[x.branche]} · {TYPES_CLIENT[x.type]}</span>
                <span className="ml-auto shrink-0"><Badge color={STATUT_CLIENT[x.statut][1]()}>{STATUT_CLIENT[x.statut][0]}</Badge></span>
              </div>
              <div className="mt-1.5 truncate font-semibold text-white">{x.objet}</div>
              <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-400">
                <span>{x.client_nom}</span><span>{fmtDate(x.date_demande)}</span>
                {x.rdv_le && x.statut === 'CONFIRMEE' && <span className="text-slate-300">RDV {fmtDate(x.rdv_le)} · {x.rdv_heure}</span>}
                {x.montant_estime ? <span>{fmtFCFA(x.montant_confirme ?? x.montant_estime)}</span> : null}
              </div>
            </button>
          ))}
        </div>
      )}
      {d && <Fiche d={d} ecrit={ecrit} today={data.today} onClose={() => setSel(null)} onDone={reload} />}
    </div>
  );
}

function Fiche({ d, ecrit, today, onClose, onDone }: { d: D; ecrit: boolean; today: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<'' | 'confirmer' | 'annuler'>('');
  const [f, setF] = useState({ rdv_le: d.rdv_le ?? '', rdv_heure: d.rdv_heure ?? '10:00', montant: String(d.montant_confirme ?? d.montant_estime ?? ''), message: d.message_staff ?? '', motif: '' });
  const [busy, setBusy] = useState(false);
  const agir = async (action: string, body: object = {}, ok = 'Demande mise à jour') => {
    setBusy(true);
    try { await api(`/clients/demandes/${d.id}/${action}`, { method: 'POST', body }); toast(ok); setMode(''); onDone(); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  const tel = d.client_tel.replace(/\D/g, '');
  const ouverte = !['TERMINEE', 'ANNULEE'].includes(d.statut);
  return (
    <Modal open onClose={onClose} title={d.ref}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="h-2 w-2 rounded-full" style={{ background: C.branche(d.branche) }} />{BRANCHES_CLIENT[d.branche]} · {TYPES_CLIENT[d.type]} · reçue le {fmtDate(d.date_demande)}
          <Badge color={STATUT_CLIENT[d.statut][1]()}>{STATUT_CLIENT[d.statut][0]}</Badge>
        </div>
        <div className="font-display text-lg font-semibold text-white">{d.objet}</div>
        <div className="rounded-2xl border border-white/10 p-3.5">
          <div className="font-medium text-white">{d.client_nom}</div>
          <div className="text-sm text-slate-400">{d.client_tel}{d.client_bloque && <span className="ml-2" style={{ color: C.red }}>· compte bloqué</span>}</div>
          <div className="mt-2 flex gap-2">
            <a href={`tel:+${tel}`} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300"><Phone className="h-3.5 w-3.5" />Appeler</a>
            <a href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>
            {d.client_bloque && ecrit && <button disabled={busy} onClick={() => agir('debloquer', {}, 'Compte débloqué')} className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300">Débloquer</button>}
          </div>
        </div>
        <div className="whitespace-pre-line rounded-2xl bg-white/[.03] p-3.5 text-sm text-slate-300">{d.details}</div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          {d.date_souhaitee && <div><div className="text-xs text-slate-500">Date souhaitée</div><div className="text-white">{fmtDate(d.date_souhaitee)}</div></div>}
          {d.montant_estime != null && <div><div className="text-xs text-slate-500">Montant estimé</div><div className="text-white">{fmtFCFA(d.montant_estime)}</div></div>}
          {d.pris_par && <div><div className="text-xs text-slate-500">Suivie par</div><div className="text-white">{d.pris_par}</div></div>}
          {d.rdv_le && <div><div className="text-xs text-slate-500">Rendez-vous en agence</div><div className="text-white">{fmtDate(d.rdv_le)} · {d.rdv_heure}</div></div>}
          {d.montant_confirme != null && <div><div className="text-xs text-slate-500">Montant confirmé</div><div className="text-white">{fmtFCFA(d.montant_confirme)}</div></div>}
          {d.branche === 'ONLINE' && d.montant_confirme != null && <div><div className="text-xs text-slate-500">Paiement</div><div className="flex items-center gap-1 text-white">{d.paye_le ? <><Smartphone className="h-3.5 w-3.5" style={{ color: C.green }} />{d.paiement_operateur} · {fmtDate(d.paye_le)}</> : 'En attente'}</div></div>}
        </div>
        {d.paiement_ref && <p className="text-xs text-slate-500">Réf. paiement (simulation) : <span className="font-mono">{d.paiement_ref}</span></p>}
        {d.message_staff && <div><div className="text-xs text-slate-500">Message envoyé au client</div><p className="text-sm text-slate-300">{d.message_staff}</p></div>}
        {d.statut === 'ANNULEE' && <p className="text-sm" style={{ color: C.red }}>Annulée par {d.annule_par === 'CLIENT' ? 'le client' : 'STYFER'} : {d.motif_annulation}</p>}

        {ecrit && ouverte && mode === '' && (
          <div className="flex flex-wrap gap-2 border-t border-white/10 pt-4">
            {d.statut === 'NOUVELLE' && <Button disabled={busy} onClick={() => agir('prendre', {}, 'Demande prise en charge')}><Handshake className="h-4 w-4" />Prendre en charge</Button>}
            <Button variant={d.statut === 'NOUVELLE' ? 'secondary' : 'primary'} disabled={busy} onClick={() => setMode('confirmer')}><CalendarCheck className="h-4 w-4" />{d.statut === 'CONFIRMEE' ? 'Modifier le rendez-vous' : 'Confirmer'}</Button>
            {d.statut === 'CONFIRMEE' && <Button variant="secondary" disabled={busy || (d.branche === 'ONLINE' && !d.paye_le)} onClick={() => agir('terminer', {}, 'Demande terminée')}>Terminer</Button>}
            <Button variant="ghost" disabled={busy} onClick={() => setMode('annuler')}>Annuler</Button>
          </div>
        )}
        {mode === 'confirmer' && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Rendez-vous en agence</label><input type="date" min={today} className="input" value={f.rdv_le} onChange={(e) => setF({ ...f, rdv_le: e.target.value })} /></div>
              <div><label className="label">Heure</label><input type="time" className="input" value={f.rdv_heure} onChange={(e) => setF({ ...f, rdv_heure: e.target.value })} /></div>
            </div>
            <div><label className="label">Montant confirmé (FCFA){d.branche === 'ONLINE' ? ' · payable en ligne' : ' · réglé en agence'}</label><input inputMode="numeric" className="input" value={f.montant} onChange={(e) => setF({ ...f, montant: e.target.value.replace(/\D/g, '') })} /></div>
            <div><label className="label">Message au client</label><textarea rows={3} className="input" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Disponibilité confirmée, pièces à apporter…" /></div>
            <div className="flex gap-2"><Button disabled={busy} onClick={() => agir('confirmer', { rdv_le: f.rdv_le, rdv_heure: f.rdv_heure, montant_confirme: f.montant ? Number(f.montant) : null, message_staff: f.message }, 'Demande confirmée')}>Enregistrer</Button><Button variant="ghost" onClick={() => setMode('')}>Retour</Button></div>
          </div>
        )}
        {mode === 'annuler' && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div><label className="label">Motif (visible par le client)</label><textarea rows={2} className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} placeholder="Bien déjà réservé à ces dates…" /></div>
            <div className="flex gap-2"><Button variant="danger" disabled={busy} onClick={() => agir('annuler', { motif: f.motif }, 'Demande annulée')}>Annuler la demande</Button><Button variant="ghost" onClick={() => setMode('')}>Retour</Button></div>
          </div>
        )}
      </div>
    </Modal>
  );
}
