/**
 * Suivi des carrières (guide missions RH 3.9 B) : parcours de chaque salarié et propositions
 * d'évolution motivées (poste existant, compétences vérifiées en entretien visé), soumises à l'avis
 * Finances si le salaire change, puis à la décision. Aucune promotion automatique.
 */
import clsx from 'clsx';
import { motion } from 'motion/react';
import { BookOpenCheck, ChevronRight, LogIn, MessageSquareText, Route, Shuffle, Sparkles, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, BrancheBadge, Button, Card, CardTitle, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, fmtDate, fmtFCFA } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type S = Record<string, any>;
const TYPE: Record<string, string> = { PROMOTION: 'Promotion', REVALORISATION: 'Revalorisation salariale' };
const STATUT: Record<string, string> = { AVIS_DAF: 'Avis Finances attendu', A_DECIDER: 'Décision attendue', ACCEPTEE: 'Acceptée', REFUSEE: 'Refusée' };
const anciennete = (debut: string, t: string) => {
  const m = (Number(t.slice(0, 4)) - Number(debut.slice(0, 4))) * 12 + Number(t.slice(5, 7)) - Number(debut.slice(5, 7));
  return m < 12 ? `${Math.max(m, 0)} mois` : `${Math.floor(m / 12)} an${m >= 24 ? 's' : ''}${m % 12 ? ` ${m % 12} mois` : ''}`;
};

export default function Carrieres() {
  const { user } = useAuth();
  const { data, reload } = useApi<{ today: string; limiteEntretien: string; salaries: S[]; propositions: S[]; postes: S[] }>('/carrieres');
  const [parcours, setParcours] = useState<S | null>(null);
  const [proposer, setProposer] = useState<S | null>(null);
  const [prop, setProp] = useState<number | null>(null);
  if (!data) return <Loader />;
  const drh = user?.role === 'DRH';
  const enCours = data.propositions.filter((p) => ['AVIS_DAF', 'A_DECIDER'].includes(p.statut));
  const decidees = data.propositions.filter((p) => !['AVIS_DAF', 'A_DECIDER'].includes(p.statut));
  const courante = data.propositions.find((p) => p.id === prop);

  return (
    <div className="space-y-5">
      <PageHeader title="Carrières" subtitle="Parcours des salariés et évolutions proposées (guide 3.9 B)" />
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3 rounded-2xl border border-white/10 p-4 text-sm text-slate-300">
        <Sparkles className="mt-0.5 h-5 w-5 shrink-0" style={{ color: C.accent }} />
        <p>Aucune promotion automatique. Une évolution se propose vers un <b className="font-semibold text-white">poste existant et autorisé</b>, avec des <b className="font-semibold text-white">compétences vérifiées</b> lors d'un entretien visé de moins de 12 mois. Elle est motivée, puis soumise à validation.</p>
      </motion.div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.2fr]">
        <Card delay={0.05}>
          <CardTitle icon={<TrendingUp className="h-4 w-4" />}>Évolutions proposées</CardTitle>
          {!data.propositions.length ? <Empty>Aucune proposition.</Empty> : (
            <div className="space-y-2">
              {[...enCours, ...decidees].map((p) => (
                <button key={p.id} onClick={() => setProp(p.id)} className="w-full rounded-2xl border border-white/10 p-3 text-left transition hover:bg-white/5">
                  <div className="flex items-center gap-3">
                    <Avatar prenom={p.prenom} nom={p.nom} brancheKey={p.branche} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white">{p.prenom} {p.nom}</div>
                      <div className="text-xs text-slate-400">{TYPE[p.type]} · {p.type === 'PROMOTION' ? p.fonction_proposee : fmtFCFA(p.salaire_propose)}</div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                    {p.statut === 'ACCEPTEE' ? <Badge color={C.green}>Acceptée</Badge> : p.statut === 'REFUSEE' ? <Badge color={C.red}>Refusée</Badge> : <span>{STATUT[p.statut]}</span>}
                    <span>· proposée le {fmtDate(p.propose_le)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
          {!!data.postes.length && (
            <div className="mt-4 border-t border-white/10 pt-3">
              <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Postes ouverts et autorisés</div>
              <ul className="space-y-1 text-sm text-slate-300">{data.postes.map((p) => <li key={p.id} className="flex items-center gap-2"><BrancheBadge value={p.branche} /><span className="min-w-0">{p.intitule}</span></li>)}</ul>
            </div>
          )}
        </Card>

        <Card delay={0.1}>
          <CardTitle icon={<Route className="h-4 w-4" />}>Salariés · {data.salaries.length}</CardTitle>
          <div className="space-y-2">
            {data.salaries.map((s) => {
              const verifie = s.entretien_id && s.date_entretien >= data.limiteEntretien;
              const enCoursP = enCours.some((p) => p.personne_id === s.id);
              return (
                <div key={s.id} className="rounded-2xl border border-white/10 p-3">
                  <div className="flex items-center gap-3">
                    <Avatar prenom={s.prenom} nom={s.nom} brancheKey={s.branche} size={36} />
                    <div className="min-w-0 flex-1">
                      <Link to={`/personnel/${s.id}`} className="text-sm font-semibold text-white hover:underline">{s.prenom} {s.nom}</Link>
                      <div className="text-xs text-slate-400">{s.fonction} · {anciennete(s.date_entree, data.today)}</div>
                    </div>
                    <button onClick={() => setParcours(s)} title="Parcours professionnel" className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"><Route className="h-4 w-4" /></button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                    <span className="flex items-center gap-1"><MessageSquareText className="h-3.5 w-3.5 shrink-0" />{s.date_entretien ? `Entretien visé le ${fmtDate(s.date_entretien)}${s.forts ? ` · ${s.forts} point${s.forts > 1 ? 's' : ''} fort${s.forts > 1 ? 's' : ''}` : ''}` : 'Aucun entretien visé'}</span>
                    {s.formations > 0 && <span className="flex items-center gap-1"><BookOpenCheck className="h-3.5 w-3.5 shrink-0" />{s.formations} formation{s.formations > 1 ? 's' : ''}</span>}
                    {enCoursP && <span className="flex items-center gap-1" style={{ color: C.accent }}><TrendingUp className="h-3.5 w-3.5 shrink-0" />Proposition en cours</span>}
                  </div>
                  {drh && verifie && !enCoursP && <Button variant="secondary" className="mt-3 px-3 py-1.5 text-xs" onClick={() => setProposer(s)}><TrendingUp className="h-3.5 w-3.5" /> Proposer une évolution</Button>}
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {parcours && <Modal open onClose={() => setParcours(null)} title={`Parcours · ${parcours.prenom} ${parcours.nom}`}><Parcours personneId={parcours.id} /></Modal>}
      {proposer && <ProposerModal s={proposer} postes={data.postes} today={data.today} onClose={() => setProposer(null)} onDone={reload} />}
      {courante && <PropositionModal p={courante} today={data.today} onClose={() => setProp(null)} reload={reload} />}
    </div>
  );
}

const GENRE: Record<string, { icon: any; label: string }> = {
  ENTREE: { icon: LogIn, label: 'Entrée' }, MOUVEMENT: { icon: Shuffle, label: 'Mouvement' }, FORMATION: { icon: BookOpenCheck, label: 'Formation' },
  ENTRETIEN: { icon: MessageSquareText, label: 'Entretien' }, PROPOSITION: { icon: TrendingUp, label: 'Évolution' },
};

/** Frise du parcours professionnel (réutilisée dans la fiche personne). */
export function Parcours({ personneId }: { personneId: number }) {
  const { data } = useApi<{ evenements: S[] }>(`/carrieres/personne/${personneId}`);
  if (!data) return <Loader />;
  return (
    <ol className="relative space-y-4 border-l border-white/10 pl-5">
      {data.evenements.map((e, i) => {
        const g = GENRE[e.genre];
        return (
          <li key={i} className="relative">
            <span className="absolute -left-[31px] top-0 grid h-6 w-6 place-items-center rounded-full border border-white/10 bg-ink-800"><g.icon className="h-3.5 w-3.5" style={{ color: C.accent }} /></span>
            <div className="text-xs text-slate-500">{fmtDate(e.date)} · {g.label}</div>
            <div className="text-sm font-medium text-white">{e.titre}</div>
            {e.detail && <div className="text-xs text-slate-400">{e.detail}</div>}
          </li>
        );
      })}
    </ol>
  );
}

export function ParcoursCard({ personneId, delay }: { personneId: number; delay?: number }) {
  return <Card delay={delay}><CardTitle icon={<Route className="h-4 w-4" />} action={<Link to="/carrieres" className="text-xs text-slate-400 hover:text-white">Carrières</Link>}>Parcours professionnel</CardTitle><Parcours personneId={personneId} /></Card>;
}

function ProposerModal({ s, postes, today, onClose, onDone }: { s: S; postes: S[]; today: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ type: postes.length ? 'PROMOTION' : 'REVALORISATION', poste_id: postes[0]?.id ?? '', salaire: s.salaire ?? '', motivation: '', date_effet: today });
  const set = (x: Partial<typeof f>) => setF({ ...f, ...x });
  const hausse = Number(f.salaire) > (s.salaire ?? 0);
  const envoyer = async () => {
    try {
      await api('/carrieres/propositions', { method: 'POST', body: { personne_id: s.id, type: f.type, poste_id: f.type === 'PROMOTION' ? Number(f.poste_id) : null, salaire_propose: f.salaire === '' ? null : Number(f.salaire), motivation: f.motivation, date_effet: f.date_effet } });
      toast('Proposition enregistrée'); onDone(); onClose();
    } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <Modal open onClose={onClose} title={`Proposer une évolution · ${s.prenom} ${s.nom}`}>
      <div className="space-y-3">
        <div className="rounded-xl border border-white/10 p-3 text-xs text-slate-400">Aujourd'hui : <span className="text-slate-200">{s.fonction}</span> · {fmtFCFA(s.salaire)}<br />Compétences vérifiées : entretien visé le {fmtDate(s.date_entretien)}{s.objectifs ? ` · objectifs : ${s.objectifs}` : ''}</div>
        <div className="grid grid-cols-2 gap-2">
          {(['PROMOTION', 'REVALORISATION'] as const).map((k) => (
            <button key={k} disabled={k === 'PROMOTION' && !postes.length} onClick={() => set({ type: k })} className={clsx('rounded-xl border px-3 py-2.5 text-sm font-medium transition disabled:opacity-40', f.type === k ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{TYPE[k]}</button>
          ))}
        </div>
        {f.type === 'PROMOTION' && <div><label className="label">Poste visé (ouvert et autorisé)</label>
          <select className="input" value={f.poste_id} onChange={(e) => set({ poste_id: e.target.value })}>{postes.map((p) => <option key={p.id} value={p.id}>{p.intitule} · {BRANCHES[p.branche as keyof typeof BRANCHES]?.short}</option>)}</select></div>}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div><label className="label">Salaire proposé (FCFA)</label><input type="number" min={0} className="input" value={f.salaire} onChange={(e) => set({ salaire: e.target.value })} /></div>
          <div><label className="label">Date d'effet</label><input type="date" min={today} className="input" value={f.date_effet} onChange={(e) => set({ date_effet: e.target.value })} /></div>
        </div>
        {hausse && <p className="text-xs text-slate-400">Hausse de salaire : la proposition sera soumise à l'avis du DG Finances & Logistique.</p>}
        <div><label className="label">Motivation</label><textarea rows={4} className="input" placeholder="Compétences vérifiées, résultats, besoins du poste visé…" value={f.motivation} onChange={(e) => set({ motivation: e.target.value })} /></div>
        <Button className="w-full justify-center" disabled={f.motivation.trim().length < 30} onClick={envoyer}>Soumettre la proposition</Button>
      </div>
    </Modal>
  );
}

function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return <div><div className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{titre}</div><div className="whitespace-pre-line text-sm text-slate-200">{children}</div></div>;
}

function PropositionModal({ p, today, onClose, reload }: { p: S; today: string; onClose: () => void; reload: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [f, setF] = useState<Record<string, any>>({ avis: 'FAVORABLE', motif_daf: '', decision: 'ACCEPTEE', autorite: 'Direction générale de STYFER GROUPE', motif: '', concertation: '', decide_le: today });
  const set = (x: Record<string, any>) => setF({ ...f, ...x });
  const agir = async (action: string, body: Record<string, any>, msg: string) => {
    try { await api(`/carrieres/propositions/${p.id}/${action}`, { method: 'POST', body }); toast(msg); reload(); } catch (e) { toast((e as Error).message, false); }
  };
  const choix = (vals: [string, string][], k: string) => (
    <div className="grid grid-cols-2 gap-2">{vals.map(([v, l]) => <button key={v} onClick={() => set({ [k]: v })} className={clsx('rounded-xl border px-3 py-2.5 text-sm font-medium transition', f[k] === v ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{l}</button>)}</div>
  );
  return (
    <Modal open onClose={onClose} title={`${TYPE[p.type]} · ${p.prenom} ${p.nom}`} wide>
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 p-3"><div className="text-xs text-slate-500">Aujourd'hui</div><div className="text-sm font-medium text-white">{p.fonction_actuelle}</div><div className="text-xs text-slate-400">{BRANCHES[p.branche_actuelle as keyof typeof BRANCHES]?.short} · {fmtFCFA(p.salaire_actuel)}</div></div>
          <div className="rounded-2xl border border-accent-400/30 p-3"><div className="text-xs text-slate-500">Proposé · effet le {fmtDate(p.date_effet)}</div><div className="text-sm font-medium text-white">{p.fonction_proposee}</div><div className="text-xs text-slate-400">{BRANCHES[p.branche_proposee as keyof typeof BRANCHES]?.short} · {fmtFCFA(p.salaire_propose)}</div></div>
        </div>
        <Bloc titre={`Motivation · ${p.propose_par} · ${fmtDate(p.propose_le)}`}>{p.motivation}</Bloc>
        <Bloc titre="Compétences vérifiées">Entretien d'évaluation visé du {fmtDate(p.entretien_date)}{p.entretien_periode ? ` (${p.entretien_periode})` : ''}</Bloc>

        {p.statut === 'AVIS_DAF' && (user?.role === 'DAF' ? (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">Avis finances : incidence salariale de {fmtFCFA((p.salaire_propose ?? 0) - (p.salaire_actuel ?? 0))} par mois</div>
            {choix([['FAVORABLE', 'Favorable'], ['DEFAVORABLE', 'Défavorable']], 'avis')}
            <textarea rows={2} className="input" placeholder={f.avis === 'DEFAVORABLE' ? 'Motif (obligatoire)' : 'Observation (facultatif)'} value={f.motif_daf} onChange={(e) => set({ motif_daf: e.target.value })} />
            <Button disabled={f.avis === 'DEFAVORABLE' && !f.motif_daf.trim()} onClick={() => agir('avis', { avis: f.avis, motif: f.motif_daf }, 'Avis rendu')}>Rendre l'avis</Button>
          </div>
        ) : <p className="text-sm text-slate-400">En attente de l'avis du DG Finances & Logistique.</p>)}
        {p.avis_daf && <Bloc titre={`Avis Finances · ${fmtDate(p.avis_daf_le)}`}><span style={{ color: p.avis_daf === 'FAVORABLE' ? C.green : C.red }}>{p.avis_daf === 'FAVORABLE' ? 'Favorable' : 'Défavorable'}</span>{p.avis_daf_motif ? ` · ${p.avis_daf_motif}` : ''}</Bloc>}

        {p.statut === 'A_DECIDER' && (user?.role === 'DRH' ? (
          <div className="space-y-3 rounded-2xl border border-white/10 p-4">
            <div className="text-sm font-semibold text-white">Décision de l'autorité habilitée</div>
            {choix([['ACCEPTEE', 'Acceptée'], ['REFUSEE', 'Refusée']], 'decision')}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className="label">Autorité</label><input className="input" value={f.autorite} onChange={(e) => set({ autorite: e.target.value })} /></div>
              <div><label className="label">Date de la décision</label><input type="date" className="input" min={p.propose_le} max={today} value={f.decide_le} onChange={(e) => set({ decide_le: e.target.value })} /></div>
            </div>
            <textarea rows={2} className="input" placeholder={f.decision === 'REFUSEE' ? 'Motif du refus (obligatoire)' : 'Observations (facultatif)'} value={f.motif} onChange={(e) => set({ motif: e.target.value })} />
            {p.avis_daf === 'DEFAVORABLE' && f.decision === 'ACCEPTEE' && <textarea rows={2} className="input" placeholder="Avis Finances défavorable : résultat de la concertation entre les deux directeurs (obligatoire)" value={f.concertation} onChange={(e) => set({ concertation: e.target.value })} />}
            {f.decision === 'ACCEPTEE' && <p className="text-xs text-slate-400">Une fois acceptée, la fiche est mise à jour (poste, branche, salaire) et le mouvement est inscrit au dossier.</p>}
            <Button onClick={() => agir('decider', { decision: f.decision, autorite: f.autorite, motif: f.motif, concertation: f.concertation, decide_le: f.decide_le }, 'Décision enregistrée')}>Enregistrer la décision</Button>
          </div>
        ) : <p className="text-sm text-slate-400">En attente de la décision.</p>)}
        {p.decide_le && <Bloc titre={`Décision · ${fmtDate(p.decide_le)}`}><span style={{ color: p.statut === 'ACCEPTEE' ? C.green : C.red }}>{STATUT[p.statut]}</span> par {p.autorite}{p.decision_motif ? `\n${p.decision_motif}` : ''}{p.concertation ? `\nConcertation : ${p.concertation}` : ''}</Bloc>}
      </div>
    </Modal>
  );
}
