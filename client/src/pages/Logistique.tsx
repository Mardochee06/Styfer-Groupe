/**
 * Finances & Logistique (interne) : dépenses du mois et budgets par branche, flotte de véhicules, inventaire du matériel.
 * Le DG Finances & Logistique approuve ou rejette les dépenses ; le paiement est enregistré avec la référence de la facture.
 */
import clsx from 'clsx';
import { AlertTriangle, Car, ChevronLeft, ChevronRight, Package, Pencil, Plus, Receipt, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useSearchParams } from 'react-router-dom';
import { Badge, BrancheBadge, Button, Card, CardTitle, Empty, Loader, Modal, PageHeader, chartTooltip } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, fmtDate, fmtFCFA } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type R = Record<string, any>;
type Data = { today: string; mois: string; categories: string[]; depenses: R[]; budgets: { branche: string; montant: number }[]; flotte: R[]; materiels: R[]; personnes: { id: number; nom: string; branche: string }[]; serie: { mois: string; total: number }[] };
const CAT: Record<string, string> = { FOURNITURES: 'Fournitures', CARBURANT: 'Carburant', ENTRETIEN: 'Entretien et réparations', LOYER: 'Loyer', EQUIPEMENT: 'Équipement', TRANSPORT: 'Transport', SERVICES: 'Prestations de services', AUTRE: 'Autre' };
const ST: Record<string, [string, () => string]> = { DEMANDEE: ['À approuver', () => C.amber], APPROUVEE: ['À payer', () => C.accent], PAYEE: ['Payée', () => C.green], REJETEE: ['Rejetée', () => C.slate] };
const MODES: Record<string, string> = { ESPECES: 'Espèces', VIREMENT: 'Virement', MOBILE_MONEY: 'Mobile Money', CHEQUE: 'Chèque' };
const ETAT_V: Record<string, [string, () => string]> = { EN_SERVICE: ['En service', () => C.green], AU_GARAGE: ['Au garage', () => C.amber], HORS_SERVICE: ['Hors service', () => C.slate] };
const ETAT_M: Record<string, [string, () => string]> = { BON: ['Bon état', () => C.green], USE: ['Usé', () => C.amber], EN_PANNE: ['En panne', () => C.red], REFORME: ['Réformé', () => C.slate] };
const NOM_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const libMois = (m: string) => `${NOM_MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const decaler = (m: string, n: number) => { const d = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const ecart = (d: string, t: string) => Math.round((Date.parse(d) - Date.parse(t)) / 86400000);
const VUES = [['depenses', 'Dépenses', Receipt], ['flotte', 'Flotte', Car], ['materiel', 'Matériel', Package]] as const;

export default function Logistique() {
  const [params, setParams] = useSearchParams();
  const vue = (params.get('vue') ?? 'depenses') as (typeof VUES)[number][0];
  const mois = params.get('mois');
  const { data, reload } = useApi<Data>(`/logistique${mois ? `?mois=${mois}` : ''}`);
  if (!data) return <Loader />;
  const aller = (x: Record<string, string>) => setParams({ ...Object.fromEntries(params), ...x }, { replace: true });
  const alertesFlotte = data.flotte.filter((v) => v.etat !== 'HORS_SERVICE' && [v.assurance_fin, v.controle_fin].some((d) => d && ecart(d, data.today) <= 30)).length;
  return (
    <div>
      <PageHeader title="Finances & Logistique" subtitle="Dépenses et budgets des branches, flotte de véhicules, matériel" />
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1">
        {VUES.map(([k, l, I]) => (
          <button key={k} onClick={() => aller({ vue: k })} className={clsx('flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-sm transition', vue === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>
            <I className="h-4 w-4" />{l}
            {k === 'depenses' && data.depenses.some((d) => d.statut === 'DEMANDEE') && <span className="h-2 w-2 rounded-full" style={{ background: C.amber }} />}
            {k === 'flotte' && alertesFlotte > 0 && <span className="h-2 w-2 rounded-full" style={{ background: C.amber }} />}
          </button>
        ))}
      </div>
      {vue === 'depenses' && <Depenses data={data} reload={reload} changerMois={(m) => aller({ mois: m })} />}
      {vue === 'flotte' && <Flotte data={data} reload={reload} />}
      {vue === 'materiel' && <Materiel data={data} reload={reload} />}
    </div>
  );
}

// ---------- Dépenses et budgets ----------
function Depenses({ data, reload, changerMois }: { data: Data; reload: () => void; changerMois: (m: string) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const role = user?.role;
  const [nouvelle, setNouvelle] = useState(false);
  const [budgets, setBudgets] = useState(false);
  const [sel, setSel] = useState<R | null>(null);
  const duMois = data.depenses.filter((d) => d.date_demande.slice(0, 7) === data.mois);
  const payees = duMois.filter((d) => d.statut === 'PAYEE');
  const paye = payees.reduce((s, d) => s + d.montant, 0);
  const engage = data.depenses.filter((d) => d.statut === 'APPROUVEE').reduce((s, d) => s + d.montant, 0);
  const attente = data.depenses.filter((d) => d.statut === 'DEMANDEE');
  const budgetTotal = data.budgets.reduce((s, b) => s + b.montant, 0);
  const parBranche = BRANCH_KEYS.map((b) => {
    const budget = data.budgets.find((x) => x.branche === b)?.montant ?? 0;
    const p = payees.filter((d) => d.branche === b).reduce((s, d) => s + d.montant, 0);
    const a = duMois.filter((d) => d.branche === b && d.statut === 'APPROUVEE').reduce((s, d) => s + d.montant, 0);
    return { b, budget, paye: p, engage: a };
  });
  const liste = [...attente, ...data.depenses.filter((d) => d.statut !== 'DEMANDEE' && (d.statut === 'APPROUVEE' || d.date_demande.slice(0, 7) === data.mois))];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-full border border-white/10 p-1">
          <button onClick={() => changerMois(decaler(data.mois, -1))} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:text-white"><ChevronLeft className="h-4 w-4" /></button>
          <span className="min-w-[8.5rem] text-center text-sm font-medium capitalize text-white">{libMois(data.mois)}</span>
          <button onClick={() => changerMois(decaler(data.mois, 1))} className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:text-white"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <Button className="ml-auto" onClick={() => setNouvelle(true)}><Plus className="h-4 w-4" />Nouvelle dépense</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([['Payé ce mois', fmtFCFA(paye), `${payees.length} dépense${payees.length > 1 ? 's' : ''}`, false], ['Engagé, à payer', fmtFCFA(engage), 'approuvé, non réglé', false],
          ['À approuver', attente.length, fmtFCFA(attente.reduce((s, d) => s + d.montant, 0)), attente.length > 0], ['Budget consommé', budgetTotal ? `${Math.round((100 * (paye + engage)) / budgetTotal)} %` : '—', budgetTotal ? `sur ${fmtFCFA(budgetTotal)}` : 'budget non défini', budgetTotal > 0 && paye + engage > budgetTotal]] as [string, string | number, string, boolean][]).map(([l, v, s, al]) => (
          <div key={l} className="glass !p-4"><div className="flex items-center gap-1.5 text-xs text-slate-400">{al && <AlertTriangle className="h-3.5 w-3.5" style={{ color: C.amber }} />}{l}</div><div className="mt-1 font-display text-xl font-bold text-white">{v}</div><div className="truncate text-xs text-slate-500">{s}</div></div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardTitle icon={<Wallet className="h-4 w-4" />} action={role === 'DAF' && <button onClick={() => setBudgets(true)} className="flex items-center gap-1 text-xs text-slate-400 hover:text-white"><Pencil className="h-3.5 w-3.5" />Budgets</button>}>Budget par branche</CardTitle>
          <div className="space-y-3">
            {parBranche.map(({ b, budget, paye: p, engage: e }) => {
              const pct = budget ? Math.min(100, (100 * p) / budget) : 0;
              const pctE = budget ? Math.min(100 - pct, (100 * e) / budget) : 0;
              const depasse = budget > 0 && p + e > budget;
              return (
                <div key={b}>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full" style={{ background: C.branche(b) }} />{BRANCHES[b].short}</span>
                    <span className="text-xs text-slate-400"><span className="font-semibold text-white">{fmtFCFA(p + e)}</span> / {budget ? fmtFCFA(budget) : 'non défini'}</span>
                  </div>
                  <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-white/10">
                    <span style={{ width: `${pct}%`, background: depasse ? C.red : C.branche(b) }} />
                    <span style={{ width: `${pctE}%`, background: depasse ? C.red : C.branche(b), opacity: 0.4 }} />
                  </div>
                  {depasse && <div className="mt-0.5 text-xs" style={{ color: C.red }}>Dépassement de {fmtFCFA(p + e - budget)}</div>}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">Couleur pleine : payé · couleur claire : approuvé, à payer</p>
        </Card>
        <Card>
          <CardTitle icon={<Receipt className="h-4 w-4" />}>Dépenses payées · 6 mois</CardTitle>
          {data.serie.length ? (
            <div className="h-48">
              <ResponsiveContainer>
                <BarChart data={data.serie} margin={{ left: -6, right: 8, top: 8 }}>
                  <CartesianGrid stroke={C.grid} vertical={false} />
                  <XAxis dataKey="mois" tickFormatter={(m) => NOM_MOIS[Number(String(m).slice(5, 7)) - 1].slice(0, 4)} tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => `${Math.round(v / 1e6 * 10) / 10} M`} tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
                  <Tooltip {...chartTooltip} cursor={{ fill: 'rgba(255,255,255,.04)' }} labelFormatter={(m) => libMois(String(m))} formatter={(v: any) => [fmtFCFA(v), 'Payé']} />
                  <Bar dataKey="total" fill={C.accent} radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty>Aucune dépense payée.</Empty>}
        </Card>
      </div>

      <Card>
        <CardTitle icon={<Receipt className="h-4 w-4" />}>Dépenses</CardTitle>
        {liste.length === 0 ? <Empty>Aucune dépense ce mois-ci.</Empty> : (
          <div className="divide-y divide-white/5">
            {liste.map((d) => (
              <button key={d.id} onClick={() => setSel(d)} className="flex w-full items-center gap-3 py-3 text-left transition hover:bg-white/[.02]">
                <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: C.branche(d.branche) }} />
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 font-medium leading-snug text-white">{d.objet}</div>
                  <div className="truncate text-xs text-slate-400">{CAT[d.categorie]}{d.fournisseur ? ` · ${d.fournisseur}` : ''} · {fmtDate(d.date_demande)}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="whitespace-nowrap font-semibold text-white">{fmtFCFA(d.montant)}</div>
                  <Badge color={ST[d.statut][1]()}>{ST[d.statut][0]}</Badge>
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>

      {nouvelle && <NouvelleDepense data={data} onClose={() => setNouvelle(false)} onDone={() => { setNouvelle(false); reload(); toast('Dépense enregistrée'); }} />}
      {budgets && <BudgetsModal data={data} onClose={() => setBudgets(false)} onDone={() => { setBudgets(false); reload(); toast('Budgets enregistrés'); }} />}
      {sel && <DepenseModal d={sel} role={role} onClose={() => setSel(null)} onDone={() => { setSel(null); reload(); }} />}
    </div>
  );
}

function NouvelleDepense({ data, onClose, onDone }: { data: Data; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ branche: 'DIRECTION', categorie: 'FOURNITURES', objet: '', fournisseur: '', montant: '', vehicule_id: '' });
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await api('/logistique/depenses', { method: 'POST', body: { ...f, montant: Number(f.montant) || 0, fournisseur: f.fournisseur || null, vehicule_id: f.vehicule_id ? Number(f.vehicule_id) : null } }); onDone(); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title="Nouvelle dépense">
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Branche</label><select className="input" value={f.branche} onChange={(e) => setF({ ...f, branche: e.target.value })}>{BRANCH_KEYS.map((b) => <option key={b} value={b}>{BRANCHES[b].short}</option>)}</select></div>
          <div><label className="label">Catégorie</label><select className="input" value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })}>{data.categories.map((c) => <option key={c} value={c}>{CAT[c]}</option>)}</select></div>
        </div>
        <div><label className="label">Objet</label><input className="input" value={f.objet} onChange={(e) => setF({ ...f, objet: e.target.value })} placeholder="Ex. vidange du Hilux, cartouches d'encre…" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Fournisseur</label><input className="input" value={f.fournisseur} onChange={(e) => setF({ ...f, fournisseur: e.target.value })} placeholder="facultatif" /></div>
          <div><label className="label">Montant (FCFA)</label><input inputMode="numeric" className="input" value={f.montant ? Number(f.montant).toLocaleString('fr-FR') : ''} onChange={(e) => setF({ ...f, montant: e.target.value.replace(/\D/g, '') })} /></div>
        </div>
        {['CARBURANT', 'ENTRETIEN'].includes(f.categorie) && (
          <div><label className="label">Véhicule concerné</label><select className="input" value={f.vehicule_id} onChange={(e) => setF({ ...f, vehicule_id: e.target.value })}><option value="">—</option>{data.flotte.map((v) => <option key={v.id} value={v.id}>{v.immatriculation} · {v.modele}</option>)}</select></div>
        )}
        <p className="text-xs text-slate-500">La dépense est soumise à l'approbation du DG Finances & Logistique avant tout paiement.</p>
        <div className="flex gap-2"><Button disabled={busy} onClick={go}>Soumettre</Button><Button variant="ghost" onClick={onClose}>Annuler</Button></div>
      </div>
    </Modal>
  );
}

function DepenseModal({ d, role, onClose, onDone }: { d: R; role?: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ motif: '', mode: 'ESPECES', piece_ref: '' });
  const [rejet, setRejet] = useState(false);
  const [busy, setBusy] = useState(false);
  const agir = async (action: string, body: object, ok: string) => {
    setBusy(true);
    try { await api(`/logistique/depenses/${d.id}/${action}`, { method: 'POST', body }); toast(ok); onDone(); } catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={d.ref}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2"><Badge color={ST[d.statut][1]()}>{ST[d.statut][0]}</Badge><BrancheBadge value={d.branche} /></div>
        <div><div className="font-display text-lg font-semibold text-white">{d.objet}</div><div className="font-display text-2xl font-bold text-white">{fmtFCFA(d.montant)}</div></div>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          {([['Catégorie', CAT[d.categorie]], ['Fournisseur', d.fournisseur ?? '—'], ['Demandée par', `${d.demande_par} · ${fmtDate(d.date_demande)}`], ['Véhicule', d.immatriculation ?? '—'],
            ...(d.decide_par ? [[d.statut === 'REJETEE' ? 'Rejetée par' : 'Approuvée par', `${d.decide_par} · ${fmtDate(d.decide_le)}`]] : []),
            ...(d.paye_le ? [['Payée le', `${fmtDate(d.paye_le)} · ${MODES[d.mode_paiement] ?? d.mode_paiement}`], ['Facture / reçu', d.piece_ref]] : [])] as [string, string][]).map(([k, v]) => (
            <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="text-white">{v}</dd></div>
          ))}
        </dl>
        {d.motif && <p className="text-sm text-slate-400">Motif : {d.motif}</p>}

        {d.statut === 'DEMANDEE' && (role === 'DAF' ? (
          rejet ? (
            <div className="space-y-2 border-t border-white/10 pt-4">
              <label className="label">Motif du rejet</label><textarea rows={2} className="input" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} />
              <div className="flex gap-2"><Button variant="danger" disabled={busy} onClick={() => agir('rejeter', { motif: f.motif }, 'Dépense rejetée')}>Rejeter</Button><Button variant="ghost" onClick={() => setRejet(false)}>Retour</Button></div>
            </div>
          ) : (
            <div className="flex gap-2 border-t border-white/10 pt-4">
              <Button disabled={busy} onClick={() => agir('approuver', {}, 'Dépense approuvée')}>Approuver</Button>
              <Button variant="danger" onClick={() => setRejet(true)}>Rejeter</Button>
            </div>
          )
        ) : <p className="border-t border-white/10 pt-4 text-sm text-slate-400">En attente de l'approbation du DG Finances & Logistique.</p>)}

        {d.statut === 'APPROUVEE' && role !== 'DRH' && (
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label">Mode de paiement</label><select className="input" value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}>{Object.entries(MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              <div><label className="label">N° facture / reçu</label><input className="input" value={f.piece_ref} onChange={(e) => setF({ ...f, piece_ref: e.target.value })} placeholder="FAC-…" /></div>
            </div>
            <Button disabled={busy} onClick={() => agir('payer', { mode: f.mode, piece_ref: f.piece_ref }, 'Paiement enregistré')}><Wallet className="h-4 w-4" />Enregistrer le paiement</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

function BudgetsModal({ data, onClose, onDone }: { data: Data; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(BRANCH_KEYS.map((b) => [b, String(data.budgets.find((x) => x.branche === b)?.montant ?? '')])));
  const go = async () => {
    try { await api(`/logistique/budgets/${data.mois}`, { method: 'PUT', body: Object.fromEntries(BRANCH_KEYS.map((b) => [b, Number(v[b]) || 0])) }); onDone(); }
    catch (e) { toast((e as Error).message, false); }
  };
  return (
    <Modal open onClose={onClose} title={`Budgets de ${libMois(data.mois)}`}>
      <div className="space-y-3">
        {BRANCH_KEYS.map((b) => (
          <div key={b} className="flex items-center gap-3">
            <span className="flex w-28 shrink-0 items-center gap-2 text-sm text-slate-300"><span className="h-2.5 w-2.5 rounded-full" style={{ background: C.branche(b) }} />{BRANCHES[b].short}</span>
            <input inputMode="numeric" className="input" value={v[b] ? Number(v[b]).toLocaleString('fr-FR') : ''} onChange={(e) => setV({ ...v, [b]: e.target.value.replace(/\D/g, '') })} placeholder="FCFA" />
          </div>
        ))}
        <div className="flex gap-2 pt-2"><Button onClick={go}>Enregistrer</Button><Button variant="ghost" onClick={onClose}>Annuler</Button></div>
      </div>
    </Modal>
  );
}

// ---------- Flotte ----------
function Echeance({ label, date, today }: { label: string; date: string | null; today: string }) {
  if (!date) return <div><div className="text-xs text-slate-500">{label}</div><div className="text-sm text-slate-400">—</div></div>;
  const j = ecart(date, today);
  const col = j < 0 ? C.red : j <= 30 ? C.amber : undefined;
  return <div><div className="text-xs text-slate-500">{label}</div><div className="text-sm font-medium" style={{ color: col }}>{fmtDate(date)}</div>{col && <div className="text-[11px]" style={{ color: col }}>{j < 0 ? `expiré depuis ${-j} j` : `dans ${j} j`}</div>}</div>;
}

function Flotte({ data, reload }: { data: Data; reload: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const ecrit = user?.role !== 'DRH';
  const [edit, setEdit] = useState<R | 'nouveau' | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-slate-400">{data.flotte.length} véhicules · {data.flotte.filter((v) => v.etat === 'EN_SERVICE').length} en service</p>
        {ecrit && <Button onClick={() => setEdit('nouveau')}><Plus className="h-4 w-4" />Ajouter</Button>}
      </div>
      {data.flotte.length === 0 ? <Empty>Aucun véhicule enregistré.</Empty> : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {data.flotte.map((v) => {
            const resteVidange = v.vidange_km != null ? v.vidange_km - v.kilometrage : null;
            return (
              <div key={v.id} className="glass !p-4">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-sm font-semibold text-white">{v.immatriculation}</div>
                    <div className="truncate text-sm text-slate-300">{v.modele}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2"><BrancheBadge value={v.branche} /><Badge color={ETAT_V[v.etat][1]()}>{ETAT_V[v.etat][0]}</Badge></div>
                  </div>
                  {ecrit && <button title="Modifier" onClick={() => setEdit(v)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-300 hover:text-white"><Pencil className="h-4 w-4" /></button>}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <Echeance label="Assurance" date={v.assurance_fin} today={data.today} />
                  <Echeance label="Contrôle technique" date={v.controle_fin} today={data.today} />
                  <div><div className="text-xs text-slate-500">Vidange</div><div className="text-sm font-medium" style={{ color: resteVidange != null && resteVidange <= 0 ? C.red : resteVidange != null && resteVidange <= 2000 ? C.amber : undefined }}>{resteVidange == null ? '—' : resteVidange <= 0 ? 'à faire' : `dans ${resteVidange.toLocaleString('fr-FR')} km`}</div></div>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-4 text-xs text-slate-400"><span>{v.kilometrage.toLocaleString('fr-FR')} km</span><span>Chauffeur : {v.chauffeur ?? '—'}</span>{v.note && <span>{v.note}</span>}</div>
              </div>
            );
          })}
        </div>
      )}
      {edit && <VehiculeModal v={edit === 'nouveau' ? null : edit} data={data} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); toast('Véhicule enregistré'); }} />}
    </div>
  );
}

function VehiculeModal({ v, data, onClose, onDone }: { v: R | null; data: Data; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<R>(() => ({ immatriculation: '', modele: '', branche: 'AUTO', chauffeur_id: '', kilometrage: '', assurance_fin: '', controle_fin: '', vidange_km: '', etat: 'EN_SERVICE', note: '', ...(v ?? {}) }));
  const go = async () => {
    const body = { immatriculation: f.immatriculation, modele: f.modele, branche: f.branche, chauffeur_id: f.chauffeur_id ? Number(f.chauffeur_id) : null, kilometrage: Number(f.kilometrage) || 0,
      assurance_fin: f.assurance_fin || null, controle_fin: f.controle_fin || null, vidange_km: f.vidange_km === '' || f.vidange_km == null ? null : Number(f.vidange_km), etat: f.etat, note: f.note || null };
    try { await api(v ? `/logistique/flotte/${v.id}` : '/logistique/flotte', { method: v ? 'PUT' : 'POST', body }); onDone(); }
    catch (e) { toast((e as Error).message === 'Données invalides' ? 'Vérifiez l’immatriculation, le modèle et le kilométrage' : (e as Error).message, false); }
  };
  const t = (k: string, ph = '') => ({ className: 'input', value: f[k] ?? '', placeholder: ph, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) });
  return (
    <Modal open onClose={onClose} title={v ? v.immatriculation : 'Nouveau véhicule'}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Immatriculation</label><input {...t('immatriculation', 'BZ-000-XX')} /></div>
          <div><label className="label">Modèle</label><input {...t('modele', 'Toyota Hilux')} /></div>
          <div><label className="label">Branche</label><select className="input" value={f.branche} onChange={(e) => setF({ ...f, branche: e.target.value })}>{BRANCH_KEYS.map((b) => <option key={b} value={b}>{BRANCHES[b].short}</option>)}</select></div>
          <div><label className="label">État</label><select className="input" value={f.etat} onChange={(e) => setF({ ...f, etat: e.target.value })}>{Object.entries(ETAT_V).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
        </div>
        <div><label className="label">Chauffeur attitré</label><select className="input" value={f.chauffeur_id ?? ''} onChange={(e) => setF({ ...f, chauffeur_id: e.target.value })}><option value="">—</option>{data.personnes.map((p) => <option key={p.id} value={p.id}>{p.nom} · {BRANCHES[p.branche as keyof typeof BRANCHES]?.short}</option>)}</select></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Kilométrage</label><input inputMode="numeric" {...t('kilometrage')} /></div>
          <div><label className="label">Prochaine vidange (km)</label><input inputMode="numeric" {...t('vidange_km')} /></div>
          <div><label className="label">Fin d'assurance</label><input type="date" {...t('assurance_fin')} /></div>
          <div><label className="label">Fin du contrôle technique</label><input type="date" {...t('controle_fin')} /></div>
        </div>
        <div><label className="label">Note</label><input {...t('note', 'Ex. embrayage à remplacer')} /></div>
        <div className="flex gap-2 pt-1"><Button onClick={go}>Enregistrer</Button><Button variant="ghost" onClick={onClose}>Annuler</Button></div>
      </div>
    </Modal>
  );
}

// ---------- Matériel ----------
function Materiel({ data, reload }: { data: Data; reload: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const ecrit = user?.role !== 'DRH';
  const [branche, setBranche] = useState('TOUTES');
  const [edit, setEdit] = useState<R | 'nouveau' | null>(null);
  const liste = data.materiels.filter((m) => branche === 'TOUTES' || m.branche === branche);
  const actifs = liste.filter((m) => m.etat !== 'REFORME');
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {([['Articles en service', actifs.length], ['Valeur d’achat', fmtFCFA(actifs.reduce((s, m) => s + (m.valeur ?? 0), 0))], ['En panne', liste.filter((m) => m.etat === 'EN_PANNE').length], ['Non affectés', actifs.filter((m) => !m.affecte_a).length]] as [string, string | number][]).map(([l, v]) => (
          <div key={l} className="glass !p-4"><div className="text-xs text-slate-400">{l}</div><div className="mt-1 font-display text-xl font-bold text-white">{v}</div></div>
        ))}
      </div>
      {ecrit && <div className="flex justify-end"><Button onClick={() => setEdit('nouveau')}><Plus className="h-4 w-4" />Ajouter</Button></div>}
      <div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {['TOUTES', ...BRANCH_KEYS].map((b) => (
            <button key={b} onClick={() => setBranche(b)} className={clsx('flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition', branche === b ? 'border-white/25 bg-white/5 text-white' : 'border-white/10 text-slate-400')}>
              {b !== 'TOUTES' && <span className="h-2 w-2 rounded-full" style={{ background: C.branche(b) }} />}{b === 'TOUTES' ? 'Toutes' : BRANCHES[b as keyof typeof BRANCHES].short}
            </button>
          ))}
        </div>
      </div>
      {liste.length === 0 ? <Empty>Aucun matériel.</Empty> : (
        <Card className="!p-0">
          <div className="divide-y divide-white/5">
            {liste.map((m) => (
              <button key={m.id} disabled={!ecrit} onClick={() => setEdit(m)} className={clsx('flex w-full items-center gap-3 px-4 py-3 text-left transition enabled:hover:bg-white/[.02]', m.etat === 'REFORME' && 'opacity-60')}>
                <span className="h-9 w-1 shrink-0 rounded-full" style={{ background: C.branche(m.branche) }} />
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 font-medium leading-snug text-white">{m.designation}</div>
                  <div className="truncate text-xs text-slate-400">{m.categorie}{m.numero_serie ? ` · ${m.numero_serie}` : ''} · {m.affecte_nom ?? 'non affecté'}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="whitespace-nowrap text-sm text-white">{m.valeur ? fmtFCFA(m.valeur) : '—'}</div>
                  <Badge color={ETAT_M[m.etat][1]()}>{ETAT_M[m.etat][0]}</Badge>
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}
      {edit && <MaterielModal m={edit === 'nouveau' ? null : edit} data={data} onClose={() => setEdit(null)} onDone={() => { setEdit(null); reload(); toast('Matériel enregistré'); }} />}
    </div>
  );
}

function MaterielModal({ m, data, onClose, onDone }: { m: R | null; data: Data; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<R>(() => ({ designation: '', categorie: 'Informatique', branche: 'DIRECTION', affecte_a: '', numero_serie: '', valeur: '', date_acquisition: '', etat: 'BON', ...(m ?? {}) }));
  const go = async () => {
    const body = { designation: f.designation, categorie: f.categorie, branche: f.branche, affecte_a: f.affecte_a ? Number(f.affecte_a) : null, numero_serie: f.numero_serie || null,
      valeur: f.valeur === '' || f.valeur == null ? null : Number(f.valeur), date_acquisition: f.date_acquisition || null, etat: f.etat };
    try { await api(m ? `/logistique/materiels/${m.id}` : '/logistique/materiels', { method: m ? 'PUT' : 'POST', body }); onDone(); }
    catch (e) { toast((e as Error).message === 'Données invalides' ? 'Vérifiez la désignation et la catégorie' : (e as Error).message, false); }
  };
  const t = (k: string, ph = '') => ({ className: 'input', value: f[k] ?? '', placeholder: ph, onChange: (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) });
  const cats = [...new Set(['Informatique', 'Téléphonie', 'Énergie', 'Sécurité', 'Mobilier et confort', 'Outillage', ...data.materiels.map((x) => x.categorie)])];
  return (
    <Modal open onClose={onClose} title={m ? m.designation : 'Nouveau matériel'}>
      <div className="space-y-3">
        <div><label className="label">Désignation</label><input {...t('designation', 'Ordinateur portable…')} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Catégorie</label><select className="input" value={f.categorie} onChange={(e) => setF({ ...f, categorie: e.target.value })}>{cats.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className="label">Branche</label><select className="input" value={f.branche} onChange={(e) => setF({ ...f, branche: e.target.value })}>{BRANCH_KEYS.map((b) => <option key={b} value={b}>{BRANCHES[b].short}</option>)}</select></div>
          <div><label className="label">N° de série</label><input {...t('numero_serie')} /></div>
          <div><label className="label">État</label><select className="input" value={f.etat} onChange={(e) => setF({ ...f, etat: e.target.value })}>{Object.entries(ETAT_M).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div><label className="label">Valeur d'achat (FCFA)</label><input inputMode="numeric" {...t('valeur')} /></div>
          <div><label className="label">Date d'acquisition</label><input type="date" {...t('date_acquisition')} /></div>
        </div>
        <div><label className="label">Affecté à</label><select className="input" disabled={f.etat === 'REFORME'} value={f.affecte_a ?? ''} onChange={(e) => setF({ ...f, affecte_a: e.target.value })}><option value="">Non affecté</option>{data.personnes.map((p) => <option key={p.id} value={p.id}>{p.nom} · {BRANCHES[p.branche as keyof typeof BRANCHES]?.short}</option>)}</select></div>
        <div className="flex gap-2 pt-1"><Button onClick={go}>Enregistrer</Button><Button variant="ghost" onClick={onClose}>Annuler</Button></div>
      </div>
    </Modal>
  );
}
