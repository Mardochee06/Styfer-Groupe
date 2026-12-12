/**
 * STYFER Finance : dossiers de prêt des clients. Étude en agence (rendez-vous, pièces vues en original, avis),
 * décision du DG Finances & Logistique, contrat généré (.docx), signature et décaissement en agence, encaissement des échéances.
 */
import clsx from 'clsx';
import { CalendarCheck, Check, Download, Landmark, MessageCircle, Phone, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate, fmtFCFA } from '../lib/constants';
import { toDocx, type Bloc } from '../lib/documents';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type P = Record<string, any>;
type Params = { min: number; max: number; pas: number; durees: number[]; tauxMensuel: number; fraisDossier: number; tauxEndettement: number };
const pct = (x: number) => `${(Math.round(x * 10000) / 100).toLocaleString('fr-FR')} %`;
const LIB: Record<string, [string, () => string]> = {
  DEMANDE: ['Nouvelle demande', () => C.amber], ETUDE: ['En étude', () => C.accent], A_DECIDER: ['À décider', () => C.amber], ACCORDE: ['Accordé · à signer', () => C.green],
  EN_COURS: ['En remboursement', () => C.green], SOLDE: ['Soldé', () => C.slate], REFUSE: ['Refusé', () => C.red], ANNULE: ['Annulé', () => C.slate],
};
const PIECES: [string, string][] = [['identite', 'Pièce d’identité'], ['domicile', 'Justificatif de domicile'], ['revenus', 'Justificatif de revenus'], ['projet', 'Devis ou description du projet']];
const MODES: Record<string, string> = { ESPECES: 'Espèces', VIREMENT: 'Virement', MOBILE_MONEY: 'Mobile Money' };
const VUES = [['ACTIFS', 'À traiter'], ['EN_COURS', 'En remboursement'], ['CLOS', 'Clos']] as const;
const vue = (p: P) => ['DEMANDE', 'ETUDE', 'A_DECIDER', 'ACCORDE'].includes(p.statut) ? 'ACTIFS' : p.statut === 'EN_COURS' ? 'EN_COURS' : 'CLOS';
const retards = (p: P, t: string) => (p.echeances ?? []).filter((e: P) => !e.paye_le && e.date_echeance < t).length;

export default function Prets() {
  const { user } = useAuth();
  const { data, reload } = useApi<{ today: string; parametres: Params; parametresMaj: { maj_le: string; maj_par: string } | null; prets: P[] }>('/prets');
  const [conditions, setConditions] = useState(false);
  const [v, setV] = useState<(typeof VUES)[number][0]>('ACTIFS');
  const [sel, setSel] = useState<number | null>(null);
  if (!data) return <Loader />;
  const liste = data.prets.filter((p) => vue(p) === v);
  const encours = data.prets.filter((p) => p.statut === 'EN_COURS');
  const restant = encours.reduce((t, p) => t + p.echeances.filter((e: P) => !e.paye_le).reduce((s: number, e: P) => s + e.capital, 0), 0);
  const p = data.prets.find((x) => x.id === sel);
  return (
    <div>
      <PageHeader title="Prêts" subtitle="STYFER Finance · dossiers des clients, de la demande au remboursement" />
      <div className="glass mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 !p-4 text-sm">
        <span className="flex items-center gap-2 font-semibold text-white"><Landmark className="h-4 w-4 text-accent-400" />Conditions en vigueur</span>
        <span className="text-slate-300">Taux <span className="font-semibold text-white">{pct(data.parametres.tauxMensuel)}</span>/mois</span>
        <span className="text-slate-300">Frais <span className="font-semibold text-white">{pct(data.parametres.fraisDossier)}</span></span>
        <span className="text-slate-300">{fmtFCFA(data.parametres.min)} à {fmtFCFA(data.parametres.max)}</span>
        <span className="text-slate-300">{data.parametres.durees.join(', ')} mois</span>
        {data.parametresMaj && <span className="text-xs text-slate-500">modifiées le {fmtDate(data.parametresMaj.maj_le)} par {data.parametresMaj.maj_par}</span>}
        {user?.role === 'DAF' && <Button variant="secondary" className="ml-auto !py-1.5 text-xs" onClick={() => setConditions(true)}>Modifier</Button>}
      </div>
      {conditions && <Conditions p={data.parametres} onClose={() => setConditions(false)} onDone={() => { setConditions(false); reload(); }} />}
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Dossiers à traiter', data.prets.filter((x) => vue(x) === 'ACTIFS').length], ['Prêts en cours', encours.length], ['Capital restant dû', fmtFCFA(restant)], ['Échéances en retard', encours.reduce((t, x) => t + retards(x, data.today), 0)]].map(([l, n]) => (
          <div key={l as string} className="glass !p-4"><div className="text-xs text-slate-400">{l}</div><div className="mt-1 font-display text-xl font-bold text-white">{n}</div></div>
        ))}
      </div>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {VUES.map(([k, l]) => <button key={k} onClick={() => setV(k)} className={clsx('shrink-0 rounded-full border px-4 py-1.5 text-sm transition', v === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{l} <span className="text-slate-500">{data.prets.filter((x) => vue(x) === k).length}</span></button>)}
      </div>
      {liste.length === 0 ? <Empty>Aucun dossier dans cette vue.</Empty> : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {liste.map((x) => {
            const r = retards(x, data.today);
            return (
              <button key={x.id} onClick={() => setSel(x.id)} className="glass block w-full p-4 text-left transition hover:bg-white/[.04]">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Landmark className="h-3.5 w-3.5" style={{ color: C.branche('FINANCE') }} /><span className="font-mono">{x.ref}</span><span>· {fmtDate(x.date_demande)}</span>
                  <span className="ml-auto shrink-0"><Badge color={LIB[x.statut][1]()}>{LIB[x.statut][0]}</Badge></span>
                </div>
                <div className="mt-1.5 font-semibold text-white">{x.client_nom} · {fmtFCFA(x.montant)} sur {x.duree} mois</div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-400">
                  <span>Mensualité {fmtFCFA(x.mensualite)}</span>
                  {['ETUDE', 'ACCORDE'].includes(x.statut) && x.rdv_le && <span className="text-slate-300">RDV {fmtDate(x.rdv_le)} · {x.rdv_heure}</span>}
                  {x.statut === 'EN_COURS' && <span>{x.echeances.filter((e: P) => e.paye_le).length} / {x.duree} payées</span>}
                  {r > 0 && <span style={{ color: C.red }}>{r} en retard</span>}
                </div>
              </button>
            );
          })}
        </div>
      )}
      {p && <Dossier p={p} today={data.today} params={data.parametres} onClose={() => setSel(null)} onDone={reload} />}
    </div>
  );
}

async function contrat(p: P, today: string) {
  const ech: P[] = p.echeances?.length ? p.echeances : [];
  const blocs: Bloc[] = [
    { t: 'kv', rows: [['Prêteur', 'STYFER GROUPE · branche STYFER Finance, Brazzaville'], ['Emprunteur', `${p.client_nom} · ${p.client_tel}`], ['Activité', `${p.activite}${p.employeur ? ` · ${p.employeur}` : ''}`]] },
    { t: 'h', text: 'Article 1 · Objet' }, { t: 'p', text: `STYFER Finance consent à l’emprunteur, qui l’accepte, un prêt destiné au projet suivant : ${p.projet}` },
    { t: 'h', text: 'Article 2 · Conditions financières' },
    { t: 'kv', rows: [['Montant prêté', fmtFCFA(p.montant)], ['Durée', `${p.duree} mois`], ['Taux d’intérêt', `${(Number(p.taux_mensuel) * 100).toLocaleString('fr-FR')} % par mois`], ['Mensualité constante', fmtFCFA(p.mensualite)],
      ['Coût total du crédit', fmtFCFA(p.mensualite * p.duree - p.montant)], ['Frais de dossier', `${fmtFCFA(p.frais_dossier)}, réglés à la signature`]] },
    { t: 'h', text: 'Article 3 · Mise à disposition des fonds' }, { t: 'p', text: 'Les fonds sont remis à l’emprunteur en agence, le jour de la signature du présent contrat, contre reçu. Aucune remise de fonds n’intervient à distance.' },
    { t: 'h', text: 'Article 4 · Remboursement' }, { t: 'p', text: `L’emprunteur rembourse ${p.duree} mensualités de ${fmtFCFA(p.mensualite)} (la dernière ajustée des arrondis), à partir du mois suivant la signature, en agence ou par Mobile Money sur le compte de STYFER GROUPE. Chaque paiement donne lieu à un reçu.${ech.length ? ` Première échéance le ${fmtDate(ech[0].date_echeance)}, dernière le ${fmtDate(ech[ech.length - 1].date_echeance)}.` : ''}` },
    { t: 'h', text: 'Article 5 · Retard de paiement' }, { t: 'p', text: 'En cas de retard, STYFER Finance contacte l’emprunteur pour convenir d’une régularisation. Les retards répétés peuvent entraîner l’exigibilité du capital restant dû, après mise en demeure écrite.' },
    { t: 'h', text: 'Article 6 · Remboursement anticipé' }, { t: 'p', text: 'L’emprunteur peut rembourser tout ou partie du capital restant dû à tout moment, sans pénalité ; les intérêts sont recalculés sur le capital restant.' },
    { t: 'h', text: 'Article 7 · Déclarations' }, { t: 'p', text: `L’emprunteur déclare exactes les informations fournies (revenus mensuels déclarés : ${fmtFCFA(p.revenus)} ; charges : ${fmtFCFA(p.charges)}) et a présenté les originaux des pièces justificatives.` },
    { t: 'p', text: 'Fait à Brazzaville, en deux exemplaires originaux, signés en agence.' },
  ];
  const blob = await toDocx({ titre: 'CONTRAT DE PRÊT', sousTitre: 'STYFER Finance', ref: p.ref, date: fmtDate(p.signe_le ?? today), blocs, signatures: ['L’emprunteur (lu et approuvé)', 'Pour STYFER GROUPE'] });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${p.ref}-contrat.docx`; a.click();
}

function Dossier({ p, today, params, onClose, onDone }: { p: P; today: string; params: Params; onClose: () => void; onDone: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const role = user?.role;
  const [f, setF] = useState({ rdv_le: p.rdv_le ?? '', rdv_heure: p.rdv_heure ?? '10:00', avis: p.avis_etude ?? '', motif: '', montant: p.montant, duree: p.duree, mode: 'ESPECES' });
  const [mode, setMode] = useState<'' | 'annuler' | 'refuser'>('');
  const [busy, setBusy] = useState(false);
  const agir = async (action: string, body: object, ok: string) => {
    setBusy(true);
    try { await api(`/prets/${p.id}/${action}`, { method: 'POST', body }); toast(ok); setMode(''); onDone(); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  const tel = String(p.client_tel).replace(/\D/g, '');
  const dispo = p.revenus - p.charges;
  const taux = dispo > 0 ? p.mensualite / dispo : 1;
  const mensuelleAjustee = Math.round((f.montant * Number(p.taux_mensuel)) / (1 - (1 + Number(p.taux_mensuel)) ** -f.duree));
  const ech: P[] = p.echeances ?? [];
  const prochaine = ech.find((e) => !e.paye_le);
  const peutEtudier = role !== undefined;
  const rdv = (
    <div className="grid grid-cols-2 gap-3">
      <div><label className="label">Date (en agence)</label><input type="date" min={today} className="input" value={f.rdv_le} onChange={(e) => setF({ ...f, rdv_le: e.target.value })} /></div>
      <div><label className="label">Heure</label><input type="time" className="input" value={f.rdv_heure} onChange={(e) => setF({ ...f, rdv_heure: e.target.value })} /></div>
    </div>
  );
  return (
    <Modal open onClose={onClose} title={p.ref} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2"><Badge color={LIB[p.statut][1]()}>{LIB[p.statut][0]}</Badge><span className="text-xs text-slate-400">demandé le {fmtDate(p.date_demande)}{p.suivi_par ? ` · suivi par ${p.suivi_par}` : ''}</span></div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 p-3.5">
            <div className="font-medium text-white">{p.client_nom}</div>
            <div className="text-sm text-slate-400">{p.client_tel}</div>
            <div className="mt-1 text-sm text-slate-400">{p.activite}{p.employeur ? ` · ${p.employeur}` : ''}</div>
            <div className="mt-2 flex gap-2">
              <a href={`tel:+${tel}`} className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300"><Phone className="h-3.5 w-3.5" />Appeler</a>
              <a href={`https://wa.me/${tel}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-slate-300"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</a>
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 p-3.5 text-sm">
            <div className="font-display text-xl font-bold text-white">{fmtFCFA(p.montant)} <span className="text-sm font-medium text-slate-400">sur {p.duree} mois</span></div>
            <div className="text-slate-400">Mensualité {fmtFCFA(p.mensualite)} · frais {fmtFCFA(p.frais_dossier)}</div>
            <div className="mt-1 text-slate-400">Revenus {fmtFCFA(p.revenus)} · charges {fmtFCFA(p.charges)}</div>
            <div className="mt-1 font-medium" style={{ color: taux <= params.tauxEndettement ? C.green : C.amber }}>Mensualité = {Math.round(taux * 100)} % du reste à vivre</div>
          </div>
        </div>
        <div><div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Projet</div><p className="text-sm text-slate-300">{p.projet}</p></div>
        {p.avis_etude && <div><div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Avis d'étude</div><p className="text-sm text-slate-300">{p.avis_etude}</p></div>}
        {p.decide_par && <p className="text-sm text-slate-300">{p.statut === 'REFUSE' ? 'Refusé' : 'Accordé'} par {p.decide_par} le {fmtDate(p.decide_le)}{p.motif ? ` · ${p.motif}` : ''}</p>}
        {p.statut === 'ANNULE' && <p className="text-sm text-slate-400">Annulé par {p.annule_par === 'CLIENT' ? 'le client' : 'STYFER'} : {p.motif}</p>}
        {p.signe_le && <p className="text-sm text-slate-300">Signé et décaissé en agence le {fmtDate(p.signe_le)} ({MODES[p.decaisse_mode]}).</p>}

        {/* DEMANDE / ETUDE : rendez-vous et pièces */}
        {['DEMANDE', 'ETUDE'].includes(p.statut) && peutEtudier && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="text-sm font-semibold text-white">Rendez-vous d'étude</div>
            {rdv}
            <Button variant={p.statut === 'DEMANDE' ? 'primary' : 'secondary'} disabled={busy} onClick={() => agir('etude', { rdv_le: f.rdv_le, rdv_heure: f.rdv_heure }, 'Rendez-vous fixé')}><CalendarCheck className="h-4 w-4" />{p.statut === 'DEMANDE' ? 'Fixer le rendez-vous' : 'Déplacer'}</Button>
            {p.statut === 'ETUDE' && <>
              <div className="pt-2 text-sm font-semibold text-white">Pièces vues en original</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PIECES.map(([k, l]) => (
                  <button key={k} disabled={busy} onClick={() => agir('pieces', { pieces: { [k]: !p.pieces?.[k] } }, 'Pièces mises à jour')}
                    className={clsx('flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition', p.pieces?.[k] ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>
                    <span className={clsx('grid h-5 w-5 place-items-center rounded-md border', p.pieces?.[k] ? 'border-accent-400 bg-accent-500 text-on-accent' : 'border-white/20')}>{p.pieces?.[k] && <Check className="h-3.5 w-3.5" />}</span>{l}
                  </button>
                ))}
              </div>
              <div><label className="label">Avis d'étude (transmis au DG Finances)</label><textarea rows={3} className="input" value={f.avis} onChange={(e) => setF({ ...f, avis: e.target.value })} placeholder="Capacité de remboursement, stabilité des revenus, sérieux du projet…" /></div>
              <Button disabled={busy} onClick={() => agir('transmettre', { avis_etude: f.avis }, 'Dossier transmis pour décision')}>Transmettre pour décision</Button>
            </>}
          </div>
        )}

        {/* A_DECIDER : décision du DG Finances */}
        {p.statut === 'A_DECIDER' && (role === 'DAF' ? (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="text-sm font-semibold text-white">Décision</div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Montant accordé</label><select className="input" value={f.montant} onChange={(e) => setF({ ...f, montant: Number(e.target.value) })}>{Array.from({ length: (p.montant - params.min) / 100000 + 1 }, (_, i) => p.montant - i * 100000).filter((m) => m >= params.min).map((m) => <option key={m} value={m}>{fmtFCFA(m)}</option>)}</select></div>
              <div><label className="label">Durée</label><select className="input" value={f.duree} onChange={(e) => setF({ ...f, duree: Number(e.target.value) })}>{params.durees.map((d) => <option key={d} value={d}>{d} mois</option>)}</select></div>
            </div>
            <p className="text-sm text-slate-400">Mensualité : <span className="font-semibold text-white">{fmtFCFA(mensuelleAjustee)}</span></p>
            <div className="text-sm font-medium text-white">Rendez-vous de signature et de décaissement</div>
            {rdv}
            <div><label className="label">Conditions ou message (facultatif)</label><input className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} placeholder="Ex. montant réduit pour respecter la capacité de remboursement" /></div>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} onClick={() => agir('decider', { decision: 'ACCORDE', montant: f.montant, duree: f.duree, rdv_le: f.rdv_le, rdv_heure: f.rdv_heure, motif: f.motif || undefined }, 'Prêt accordé')}>Accorder</Button>
              <Button variant="danger" disabled={busy} onClick={() => setMode('refuser')}>Refuser</Button>
            </div>
          </div>
        ) : <p className="border-t border-white/10 pt-4 text-sm text-slate-400">En attente de la décision du DG Finances & Logistique.</p>)}

        {/* ACCORDE : contrat et signature */}
        {p.statut === 'ACCORDE' && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <p className="text-sm text-slate-300">Signature prévue en agence le <span className="font-semibold text-white">{fmtDate(p.rdv_le)} à {p.rdv_heure}</span>. Imprimez le contrat en deux exemplaires.</p>
            <Button variant="secondary" onClick={() => contrat(p, today)}><Download className="h-4 w-4" />Contrat (.docx)</Button>
            <div><label className="label">Remise des fonds</label><select className="input" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>{Object.entries(MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <Button disabled={busy} onClick={() => confirm(`Confirmer la signature du contrat et la remise de ${fmtFCFA(p.montant)} à ${p.client_nom} aujourd'hui, en agence ?`) && agir('signer', { mode: f.mode }, 'Contrat signé, échéancier créé')}><Wallet className="h-4 w-4" />Contrat signé et fonds remis</Button>
          </div>
        )}

        {/* EN_COURS / SOLDE : échéancier */}
        {ech.length > 0 && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="text-sm font-semibold text-white">Échéancier</div>
              <Button variant="ghost" className="ml-auto !px-2 !py-1 text-xs" onClick={() => contrat(p, today)}><Download className="h-3.5 w-3.5" />Contrat</Button>
            </div>
            {p.statut === 'EN_COURS' && prochaine && role !== 'DRH' && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 p-3">
                <div className="w-full text-sm sm:w-auto sm:flex-1"><div className="text-slate-400">Échéance {prochaine.numero} du {fmtDate(prochaine.date_echeance)}</div><div className="font-semibold text-white">{fmtFCFA(prochaine.montant)}</div></div>
                <select className="input min-w-0 flex-1 sm:!w-auto sm:flex-none" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>{['ESPECES', 'MOBILE_MONEY', 'VIREMENT'].map((k) => <option key={k} value={k}>{MODES[k]}</option>)}</select>
                <Button disabled={busy} onClick={() => agir('encaisser', { mode: f.mode }, 'Échéance encaissée')}>Encaisser</Button>
              </div>
            )}
            <div className="max-h-64 divide-y divide-white/5 overflow-y-auto rounded-xl border border-white/10 text-sm">
              {ech.map((e) => (
                <div key={e.numero} className="flex items-center gap-3 px-3 py-2">
                  <span className="w-6 text-xs text-slate-500">{e.numero}</span>
                  <span className="flex-1 text-slate-300">{fmtDate(e.date_echeance)}</span>
                  <span className="hidden text-xs text-slate-500 sm:inline">dont intérêts {fmtFCFA(e.interets)}</span>
                  <span className="whitespace-nowrap font-medium text-white">{fmtFCFA(e.montant)}</span>
                  <span className="w-20 shrink-0 text-right text-xs" style={{ color: e.paye_le ? C.green : e.date_echeance < today ? C.red : C.slate }}>{e.paye_le ? `Payée ${fmtDate(e.paye_le).slice(0, 5)}` : e.date_echeance < today ? 'En retard' : 'À venir'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {['DEMANDE', 'ETUDE', 'A_DECIDER', 'ACCORDE'].includes(p.statut) && mode === '' && (
          <button onClick={() => setMode('annuler')} className="text-sm text-slate-400 underline-offset-2 hover:underline">Annuler le dossier</button>
        )}
        {mode !== '' && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div><label className="label">Motif {mode === 'refuser' ? 'du refus' : 'de l’annulation'} (communiqué au client)</label><textarea rows={2} className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} /></div>
            <div className="flex gap-2">
              <Button variant="danger" disabled={busy} onClick={() => mode === 'refuser' ? agir('decider', { decision: 'REFUSE', motif: f.motif }, 'Prêt refusé') : agir('annuler', { motif: f.motif }, 'Dossier annulé')}>Confirmer</Button>
              <Button variant="ghost" onClick={() => setMode('')}>Retour</Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Réglage des conditions des prêts par le DG Finances : s'applique aux nouvelles demandes et au simulateur de la vitrine. */
function Conditions({ p, onClose, onDone }: { p: Params; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ taux: String(Math.round(p.tauxMensuel * 10000) / 100), frais: String(Math.round(p.fraisDossier * 10000) / 100), min: p.min, max: p.max, pas: p.pas, durees: p.durees.join(', '), endettement: String(Math.round(p.tauxEndettement * 100)) });
  const [busy, setBusy] = useState(false);
  const num = (v: string) => Number(v.replace(',', '.'));
  const exemple = (() => { const r = num(f.taux) / 100; const m = 1000000; const d = 12; return r ? Math.round((m * r) / (1 - (1 + r) ** -d)) : Math.round(m / d); })();
  const go = async () => {
    setBusy(true);
    try {
      await api('/prets/parametres', { method: 'PUT', body: { tauxMensuel: num(f.taux) / 100, fraisDossier: num(f.frais) / 100, min: f.min, max: f.max, pas: f.pas, tauxEndettement: num(f.endettement) / 100,
        durees: f.durees.split(/[^0-9]+/).filter(Boolean).map(Number) } });
      toast('Conditions enregistrées : elles s’appliquent aux nouvelles demandes'); onDone();
    } catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  const montant = (k: 'min' | 'max' | 'pas') => ({ inputMode: 'numeric' as const, className: 'input', value: f[k] ? f[k].toLocaleString('fr-FR') : '', onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: Number(e.target.value.replace(/\D/g, '')) || 0 }) });
  return (
    <Modal open onClose={onClose} title="Conditions des prêts">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Taux d'intérêt (% par mois)</label><input inputMode="decimal" className="input" value={f.taux} onChange={(e) => setF({ ...f, taux: e.target.value })} /></div>
          <div><label className="label">Frais de dossier (% du montant)</label><input inputMode="decimal" className="input" value={f.frais} onChange={(e) => setF({ ...f, frais: e.target.value })} /></div>
          <div><label className="label">Montant minimum (FCFA)</label><input {...montant('min')} /></div>
          <div><label className="label">Montant maximum (FCFA)</label><input {...montant('max')} /></div>
          <div><label className="label">Pas du curseur (FCFA)</label><input {...montant('pas')} /></div>
          <div><label className="label">Endettement conseillé (% max)</label><input inputMode="numeric" className="input" value={f.endettement} onChange={(e) => setF({ ...f, endettement: e.target.value })} /></div>
        </div>
        <div><label className="label">Durées proposées (mois, séparées par des virgules)</label><input className="input" value={f.durees} onChange={(e) => setF({ ...f, durees: e.target.value })} /></div>
        <p className="rounded-xl bg-white/[.03] p-3 text-sm text-slate-300">Exemple : 1 000 000 FCFA sur 12 mois → <span className="font-semibold text-white">{fmtFCFA(exemple)}</span> par mois.</p>
        <p className="text-xs text-slate-500">Les dossiers déjà déposés gardent les conditions du jour de leur demande.</p>
        <div className="flex gap-2"><Button disabled={busy} onClick={go}>Enregistrer</Button><Button variant="ghost" onClick={onClose}>Annuler</Button></div>
      </div>
    </Modal>
  );
}
