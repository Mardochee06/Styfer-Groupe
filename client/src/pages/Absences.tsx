import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, Paperclip, Plus, Send, ThumbsDown, ThumbsUp, Wallet, X } from 'lucide-react';
import { useState } from 'react';
import { Avatar, Badge, BrancheBadge, Button, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate } from '../lib/constants';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { C } from '../lib/theme';

export const ABS_STATUT: Record<string, { label: string; color: string }> = {
  SOUMISE: { label: 'Soumise', get color() { return C.slate; } },
  ANALYSE_RH: { label: 'Analyse RH', get color() { return C.accent; } },
  AVIS_DAF: { label: 'Avis Finances', get color() { return C.accent; } },
  AVIS_FAVORABLE: { label: 'Avis favorable', get color() { return C.green; } },
  AVIS_DEFAVORABLE: { label: 'Avis défavorable', get color() { return C.orange; } },
  VALIDEE: { label: 'Validée', get color() { return C.green; } },
  REFUSEE: { label: 'Refusée', get color() { return C.red; } },
};

const COLONNES = [
  { titre: '1 · Demandes reçues', statuts: ['SOUMISE'], desc: 'Déclarées par le collaborateur ou son responsable' },
  { titre: '2 · Analyse RH', statuts: ['ANALYSE_RH'], desc: 'Vérification du dossier et des justificatifs' },
  { titre: '3 · Avis Finances & Logistique', statuts: ['AVIS_DAF'], desc: "Si l'absence touche la logistique ou le budget" },
  { titre: '4 · Décision', statuts: ['AVIS_FAVORABLE', 'AVIS_DEFAVORABLE'], desc: 'Validation par l’autorité habilitée' },
  { titre: '5 · Clôturées', statuts: ['VALIDEE', 'REFUSEE'], desc: 'Archivées, registre de présence mis à jour' },
];

export default function Absences() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, reload } = useApi<any[]>('/absences');
  const [detail, setDetail] = useState<any | null>(null);
  const [nouvelle, setNouvelle] = useState(false);

  if (!data) return <Loader />;

  const act = async (a: any, action: string, msg: string) => {
    try {
      await api(`/absences/${a.id}/action`, { method: 'POST', body: { action } });
      toast(msg);
      setDetail(null);
      reload();
    } catch (e) {
      toast((e as Error).message, false);
    }
  };

  const actions = (a: any) => {
    const r = user?.role;
    const btns: React.ReactNode[] = [];
    if (r === 'DRH' && a.statut === 'SOUMISE') btns.push(<Button key="an" variant="ghost" onClick={() => act(a, 'analyser', 'Demande prise en charge')}><ArrowRight className="h-4 w-4" /> Analyser</Button>);
    if (r === 'DRH' && a.statut === 'ANALYSE_RH') btns.push(<Button key="tr" variant="secondary" onClick={() => act(a, 'transmettre_daf', 'Transmise à la Direction Finances')}><Send className="h-4 w-4" /> Avis Finances</Button>);
    if (r === 'DAF' && a.statut === 'AVIS_DAF') {
      btns.push(<Button key="af" variant="secondary" onClick={() => act(a, 'avis_favorable', 'Avis favorable transmis')}><ThumbsUp className="h-4 w-4" /> Favorable</Button>);
      btns.push(<Button key="ad" variant="danger" onClick={() => act(a, 'avis_defavorable', 'Avis défavorable transmis')}><ThumbsDown className="h-4 w-4" /> Défavorable</Button>);
    }
    if (r === 'DRH' && ['SOUMISE', 'ANALYSE_RH', 'AVIS_FAVORABLE', 'AVIS_DEFAVORABLE'].includes(a.statut)) {
      btns.push(<Button key="v" onClick={() => act(a, 'valider', 'Absence validée · registre de présence mis à jour')}><Check className="h-4 w-4" /> Valider</Button>);
      btns.push(<Button key="r" variant="danger" onClick={() => act(a, 'refuser', 'Demande refusée')}><X className="h-4 w-4" /> Refuser</Button>);
    }
    return btns;
  };

  return (
    <>
      <PageHeader title="Absences & congés" subtitle="Circuit de validation à deux directeurs, tel que décrit dans le guide des procédures RH (mission 3.7)">
        <Button onClick={() => setNouvelle(true)}><Plus className="h-4 w-4" /> Déclarer une absence</Button>
      </PageHeader>

      {user?.role === 'DAF' && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl border border-accent-400/30 bg-accent-400/10 p-4 text-sm text-slate-200">
          <Wallet className="h-5 w-5 text-accent-400" /> Connecté en tant que <b className="text-white">DG Finances & Logistique</b> : vous donnez votre avis sur les demandes à l'étape 3.
        </div>
      )}

      <div className="grid gap-4 overflow-x-auto pb-2 lg:grid-cols-5">
        {COLONNES.map((c, ci) => {
          const items = data.filter((a) => c.statuts.includes(a.statut));
          return (
            <motion.div key={c.titre} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: ci * 0.07 }} className="flex min-w-[260px] flex-col lg:min-w-0">
              <div className="mb-3 px-1 lg:min-h-[5.5rem]">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold leading-snug text-white">{c.titre}</h3>
                  <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-white/10 px-1.5 text-xs text-slate-300">{items.length}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">{c.desc}</p>
              </div>
              <div className="glass min-h-[200px] flex-1 space-y-3 bg-white/[0.02] p-2">
                {items.length === 0 && (
                  <div className="grid h-full min-h-[180px] place-items-center rounded-xl border border-dashed border-white/10 text-xs text-slate-500">Aucune demande</div>
                )}
                <AnimatePresence>
                  {items.map((a) => (
                    <motion.button layout key={a.id} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                      onClick={() => setDetail(a)}
                      className="block w-full rounded-xl border border-white/10 bg-ink-800/80 p-3 text-left transition hover:border-accent-400/40 hover:shadow-[0_0_24px_-8px_rgba(var(--accent-rgb),.5)]">
                      <div className="flex items-start gap-2">
                        <Avatar prenom={a.prenom} nom={a.nom} brancheKey={a.branche} size={30} />
                        <div className="min-w-0 flex-1"><div className="text-sm font-medium leading-tight text-white">{a.prenom} {a.nom}</div><div className="text-[11px] text-slate-500">{a.type} · {a.jours} j</div></div>
                      </div>
                      <div className="mt-2 text-xs text-slate-400">
                        {a.date_debut === a.date_fin
                          ? <span className="whitespace-nowrap">Le {fmtDate(a.date_debut)}</span>
                          : <><span className="whitespace-nowrap">{fmtDate(a.date_debut)} →</span> <span className="whitespace-nowrap">{fmtDate(a.date_fin)}</span></>}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Badge color={ABS_STATUT[a.statut].color}>{ABS_STATUT[a.statut].label}</Badge>
                        {a.justificatif && <Badge color={C.slate}><Paperclip className="h-3 w-3" /> Justifiée</Badge>}
                        {a.impact_finances && <Badge color={C.accent}><Wallet className="h-3 w-3" /> Logistique</Badge>}
                      </div>
                    </motion.button>
                  ))}
                </AnimatePresence>
              </div>
            </motion.div>
          );
        })}
      </div>

      <Modal open={!!detail} onClose={() => setDetail(null)} title="Demande d'absence">
        {detail && (
          <div>
            <div className="flex items-center gap-3">
              <Avatar prenom={detail.prenom} nom={detail.nom} brancheKey={detail.branche} size={48} />
              <div className="flex-1"><div className="font-semibold text-white">{detail.prenom} {detail.nom}</div><div className="text-xs text-slate-400">{detail.fonction}</div></div>
              <BrancheBadge value={detail.branche} />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm">
              <div><div className="text-xs text-slate-500">Type</div><div className="text-white">{detail.type}</div></div>
              <div><div className="text-xs text-slate-500">Période</div><div className="text-white">{fmtDate(detail.date_debut)} → {fmtDate(detail.date_fin)}</div></div>
              <div className="col-span-2"><div className="text-xs text-slate-500">Motif</div><div className="text-white">{detail.motif || '—'}</div></div>
            </div>
            <h4 className="mb-3 mt-5 text-xs font-semibold uppercase tracking-wider text-slate-400">Historique du circuit</h4>
            <div className="relative space-y-3 pl-6 before:absolute before:bottom-1 before:left-[7px] before:top-1 before:w-px before:bg-white/15">
              {detail.historique.map((h: any, i: number) => (
                <div key={i} className="relative">
                  <span className="absolute -left-6 top-1 h-3.5 w-3.5 rounded-full border-2 border-ink-800" style={{ background: ABS_STATUT[h.etape]?.color, boxShadow: `0 0 10px ${ABS_STATUT[h.etape]?.color}` }} />
                  <div className="text-sm text-white">{ABS_STATUT[h.etape]?.label} <span className="text-slate-500">· {h.par} · {fmtDate(h.date)}</span></div>
                  {h.note && <div className="text-xs text-slate-400">{h.note}</div>}
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-2">{actions(detail).length ? actions(detail) : <span className="text-xs text-slate-500">Aucune action possible pour votre rôle à cette étape.</span>}</div>
          </div>
        )}
      </Modal>

      <Modal open={nouvelle} onClose={() => setNouvelle(false)} title="Déclarer une absence">
        <NouvelleAbsence onDone={() => { setNouvelle(false); reload(); toast('Demande enregistrée et transmise aux RH'); }} />
      </Modal>
    </>
  );
}

function NouvelleAbsence({ onDone }: { onDone: () => void }) {
  const { data: personnes } = useApi<any[]>('/personnes');
  const toast = useToast();
  const [f, setF] = useState<any>({ type: 'Congé', justificatif: false, impact_finances: false });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api('/absences', { method: 'POST', body: { ...f, personne_id: Number(f.personne_id) } });
      onDone();
    } catch (err) {
      toast((err as Error).message, false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div><label className="label">Collaborateur</label>
        <select required className="input" value={f.personne_id ?? ''} onChange={(e) => setF({ ...f, personne_id: e.target.value })}>
          <option value="">Choisir…</option>
          {personnes?.map((p) => <option key={p.id} value={p.id}>{p.nom} {p.prenom} · {p.fonction}</option>)}
        </select>
      </div>
      <div><label className="label">Type</label>
        <select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{['Congé', 'Absence justifiée', 'Maladie', 'Autorisation'].map((t) => <option key={t}>{t}</option>)}</select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label">Du</label><input required type="date" className="input [color-scheme:dark]" value={f.date_debut ?? ''} onChange={(e) => setF({ ...f, date_debut: e.target.value, date_fin: f.date_fin || e.target.value })} /></div>
        <div><label className="label">Au</label><input required type="date" className="input [color-scheme:dark]" value={f.date_fin ?? ''} onChange={(e) => setF({ ...f, date_fin: e.target.value })} /></div>
      </div>
      <div><label className="label">Motif (factuel, sans détail médical)</label><input className="input" value={f.motif ?? ''} onChange={(e) => setF({ ...f, motif: e.target.value })} /></div>
      <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" className="accent-amber-400" checked={f.justificatif} onChange={(e) => setF({ ...f, justificatif: e.target.checked })} /> Justificatif reçu</label>
      <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" className="accent-amber-400" checked={f.impact_finances} onChange={(e) => setF({ ...f, impact_finances: e.target.checked })} /> Impact sur la logistique ou le budget (avis du DG Finances)</label>
      <div className="flex justify-end"><Button>Soumettre la demande</Button></div>
    </form>
  );
}
