import clsx from 'clsx';
import { motion } from 'motion/react';
import { Award, CalendarCheck, CheckCircle2, ClipboardPen, GraduationCap, Medal, ThumbsDown, ThumbsUp, TrendingDown, TrendingUp, Users } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from 'recharts';
import { Frise, Legende, SuiviPanel } from '../components/SuiviHebdo';
import { Avatar, Badge, BrancheBadge, Button, Card, CardTitle, Counter, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, fmtDate, fmtShort } from '../lib/constants';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { C, isLight } from '../lib/theme';

type Critere = { key: string; label: string; poids: number };
// Vert ≥ 15, bleu ≥ 10 (au-dessus de la moyenne), rouge sous 10
const scoreColor = (s: number | null) => (s == null ? C.slate : s >= 15 ? C.green : s >= 10 ? C.accent : C.red);
const COURT: Record<string, string> = { discipline: 'Discipline', comportement: 'Comportement', technique: 'Technique', apprentissage: 'Apprentissage', equipe: 'Équipe', initiative: 'Initiative', qualite: 'Qualité' };
const DECISION_COLOR: Record<string, string> = { get Recruter() { return C.green; }, get Prolonger() { return C.accent; }, get 'Ne pas retenir'() { return C.red; } };

export default function Stage() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, reload } = useApi<any>('/stage');
  const [br, setBr] = useState<string | null>(null);
  const [evalFor, setEvalFor] = useState<any | null>(null);
  const [decFor, setDecFor] = useState<any | null>(null);
  const [suiviFor, setSuiviFor] = useState<any | null>(null);
  const [params] = useSearchParams();
  const suiviRef = useRef<HTMLDivElement>(null);
  // Depuis « À traiter aujourd'hui » : amener la carte des fiches manquantes à l'écran
  useEffect(() => {
    if (data && params.get('suivi') === 'manquants') setTimeout(() => suiviRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }, [!!data]); // eslint-disable-line

  const list = useMemo(() => {
    if (!data) return [];
    return [...data.stagiaires].filter((s: any) => !br || s.branche === br)
      .sort((a: any, b: any) => Number(!!b.finale) - Number(!!a.finale)
        || (b.finale?.score ?? b.intermediaire?.score ?? 0) - (a.finale?.score ?? a.intermediaire?.score ?? 0));
  }, [data, br]);

  if (!data) return <Loader />;
  const st = data.stagiaires;
  const finales = st.filter((s: any) => s.finale);
  const moy = finales.length ? finales.reduce((a: number, s: any) => a + s.finale.score, 0) / finales.length : 0;
  const recrues = st.filter((s: any) => s.decision?.proposition === 'Recruter').length;
  const t = new Date(data.today).getTime();
  const debut = new Date(data.calendrier[0].debut).getTime();
  const fin = new Date(data.calendrier.at(-1).fin).getTime();
  const progress = Math.min(1, Math.max(0, (t - debut) / (fin - debut)));

  const recue = (s: any) => s.suivis.some((x: any) => x.semaine === data.semaineDue);
  const manquants = st.filter((s: any) => !recue(s) && s.situation !== 'Sorti');
  const stageEnCours = data.semaines.length > 0 && data.semaineDue <= '2027-09-27';
  const canSaisir = user?.role === 'DRH' || user?.role === 'SECRETARIAT';

  const nEvalues = list.filter((s: any) => s.finale).length;
  // Pastille de rang : seuls les stagiaires évalués sont classés
  const rang = (s: any, i: number) => (
    <span className={clsx('grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold',
      !s.finale ? 'text-slate-600' : i === 0 && !br ? 'bg-accent-500 text-on-accent' : i < 3 && !br ? 'bg-accent-400/20 text-accent-300' : 'bg-white/5 text-slate-400')}>
      {s.finale ? i + 1 : '–'}
    </span>
  );
  const separateur = (n: number) => `En attente d'évaluation finale (${n}) · classés selon la note intermédiaire`;

  const avis = async (s: any, a: 'FAVORABLE' | 'DEFAVORABLE') => {
    await api(`/stage/decisions/${s.id}/avis`, { method: 'POST', body: { avis: a } });
    toast(`Avis budgétaire ${a.toLowerCase()} enregistré`);
    reload();
  };
  const statuer = async (s: any, statut: 'VALIDEE' | 'REJETEE') => {
    try {
      await api(`/stage/decisions/${s.id}/statut`, { method: 'POST', body: { statut } });
      toast(statut === 'VALIDEE' ? 'Décision validée' : 'Décision rejetée');
      reload();
    } catch (e) {
      toast((e as Error).message, false);
    }
  };

  const decisionInfo = (s: any) => (
    s.decision ? (
                      <div className="space-y-1">
                        <Badge color={DECISION_COLOR[s.decision.proposition]}>{s.decision.proposition}{s.decision.statut === 'VALIDEE' && ' ✓'}</Badge>
                        {s.decision.proposition === 'Recruter' && (
                          <div className="whitespace-nowrap text-[11px] text-slate-500">Budget : <span className={s.decision.avis_budget === 'FAVORABLE' ? 'text-emerald-300' : s.decision.avis_budget === 'DEFAVORABLE' ? 'text-red-300' : 'text-amber-300'}>{s.decision.avis_budget === 'EN_ATTENTE' ? 'en attente' : s.decision.avis_budget.toLowerCase()}</span></div>
                        )}
                        {s.decision.statut !== 'PROPOSEE' && <div className="text-[11px] text-slate-500">{s.decision.statut === 'VALIDEE' ? 'Décision validée' : 'Rejetée'}</div>}
                      </div>
                    ) : <span className="text-xs text-slate-600">—</span>
  );
  /** `compact` : boutons Évaluer/Décider en icônes seules (tableau), libellés au survol */
  const actions = (s: any, compact = false) => (
    <>
                      {user?.role === 'DRH' && <Button variant="ghost" title="Évaluer" className={clsx('py-1 text-xs', compact ? 'px-2' : 'px-2.5')} onClick={() => setEvalFor(s)}><ClipboardPen className="h-3.5 w-3.5" />{!compact && ' Évaluer'}</Button>}
                      {user?.role === 'DRH' && s.finale && <Button variant="ghost" title="Décider" className={clsx('py-1 text-xs', compact ? 'px-2' : 'px-2.5')} onClick={() => setDecFor(s)}><GraduationCap className="h-3.5 w-3.5" />{!compact && ' Décider'}</Button>}
                      {user?.role === 'DAF' && s.decision?.proposition === 'Recruter' && s.decision.avis_budget === 'EN_ATTENTE' && (
                        <>
                          <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => avis(s, 'FAVORABLE')}><ThumbsUp className="h-3.5 w-3.5" /> Budget OK</Button>
                          <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => avis(s, 'DEFAVORABLE')}><ThumbsDown className="h-3.5 w-3.5" /></Button>
                        </>
                      )}
                      {user?.role === 'DRH' && s.decision?.statut === 'PROPOSEE' && <Button className="px-2.5 py-1 text-xs" onClick={() => statuer(s, 'VALIDEE')}><CheckCircle2 className="h-3.5 w-3.5" /> Valider</Button>}
    </>
  );

  return (
    <>
      <PageHeader title="Stage vacances 2027" subtitle="Juillet → septembre · grille d'évaluation pondérée (section 8.3) · décisions de recrutement d'octobre" />

      {/* Frise chronologique */}
      <Card className="mb-6 overflow-hidden">
        <div className="relative">
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 sm:gap-2 lg:grid-cols-6">
            {data.calendrier.map((c: any, i: number) => {
              const passe = new Date(c.fin).getTime() < t;
              const encours = new Date(c.debut).getTime() <= t && new Date(c.fin).getTime() >= t;
              return (
                <motion.div key={c.phase} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
                  className={clsx('flex items-center gap-3 rounded-xl border px-3 py-2.5 sm:block sm:p-3', encours ? clsx('border-accent-400/50 bg-accent-400/10', !isLight() && 'shadow-[0_0_30px_-10px_rgba(var(--accent-rgb),.8)]') : passe ? 'border-emerald-400/20 bg-emerald-400/5' : 'border-white/10 bg-white/[0.02]')}>
                  <div className={clsx('w-16 shrink-0 text-[10px] font-semibold uppercase tracking-wider sm:w-auto', encours ? 'text-accent-300' : passe ? 'text-emerald-300' : 'text-slate-500')}>
                    {encours ? '● En cours' : passe ? '✓ Terminé' : 'À venir'}
                  </div>
                  <div className="min-w-0 flex-1 text-xs font-medium leading-snug text-white sm:mt-1 md:text-sm">{c.phase}</div>
                  <div className="shrink-0 text-[11px] text-slate-500 sm:mt-1">{fmtShort(c.debut)} → {fmtShort(c.fin)}</div>
                </motion.div>
              );
            })}
          </div>
          <div className="relative mt-4 hidden h-1.5 rounded-full bg-white/10 sm:block">
            <motion.div initial={{ width: 0 }} animate={{ width: `${progress * 100}%` }} transition={{ duration: 1.5, ease: 'easeOut' }}
              className="h-full rounded-full bg-gradient-to-r from-accent-600 via-accent-500 to-accent-300 shadow-[0_0_14px_rgba(var(--accent-rgb),.8)]" />
            <motion.div initial={{ left: 0 }} animate={{ left: `${progress * 100}%` }} transition={{ duration: 1.5, ease: 'easeOut' }}
              className="absolute -top-1.5 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white bg-accent-400 shadow-[0_0_16px_rgb(var(--accent-rgb))]" />
          </div>
        </div>
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {[
          { icon: Users, label: 'Stagiaires', v: st.length, get c() { return C.accent; } },
          { icon: ClipboardPen, label: 'Évaluations finales', v: finales.length, s: ` / ${st.length}`, get c() { return C.accent; } },
          { icon: Award, label: 'Moyenne finale', v: moy, d: 1, s: ' /20', get c() { return C.accent; } },
          { icon: Medal, label: 'Propositions de recrutement', v: recrues, get c() { return C.accent; } },
        ].map((k, i) => (
          <Card key={k.label} delay={i * 0.05} className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: `${k.c}1f`, color: k.c, boxShadow: isLight() ? undefined : `0 0 18px -6px ${k.c}` }}><k.icon className="h-5 w-5" /></div>
            <div><div className="whitespace-nowrap font-display text-2xl font-bold text-white"><Counter value={k.v} decimals={k.d ?? 0} suffix={k.s ?? ''} /></div><div className="text-xs text-slate-400">{k.label}</div></div>
          </Card>
        ))}
      </div>

      {stageEnCours && (
        <div ref={suiviRef} className="mb-6 scroll-mt-20">
        <Card>
          <CardTitle icon={<CalendarCheck className="h-4 w-4" />} action={<span className="whitespace-nowrap text-xs text-slate-400"><b className="font-display text-base text-white">{st.length - manquants.length}</b> / {st.length} reçues</span>}>
            Suivi hebdomadaire · semaine du {fmtDate(data.semaineDue)}
          </CardTitle>
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div initial={{ width: 0 }} animate={{ width: `${((st.length - manquants.length) / Math.max(1, st.length)) * 100}%` }} transition={{ duration: 1 }} className="h-full rounded-full bg-accent-500" />
          </div>
          {manquants.length ? (
            <>
              <div className="mb-2 text-xs text-slate-400">{manquants.length > 1 ? `${manquants.length} fiches à réclamer aux tuteurs puis à saisir :` : 'Une fiche à réclamer au tuteur puis à saisir :'}</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {manquants.map((s: any) => (
                  <button key={s.id} onClick={() => setSuiviFor(s)} className="flex items-center gap-3 rounded-xl border border-amber-400/25 bg-amber-400/5 p-2.5 text-left transition hover:border-amber-400/50">
                    <Avatar prenom={s.prenom} nom={s.nom} brancheKey={s.branche} size={32} photo={s.photo_mini} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm leading-tight text-white">{s.prenom} {s.nom}</div>
                      <div className="mt-0.5 text-[11px] text-slate-500">Tuteur : {s.tuteur_prenom} {s.tuteur_nom}</div>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-accent-400">{canSaisir ? 'Saisir' : 'Voir'}</span>
                  </button>
                ))}
              </div>
            </>
          ) : <div className="text-sm text-slate-400">Toutes les fiches de la semaine sont reçues.</div>}
          <div className="mt-4 border-t border-white/5 pt-3"><Legende /></div>
        </Card>
        </div>
      )}

      <div className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
        <button onClick={() => setBr(null)} className={clsx('shrink-0 rounded-full border px-3 py-1 text-xs', !br ? 'border-accent-400/50 bg-accent-400/15 text-accent-200' : 'border-white/10 text-slate-400')}>Toutes les branches</button>
        {BRANCH_KEYS.filter((b) => b !== 'DIRECTION').map((b) => (
          <button key={b} onClick={() => setBr(br === b ? null : b)} className="shrink-0 rounded-full border px-3 py-1 text-xs transition"
            style={br === b ? { borderColor: `${BRANCHES[b].color}80`, background: `${BRANCHES[b].color}22`, color: BRANCHES[b].color } : { borderColor: 'rgba(255,255,255,.1)', get color() { return C.slate; } }}>{BRANCHES[b].short}</button>
        ))}
      </div>

      {/* Classement : cartes sur téléphone */}
      <div className="space-y-2 lg:hidden">
        {list.map((s: any, i: number) => (
          <div key={s.id}>
          {i === nEvalues && nEvalues < list.length && <div className="px-1 pb-1 pt-3 text-xs font-medium text-slate-500">{separateur(list.length - nEvalues)}</div>}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} className="glass p-3">
            <div className="flex items-center gap-3">
              {rang(s, i)}
              <Link to={`/personnel/${s.id}`} className="flex min-w-0 flex-1 items-center gap-2">
                <Avatar prenom={s.prenom} nom={s.nom} brancheKey={s.branche} size={36} photo={s.photo_mini} />
                <div className="min-w-0"><div className="text-sm font-medium leading-tight text-white">{s.prenom} {s.nom}</div><div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{s.formation}</div></div>
              </Link>
              <div className="text-right">
                {s.finale ? <div className="font-display text-xl font-bold text-white">{s.finale.score.toFixed(1).replace('.', ',')}<span className="text-xs font-medium text-slate-500">/20</span></div> : <Badge color={C.amber}>À évaluer</Badge>}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 pl-10 text-xs text-slate-400">
              <BrancheBadge value={s.branche} />
              <span>Assiduité {s.assiduite != null ? String(s.assiduite).replace('.', ',') : '—'} %</span>
              {s.intermediaire && <span>Interm. {s.intermediaire.score.toFixed(1).replace('.', ',')}</span>}
            </div>
            <div className="mt-2 flex items-center gap-2 pl-10 text-xs text-slate-500">Suivi <Frise semaines={data.semaines} suivis={s.suivis} onClick={() => setSuiviFor(s)} /></div>
            {(s.decision || user?.role === 'DRH' || user?.role === 'DAF') && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pl-10 pt-3">
                <div>{decisionInfo(s)}</div>
                <div className="flex flex-wrap justify-end gap-1.5">{actions(s)}</div>
              </div>
            )}
          </motion.div>
          </div>
        ))}
      </div>

      {/* Classement : tableau sur grand écran */}
      <div className="glass hidden overflow-x-auto lg:block">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-slate-500">
            {['#', 'Stagiaire', 'Branche · tuteur', 'Assiduité', 'Interméd.', 'Finale', 'Décision', ''].map((h) => <th key={h} className="whitespace-nowrap px-3 py-3 font-medium">{h}</th>)}
          </tr></thead>
          <tbody>
            {list.map((s: any, i: number) => {
              const evo = s.finale && s.intermediaire ? s.finale.score - s.intermediaire.score : null;
              return (
                <Fragment key={s.id}>
                {i === nEvalues && nEvalues < list.length && (
                  <tr><td colSpan={8} className="border-b border-white/5 bg-white/[0.02] px-3 py-2 text-xs font-medium text-slate-500">{separateur(list.length - nEvalues)}</td></tr>
                )}
                <motion.tr initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="border-b border-white/5 hover:bg-white/[0.03]">
                  <td className="px-3 py-3">{rang(s, i)}</td>
                  <td className="px-3 py-3">
                    <Link to={`/personnel/${s.id}`} className="flex items-center gap-2 hover:text-accent-300">
                      <Avatar prenom={s.prenom} nom={s.nom} brancheKey={s.branche} size={34} photo={s.photo_mini} />
                      <div className="min-w-[150px]"><div className="whitespace-nowrap font-medium text-white">{s.prenom} {s.nom}</div><div className="line-clamp-1 text-xs text-slate-500">{s.formation}</div></div>
                    </Link>
                  </td>
                  <td className="px-3 py-3"><BrancheBadge value={s.branche} /><div className="mt-1 whitespace-nowrap text-xs text-slate-500">{s.tuteur_prenom} {s.tuteur_nom}</div></td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-300">
                    {s.assiduite != null ? String(s.assiduite).replace('.', ',') : '—'} %
                    <div><Frise compact semaines={data.semaines} suivis={s.suivis} onClick={() => setSuiviFor(s)} /></div>
                  </td>
                  <td className="px-3 py-3"><ScoreBar v={s.intermediaire?.score ?? null} /></td>
                  <td className="px-3 py-3">
                    {s.finale ? <ScoreBar v={s.finale.score} /> : <Badge color={C.amber}>À évaluer</Badge>}
                    {evo != null && (
                      <span title="Évolution depuis l'évaluation intermédiaire" className={clsx('mt-1 inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold', evo >= 0 ? 'text-emerald-300' : 'text-red-300')}>
                        {evo >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}{evo > 0 ? '+' : ''}{evo.toFixed(1).replace('.', ',')}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {decisionInfo(s)}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-1.5">{actions(s, true)}</div>
                  </td>
                </motion.tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal open={!!evalFor} onClose={() => setEvalFor(null)} title={evalFor ? `Évaluer ${evalFor.prenom} ${evalFor.nom}` : ''} wide>
        {evalFor && <Evaluation s={evalFor} criteres={data.criteres} onDone={() => { setEvalFor(null); reload(); }} />}
      </Modal>
      <Modal open={!!suiviFor} onClose={() => setSuiviFor(null)} title={suiviFor ? `Suivi hebdomadaire · ${suiviFor.prenom} ${suiviFor.nom}` : ''} wide>
        {suiviFor && <SuiviPanel s={suiviFor} semaines={data.semaines} canEdit={canSaisir} onSaved={reload} />}
      </Modal>
      <Modal open={!!decFor} onClose={() => setDecFor(null)} title={decFor ? `Proposition pour ${decFor.prenom} ${decFor.nom}` : ''}>
        {decFor && <Decision s={decFor} onDone={() => { setDecFor(null); reload(); }} />}
      </Modal>
    </>
  );
}

function ScoreBar({ v }: { v: number | null }) {
  if (v == null) return <span className="text-xs text-slate-600">—</span>;
  const c = scoreColor(v);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-white/10">
        <motion.div initial={{ width: 0 }} animate={{ width: `${(v / 20) * 100}%` }} transition={{ duration: 0.9 }} className="h-full rounded-full" style={{ background: c, boxShadow: isLight() ? undefined : `0 0 8px ${c}` }} />
      </div>
      <span className="font-display text-sm font-semibold text-white">{v.toFixed(1).replace('.', ',')}</span>
    </div>
  );
}

function Evaluation({ s, criteres, onDone }: { s: any; criteres: Critere[]; onDone: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<'INTERMEDIAIRE' | 'FINALE'>(s.finale || !s.intermediaire ? 'FINALE' : 'FINALE');
  const base = (type === 'FINALE' ? s.finale : s.intermediaire) ?? {};
  const [notes, setNotes] = useState<Record<string, number>>(() => Object.fromEntries(criteres.map((c) => [c.key, base[c.key] ?? 12])));
  const [commentaire, setCommentaire] = useState(base.commentaire ?? '');
  const score = criteres.reduce((a, c) => a + notes[c.key] * c.poids, 0) / 100;
  const color = scoreColor(score);

  const save = async () => {
    await api('/stage/evaluations', { method: 'PUT', body: { personne_id: s.id, type, ...notes, commentaire } });
    toast(`Évaluation enregistrée : ${score.toFixed(1)}/20`);
    onDone();
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
      <div className="space-y-4">
        <div className="flex rounded-xl border border-white/10 p-0.5">
          {(['INTERMEDIAIRE', 'FINALE'] as const).map((t) => (
            <button key={t} onClick={() => setType(t)} className={clsx('flex-1 rounded-lg py-1.5 text-sm', type === t ? 'bg-white/10 text-white' : 'text-slate-400')}>{t === 'FINALE' ? 'Évaluation finale (sept.)' : 'Intermédiaire (août)'}</button>
          ))}
        </div>
        {criteres.map((c) => (
          <div key={c.key}>
            <div className="mb-1 flex items-center justify-between text-sm"><span className="text-slate-300">{c.label} <span className="text-xs text-slate-500">· {c.poids} %</span></span><span className="font-display font-semibold text-white">{notes[c.key]}/20</span></div>
            <input type="range" min={0} max={20} step={0.5} value={notes[c.key]} onChange={(e) => setNotes({ ...notes, [c.key]: Number(e.target.value) })} className="w-full accent-amber-400" />
          </div>
        ))}
        <div><label className="label">Observations factuelles</label><textarea className="input min-h-20" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} /></div>
      </div>
      <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="text-xs uppercase tracking-wider text-slate-400">Note pondérée</div>
        <div className="font-display text-6xl font-bold" style={{ color, textShadow: `0 0 24px ${color}` }}>{score.toFixed(1)}</div>
        <div className="text-sm text-slate-500">sur 20</div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={criteres.map((c) => ({ c: COURT[c.key] ?? c.label, v: notes[c.key] }))} outerRadius="70%">
              <PolarGrid stroke={C.grid} />
              <PolarAngleAxis dataKey="c" tick={{ get fill() { return C.slate; }, fontSize: 10 }} />
              <Radar dataKey="v" stroke={color} fill={color} fillOpacity={0.25} strokeWidth={2} isAnimationActive={false} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <Button className="mt-2 w-full" onClick={save}>Enregistrer l'évaluation</Button>
      </div>
    </div>
  );
}

function Decision({ s, onDone }: { s: any; onDone: () => void }) {
  const toast = useToast();
  const [proposition, setProposition] = useState(s.decision?.proposition ?? (s.finale?.score >= 14 ? 'Recruter' : 'Prolonger'));
  const [poste, setPoste] = useState(s.decision?.poste_propose ?? '');
  const [commentaire, setCommentaire] = useState(s.decision?.commentaire ?? '');
  const save = async () => {
    await api(`/stage/decisions/${s.id}`, { method: 'PUT', body: { proposition, poste_propose: poste, commentaire } });
    toast(proposition === 'Recruter' ? 'Proposition envoyée · avis budgétaire demandé aux Finances' : 'Proposition enregistrée');
    onDone();
  };
  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-slate-300">Note finale : <b className="text-white">{s.finale.score}/20</b> · assiduité {s.assiduite} %</div>
      <div className="grid grid-cols-3 gap-2">
        {['Recruter', 'Prolonger', 'Ne pas retenir'].map((p) => (
          <button key={p} onClick={() => setProposition(p)} className="rounded-xl border p-3 text-sm font-medium transition"
            style={proposition === p ? { borderColor: DECISION_COLOR[p], background: `${DECISION_COLOR[p]}22`, color: DECISION_COLOR[p], boxShadow: `0 0 20px -6px ${DECISION_COLOR[p]}` } : { borderColor: 'rgba(255,255,255,.1)', get color() { return C.slate; } }}>{p}</button>
        ))}
      </div>
      {proposition === 'Recruter' && <div><label className="label">Poste proposé</label><input className="input" placeholder="ex. Assistant(e) commercial(e) – CDD 6 mois" value={poste} onChange={(e) => setPoste(e.target.value)} /></div>}
      <div><label className="label">Motivation</label><textarea className="input min-h-20" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} /></div>
      <p className="text-xs text-slate-500">Une bonne évaluation ne suffit pas : un recrutement exige un poste disponible et un avis budgétaire favorable de la Direction Finances (plan de recrutement, étape 2).</p>
      <div className="flex justify-end"><Button onClick={save}>Enregistrer la proposition</Button></div>
    </div>
  );
}
