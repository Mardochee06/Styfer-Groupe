import { motion } from 'motion/react';
import { useState } from 'react';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Fuel, ListChecks, CalendarClock, ClipboardCheck, FileSpreadsheet, FileText, FolderOpen, GraduationCap, NotebookPen, Sparkles, TrendingUp, UserRoundX, Inbox, Scale, Users, Zap, Handshake, Landmark, MessageCircle, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Avatar, Badge, BrancheBadge, Card, CardTitle, Counter, Loader, Ring, chartTooltip } from '../components/ui';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, PRESENCE, branche, fmtLong, fmtShort } from '../lib/constants';
import { useApi } from '../lib/useApi';
import { C } from '../lib/theme';

type Dash = {
  today: string;
  kpis: Record<string, number>;
  effectifsParBranche: { branche: string; statut: string; n: number }[];
  presenceSerie: { jour: string; taux: number; retards: number; absents: number }[];
  pointageDuJour: Record<string, number>;
  echeances: any[];
  dossiersIncomplets: any[];
  moyennesStage: { branche: string; moyenne: number; n: number }[];
  journal: any[];
  aFaire: { cle: string; titre: string; detail: string; n: number; lien: string; urgent?: boolean }[];
};

/** Nombre décimal à la française (14.6 → « 14,6 »). */
const virgule = (v: unknown) => String(v).replace('.', ',');

const A_FAIRE_ICON: Record<string, { icon: any; color: () => string }> = {
  absences: { icon: UserRoundX, color: () => C.accent },
  decisions: { icon: GraduationCap, color: () => C.accent },
  echeances: { icon: CalendarClock, color: () => C.accent },
  pointage: { icon: ClipboardCheck, color: () => C.accent },
  evaluations: { icon: FileSpreadsheet, color: () => C.accent },
  dossiers: { icon: FolderOpen, color: () => C.amber },
  discipline: { icon: Scale, color: () => C.amber },
  demandes: { icon: Inbox, color: () => C.accent },
  clients: { icon: Handshake, color: () => C.accent },
  prets: { icon: Landmark, color: () => C.accent },
  messages: { icon: MessageCircle, color: () => C.accent },
  logistique: { icon: Wallet, color: () => C.accent },
  energie: { icon: Fuel, color: () => C.accent },
  'energie-stock': { icon: AlertTriangle, color: () => C.amber },
  rapports: { icon: NotebookPen, color: () => C.accent },
  carrieres: { icon: TrendingUp, color: () => C.accent },
};

// Bandeau « À traiter aujourd'hui » : ce qui attend une action, du plus urgent au moins urgent
function AFaire({ items }: { items: Dash['aFaire'] }) {
  const [tout, setTout] = useState(false);
  const tries = [...items].sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));
  const visibles = tout ? tries : tries.slice(0, 6);
  return (
    <Card delay={0.05} className="relative overflow-hidden p-4 md:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-white md:text-lg">
          <ListChecks className="h-5 w-5 text-accent-400" /> À traiter aujourd'hui
        </h2>
        <div className="flex items-center gap-2">
          {tries.length > 0 && <Badge color={C.accent}>{tries.length} point{tries.length > 1 ? 's' : ''}</Badge>}
          {tries.length > 6 && (
            <button onClick={() => setTout((v) => !v)} className="text-xs font-medium text-slate-400 transition hover:text-white">
              {tout ? 'Réduire' : `Voir tout (${tries.length})`}
            </button>
          )}
        </div>
      </div>
      {tries.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-4 text-sm text-slate-300">
          <CheckCircle2 className="h-5 w-5 shrink-0" style={{ color: C.green }} /> Rien d'urgent : tout est à jour.
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {visibles.map((it, i) => {
            const { icon: Icon, color } = A_FAIRE_ICON[it.cle] ?? { icon: Zap, color: () => C.accent };
            const col = color();
            return (
              <motion.div key={it.cle} className="min-w-0" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.05 }}>
                <Link to={it.lien} className="group flex items-center gap-3 rounded-xl border border-white/5 bg-white/[0.03] p-3 transition hover:border-white/15 hover:bg-white/[0.06] active:scale-[0.99]">
                  <div className="relative grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: `${col}1f`, color: col }}>
                    <Icon className="h-5 w-5" />
                    {it.urgent && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full" style={{ background: col, boxShadow: `0 0 10px ${col}` }} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold leading-tight text-white">{it.titre}</div>
                    <div className="mt-0.5 line-clamp-2 text-xs text-slate-400">{it.detail}</div>
                  </div>
                  <div className="font-display text-2xl font-bold text-white">{it.n}</div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-slate-300" />
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function Kpi({ icon: Icon, label, value, decimals, suffix, color, hint, to, delay }: any) {
  return (
    <Card delay={delay} className="glass-hover group relative overflow-hidden p-4 transition-all duration-200 hover:-translate-y-0.5">
      <Link to={to} className="relative block">
        <div className="flex items-center justify-between">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-white/10" style={{ background: `${color}14`, color }}><Icon className="h-[18px] w-[18px]" /></div>
          <ArrowRight className="h-4 w-4 text-slate-500 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-slate-200" />
        </div>
        <div className="mt-3 font-display text-3xl font-bold text-white"><Counter value={value} decimals={decimals} suffix={suffix} /></div>
        <div className="mt-0.5 text-xs font-medium text-slate-400">{label}</div>
        {hint && <div className="mt-2 text-[11px] text-slate-500">{hint}</div>}
      </Link>
    </Card>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { data } = useApi<Dash>('/dashboard');
  if (!data) return <Loader />;
  const k = data.kpis;

  const parBranche = BRANCH_KEYS.map((b) => ({
    key: b, name: BRANCHES[b].short, color: BRANCHES[b].color,
    total: data.effectifsParBranche.filter((x) => x.branche === b).reduce((s, x) => s + x.n, 0),
    salaries: data.effectifsParBranche.find((x) => x.branche === b && x.statut === 'Salarié')?.n ?? 0,
    stagiaires: data.effectifsParBranche.find((x) => x.branche === b && x.statut === 'Stagiaire')?.n ?? 0,
  }));
  const pj = data.pointageDuJour;
  const pointes = Object.values(pj).reduce((s, n) => s + n, 0);
  const presentsJour = (pj.PRESENT ?? 0) + (pj.RETARD ?? 0);

  return (
    <div className="space-y-6">
      {/* Bandeau d'accueil : pièce vedette en dégradé (mêmes couleurs dans les deux thèmes) */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="hero-gradient relative overflow-hidden rounded-[28px] p-6 md:p-9">
        <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full border border-white/15" />
        <div className="pointer-events-none absolute -right-8 -top-12 h-48 w-48 rounded-full border border-white/10" />
        <img src="/icon-styfer.png" alt="" className="pointer-events-none absolute right-10 top-1/2 hidden h-28 -translate-y-1/2 opacity-95 drop-shadow-xl md:block" />
        <div className="relative max-w-2xl">
          <div className="hero-muted flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.25em] sm:text-xs">
            <Sparkles className="h-4 w-4" /> Tableau de bord RH<span className="hidden sm:inline"> · STYFER GROUPE</span>
          </div>
          <h1 className="mt-3 font-display text-3xl font-bold leading-tight sm:text-4xl md:text-5xl">Bonjour, {user?.nom}</h1>
          <p className="hero-muted mt-3 text-sm sm:text-base">
            <span className="capitalize">{fmtLong(data.today)}</span><span className="hidden sm:inline"> · <span className="hero-strong">{k.effectif} personnes</span> dans les 4 branches, <span className="hero-strong">{k.absencesEnAttente} demandes</span> d'absence en cours et <span className="hero-strong">{k.echeances30} échéances</span> dans les 30 jours.</span>
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/pointage" className="hero-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition"><ClipboardCheck className="h-4 w-4" /> Pointage du jour</Link>
            <Link to="/stage" className="hero-btn-ghost hidden items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition sm:inline-flex"><GraduationCap className="h-4 w-4" /> Suivi du stage 2027</Link>
          </div>
        </div>
      </motion.div>

      {/* Les quatre branches, en images */}
      <Branches parBranche={parBranche} />

      <AFaire items={data.aFaire ?? []} />

      {/* Indicateurs clés */}
      {/* Indicateurs de fond : ce qui n'est pas déjà dans « À traiter aujourd'hui » */}
      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <Kpi icon={Users} label="Effectif total" value={k.effectif} color={C.accent} hint={`${k.salaries} salariés · ${k.stagiaires} stagiaires`} to="/personnel" delay={0.05} />
        <Kpi icon={TrendingUp} label="Présence sur 30 jours" value={k.tauxPresence} decimals={1} suffix=" %" color={C.accent} hint={`${k.retards30} retards constatés`} to="/pointage" delay={0.1} />
        <Kpi icon={GraduationCap} label="Stagiaires évalués" value={k.evaluationsFinales} suffix={` / ${k.stagiaires}`} color={C.accent} hint="Évaluation finale, grille 8.3" to="/stage" delay={0.15} />
        <Kpi icon={FileText} label="Documents générés" value={k.documents} color={C.accent} hint="Modèles officiels archivés" to="/documents" delay={0.2} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Courbe de présence */}
        <Card delay={0.2} className="xl:col-span-2">
          <CardTitle icon={<Activity className="h-4 w-4" />} action={<Badge color={C.green}>Moyenne {virgule(k.tauxPresence)} %</Badge>}>Taux de présence quotidien</CardTitle>
          <div className="h-56 md:h-64">
            <ResponsiveContainer width="100%" height="100%">
              {/* Barres par jour, axe à partir de 0 : les écarts de quelques points ne sont pas exagérés */}
              <BarChart data={data.presenceSerie} margin={{ left: -20, right: 8, top: 8 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="jour" tickFormatter={fmtShort} tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
                <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip {...chartTooltip} labelFormatter={(l) => fmtShort(String(l))} formatter={(v: any, n: any) => [n === 'taux' ? `${virgule(v)} %` : v, n === 'taux' ? 'Présence' : n]} cursor={{ fill: 'rgba(255,255,255,.04)' }} />
                <ReferenceLine y={k.tauxPresence} stroke={C.green} strokeDasharray="4 4" strokeOpacity={0.7} />
                {/* Jours sous 90 % en orange */}
                <Bar dataKey="taux" radius={[3, 3, 0, 0]} maxBarSize={16}>
                  {data.presenceSerie.map((d) => <Cell key={d.jour} fill={d.taux < 90 ? C.amber : C.accent} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Répartition par branche */}
        <Card delay={0.25}>
          <CardTitle icon={<Users className="h-4 w-4" />} action={<Link to="/branches" className="text-xs text-slate-400 hover:text-white">Par branche</Link>}>Effectif par branche</CardTitle>
          <div className="relative h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={parBranche} dataKey="total" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={3} stroke={C.surface} strokeWidth={2} cornerRadius={4}>
                  {parBranche.map((b) => <Cell key={b.key} fill={b.color} style={{ filter: `drop-shadow(0 0 6px ${b.color}88)` }} />)}
                </Pie>
                <Tooltip {...chartTooltip} formatter={(v: any, n: any) => [`${v} personnes`, n]} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div><div className="font-display text-3xl font-bold text-white">{k.effectif}</div><div className="text-[10px] uppercase tracking-wider text-slate-400">personnes</div></div>
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            {parBranche.map((b) => (
              <div key={b.key} className="flex items-center gap-2 text-sm">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: b.color, boxShadow: `0 0 8px ${b.color}` }} />
                <span className="flex-1 text-slate-300">{b.name}</span>
                <span className="text-xs text-slate-500">{b.salaries} sal. · {b.stagiaires} stag.</span>
                <span className="w-6 text-right font-semibold text-white">{b.total}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        {/* Pointage du jour */}
        <Card delay={0.3}>
          <CardTitle icon={<ClipboardCheck className="h-4 w-4" />} action={<Link to="/pointage" className="whitespace-nowrap text-xs text-accent-300 hover:underline">Pointer →</Link>}>Pointage du jour</CardTitle>
          <div className="flex items-center gap-6">
            <Ring value={pointes / k.effectif} size={120} stroke={9} color={C.accent}>
              <div className="text-center"><div className="font-display text-2xl font-bold text-white">{Math.round((pointes / k.effectif) * 100)}%</div><div className="text-[10px] text-slate-400">pointés</div></div>
            </Ring>
            <div className="flex-1 space-y-2">
              {(Object.keys(PRESENCE) as (keyof typeof PRESENCE)[]).map((s) => (
                <div key={s} className="flex items-center gap-2 text-sm">
                  <span className="h-2 w-2 rounded-full" style={{ background: PRESENCE[s].color }} />
                  <span className="flex-1 text-slate-400">{PRESENCE[s].label}</span>
                  <span className="font-semibold text-white">{pj[s] ?? 0}</span>
                </div>
              ))}
              <div className="flex items-center gap-2 border-t border-white/10 pt-2 text-sm">
                <span className="h-2 w-2 rounded-full bg-slate-600" /><span className="flex-1 text-slate-400">Non pointés</span><span className="font-semibold text-white">{k.effectif - pointes}</span>
              </div>
            </div>
          </div>
          <p className="mt-4 text-xs text-slate-500">{presentsJour} personnes sur site à cette heure.</p>
        </Card>

        {/* Échéances */}
        <Card delay={0.35}>
          <CardTitle icon={<CalendarClock className="h-4 w-4" />} action={<Link to="/echeances" className="whitespace-nowrap text-xs text-accent-300 hover:underline">Tout voir →</Link>}>Prochaines échéances</CardTitle>
          <div className="space-y-2">
            {data.echeances.slice(0, 4).map((e) => {
              // Rouge seulement si dépassée ou sous 2 jours, orange sous 7 jours, sinon neutre
              const col = e.jours <= 2 ? C.red : e.jours <= 7 ? C.amber : C.accent;
              return (
                <Link to={`/personnel/${e.personne_id}`} key={e.id} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-white/5">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-center leading-none" style={{ background: `${col}1a`, color: col, boxShadow: `inset 0 0 0 1px ${col}40` }}>
                    <div><div className="font-display text-base font-bold">{e.jours < 0 ? '!' : e.jours}</div><div className="text-[9px]">{e.jours < 0 ? 'dépassée' : e.jours > 1 ? 'jours' : 'jour'}</div></div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium leading-tight text-white">{e.prenom} {e.nom}</div>
                    <div className="mt-0.5 line-clamp-2 text-xs text-slate-400">{e.nature} · <span className="whitespace-nowrap">{fmtShort(e.date_prevue)}</span></div>
                  </div>
                  <BrancheBadge value={e.branche} />
                </Link>
              );
            })}
          </div>
          {k.echeances30 > 4 && <Link to="/echeances" className="mt-2 block px-2 text-xs text-slate-500 hover:text-slate-300">+ {k.echeances30 - 4} autres dans les 30 jours</Link>}
        </Card>

        {/* Stage : moyenne par branche */}
        <Card delay={0.4} className="lg:col-span-2 xl:col-span-1">
          <CardTitle icon={<GraduationCap className="h-4 w-4" />} action={<Link to="/stage" className="whitespace-nowrap text-xs text-accent-300 hover:underline">Détail →</Link>}>Moyennes du stage</CardTitle>
          <p className="-mt-2 mb-2 text-xs text-slate-500">Évaluation finale sur 20, par branche</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.moyennesStage.map((m) => ({ ...m, name: branche(m.branche).short, color: branche(m.branche).color }))} layout="vertical" margin={{ left: 10, right: 30 }}>
                <CartesianGrid stroke={C.grid} horizontal={false} />
                <XAxis type="number" domain={[0, 20]} tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="name" tick={{ get fill() { return C.soft; }, fontSize: 12 }} axisLine={false} tickLine={false} width={70} />
                <Tooltip {...chartTooltip} cursor={{ fill: 'rgba(255,255,255,.04)' }} formatter={(v: any, _n: any, p: any) => [`${virgule(v)}/20 (${p.payload.n} évalués)`, 'Moyenne']} />
                <Bar dataKey="moyenne" radius={[0, 4, 4, 0]} barSize={18} label={{ position: 'right', get fill() { return C.light; }, fontSize: 12, formatter: (v: any) => virgule(v) }}>
                  {data.moyennesStage.map((m) => <Cell key={m.branche} fill={branche(m.branche).color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Alertes dossiers */}
        <Card delay={0.45}>
          <CardTitle icon={<AlertTriangle className="h-4 w-4" />}>Dossiers à compléter</CardTitle>
          <div className="space-y-2">
            {data.dossiersIncomplets.slice(0, 4).map((d) => (
              <Link key={d.id} to={`/personnel/${d.id}`} className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-white/5">
                <Avatar prenom={d.prenom} nom={d.nom} brancheKey={d.branche} size={34} />
                <div className="flex-1 text-sm text-white">{d.prenom} {d.nom}</div>
                <Badge color={C.amber}>{d.manquantes} pièce{d.manquantes > 1 ? 's' : ''}</Badge>
              </Link>
            ))}
          </div>
          {k.dossiersIncomplets > 4 && <Link to="/personnel" className="mt-2 block px-2 text-xs text-slate-500 hover:text-slate-300">+ {k.dossiersIncomplets - 4} autres dossiers</Link>}
        </Card>

        {/* Journal */}
        <Card delay={0.5}>
          <CardTitle icon={<Zap className="h-4 w-4" />}>Activité récente</CardTitle>
          <div className="relative space-y-4 pl-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-gradient-to-b before:from-accent-400/60 before:to-transparent">
            {data.journal.slice(0, 4).map((j) => (
              <div key={j.id} className="relative">
                <span className="absolute -left-5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-ink-900 bg-accent-400 shadow-[0_0_10px_rgb(var(--accent-rgb))]" />
                <div className="text-sm text-slate-200">{j.message}</div>
                <div className="text-xs text-slate-500">{j.domaine} · {fmtShort(j.created_at.slice(0, 10))} · {j.auteur}</div>
              </div>
            ))}
          </div>
        </Card>

        {/* Avant / après */}
        <Card delay={0.55} className="relative overflow-hidden border-accent-400/20">
          <div className="pointer-events-none absolute -bottom-16 -right-16 h-48 w-48 rounded-full bg-accent-500/20 blur-3xl" />
          <CardTitle icon={<Sparkles className="h-4 w-4" />}>Avant / après</CardTitle>
          <div className="space-y-2">
            {['Registre général des effectifs', 'Présences et retards', 'Échéances et évaluations', 'Tableau de bord mensuel'].map((f) => (
              <div key={f} className="flex items-center gap-2 text-sm text-slate-500 line-through decoration-red-400/60">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600/70" /> {f}.xlsx
              </div>
            ))}
          </div>
          <div className="my-4 flex items-center gap-2 text-xs text-slate-500"><span className="h-px flex-1 bg-white/10" /> remplacés par <span className="h-px flex-1 bg-white/10" /></div>
          <div className="rounded-xl border border-accent-400/30 bg-white/[0.03] p-3 text-sm text-slate-200">
            <b>Une seule fiche par personne</b>, saisie une fois, visible partout. Les indicateurs se calculent seuls, en temps réel.
          </div>
        </Card>
      </div>
    </div>
  );
}

const PHOTOS: Record<string, { src: string; pos?: string }> = {
  IMMOBILIER: { src: '/branches/immobilier.jpg', pos: 'center 35%' },
  AUTO: { src: '/branches/auto.jpg', pos: 'center 78%' },
  ENERGIE: { src: '/branches/energie.jpg', pos: '80% center' },
  SERVICE: { src: '/branches/service.jpg', pos: '50% center' },
};

/** Bandeau photo des branches : numéro, nom en capitales, effectif ; un clic ouvre le registre filtré. */
function Branches({ parBranche }: { parBranche: { key: string; name: string; color: string; total: number; salaries: number; stagiaires: number }[] }) {
  const liste = parBranche.filter((b) => PHOTOS[b.key]);
  return (
    <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0">
      {liste.map((b, i) => (
        <motion.div key={b.key} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 + i * 0.07 }} className="w-[72%] shrink-0 snap-start sm:w-[44%] md:w-auto">
          <Link to={`/personnel?branche=${b.key}`} className="photo-tile group relative block h-36 overflow-hidden rounded-[24px] md:h-48">
            <img src={PHOTOS[b.key].src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" style={{ objectPosition: PHOTOS[b.key].pos }} />
            <div className="absolute inset-x-0 bottom-0 z-10 p-4">
              <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] opacity-75">
                <span>0{i + 1}</span><span className="h-[3px] w-6 rounded-full" style={{ background: b.color }} />
              </div>
              <div className="font-display text-lg font-bold uppercase leading-tight tracking-wide">STYFER<br />{b.name}</div>
              <div className="mt-1.5 flex items-center justify-between text-xs">
                <span className="opacity-80">{b.salaries} sal. · {b.stagiaires} stag.</span>
                <span className="font-display text-xl font-bold">{b.total}</span>
              </div>
            </div>
          </Link>
        </motion.div>
      ))}
    </div>
  );
}
