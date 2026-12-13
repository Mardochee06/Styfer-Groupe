import clsx from 'clsx';
import { motion } from 'motion/react';
import { CalendarClock, FileWarning, LayoutGrid, List, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import PersonneForm from '../components/PersonneForm';
import { Avatar, Badge, BrancheBadge, Button, Loader, Modal, PageHeader } from '../components/ui';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, addDays, branche, fmtDate } from '../lib/constants';
import { useApi } from '../lib/useApi';
import { C } from '../lib/theme';

const SITUATION_COLOR: Record<string, string> = { get 'En activité'() { return C.green; }, get 'Suspendu / absent'() { return C.amber; }, get Sorti() { return C.slate; } };

export default function Personnel() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { data } = useApi<any[]>('/personnes');
  const [search, setSearch] = useState('');
  const [params] = useSearchParams();
  const [br, setBr] = useState<string | null>(params.get('branche'));
  const [statut, setStatut] = useState<string | null>(params.get('situation') === 'sortie' ? 'SORTIES' : null);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [open, setOpen] = useState(false);

  // Sorties : prévues, à préparer (fin sous 10 jours) ou dossiers d'anciens ; ces derniers n'apparaissent qu'ici
  const today = data?.[0]?.today;
  const enSortie = (p: any) => p.situation === 'Sorti' || p.sortie_statut || (p.date_fin && today && p.date_fin <= addDays(today, 10) && p.date_fin >= today);
  const list = useMemo(() => (data ?? []).filter((p) =>
    (!br || p.branche === br) && (statut === 'SORTIES' ? enSortie(p) : p.situation !== 'Sorti' && (!statut || p.statut === statut)) &&
    (!search || `${p.nom} ${p.prenom} ${p.ref} ${p.fonction}`.toLowerCase().includes(search.toLowerCase()))), [data, br, statut, search]);

  if (!data) return <Loader />;
  return (
    <>
      <PageHeader title="Registre du personnel" subtitle={`${data.length} dossiers · une fiche unique par personne, reliée au pointage, aux échéances et aux documents`}>
        {user?.role !== 'DAF' && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Nouvelle personne</Button>}
      </PageHeader>

      <div className="glass mb-6 flex flex-col gap-3 p-3 lg:flex-row lg:items-center">
        <div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-9" placeholder="Rechercher un nom, une référence, un poste…" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-0.5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:pb-0">
          <Chip active={!br} onClick={() => setBr(null)}>Toutes</Chip>
          {BRANCH_KEYS.map((b) => <Chip key={b} active={br === b} color={BRANCHES[b].color} onClick={() => setBr(br === b ? null : b)}>{BRANCHES[b].short}</Chip>)}
          <span className="mx-1 w-px shrink-0 bg-white/10" />
          {['Salarié', 'Stagiaire'].map((s) => <Chip key={s} active={statut === s} onClick={() => setStatut(statut === s ? null : s)}>{s}s</Chip>)}
          <Chip active={statut === 'SORTIES'} onClick={() => setStatut(statut === 'SORTIES' ? null : 'SORTIES')}>Sorties</Chip>
        </div>
        <div className="hidden rounded-xl border border-white/10 p-0.5 lg:flex">
          <button onClick={() => setView('grid')} className={clsx('rounded-lg p-1.5', view === 'grid' ? 'bg-white/10 text-white' : 'text-slate-500')}><LayoutGrid className="h-4 w-4" /></button>
          <button onClick={() => setView('list')} className={clsx('rounded-lg p-1.5', view === 'list' ? 'bg-white/10 text-white' : 'text-slate-500')}><List className="h-4 w-4" /></button>
        </div>
      </div>

      {view === 'grid' ? (
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3 2xl:grid-cols-4">
          {list.map((p, i) => {
            const complet = p.pieces_ok === p.pieces_total;
            const b = branche(p.branche);
            return (
              <motion.div key={p.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.025, 0.5) }}>
                <Link to={`/personnel/${p.id}`} className="glass glass-hover group flex h-full flex-col p-4">
                  <div className="flex items-start gap-3">
                    <Avatar prenom={p.prenom} nom={p.nom} brancheKey={p.branche} size={44} photo={p.photo_mini} />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold leading-tight text-white group-hover:text-accent-300">{p.prenom} {p.nom}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-slate-400">{p.fonction}</div>
                      {/* Branche en simple repère coloré ; les badges sont réservés aux statuts à signaler */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-slate-300">
                          <span className="h-2 w-2 rounded-full" style={{ background: b.color }} />{b.short}
                        </span>
                        {p.statut === 'Stagiaire' && <Badge color={C.accent}>Stagiaire</Badge>}
                        {!complet && <Badge color={C.amber}><FileWarning className="h-3 w-3" /> Dossier {p.pieces_ok}/{p.pieces_total}</Badge>}
                        <SortieInfo p={p} today={today} />
                      </div>
                    </div>
                  </div>
                  <div className="flex-1" />
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/5 pt-3 text-xs text-slate-500">
                    <span className="truncate"><span className="font-mono">{p.ref.slice(-4)}</span> · {p.type_contrat === 'Convention de stage' ? 'Stage' : p.type_contrat}</span>
                    {p.prochaine_echeance && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-slate-300"><CalendarClock className="h-3.5 w-3.5 text-slate-500" />{fmtDate(p.prochaine_echeance).slice(0, 5)}</span>
                    )}
                  </div>
                </Link>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="glass overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead><tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-slate-500">
              {['Réf. RH', 'Nom et prénom(s)', 'Fonction', 'Branche', 'Statut', 'Contrat', 'Entrée', 'Fin prévue', 'Situation', 'Dossier'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
            </tr></thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} onClick={() => nav(`/personnel/${p.id}`)} className="cursor-pointer border-b border-white/5 transition hover:bg-white/5">
                  <td className="px-4 py-2.5 font-mono text-xs text-slate-400">{p.ref}</td>
                  <td className="px-4 py-2.5"><div className="flex items-center gap-2"><Avatar prenom={p.prenom} nom={p.nom} brancheKey={p.branche} photo={p.photo_mini} size={28} /><span className="font-medium text-white">{p.nom} {p.prenom}</span></div></td>
                  <td className="px-4 py-2.5 text-slate-300">{p.fonction}</td>
                  <td className="px-4 py-2.5"><BrancheBadge value={p.branche} /></td>
                  <td className="px-4 py-2.5 text-slate-300">{p.statut}</td>
                  <td className="px-4 py-2.5 text-slate-300">{p.type_contrat}</td>
                  <td className="px-4 py-2.5 text-slate-400">{fmtDate(p.date_entree)}</td>
                  <td className="px-4 py-2.5 text-slate-400">{fmtDate(p.date_fin)}</td>
                  <td className="px-4 py-2.5"><Badge color={SITUATION_COLOR[p.situation]}>{p.situation}</Badge></td>
                  <td className="px-4 py-2.5"><Badge color={p.pieces_ok === p.pieces_total ? C.green : C.amber}>{p.pieces_ok === p.pieces_total ? 'Complet' : 'Incomplet'}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Ouvrir un dossier individuel" wide>
        <PersonneForm personnes={data} onDone={(id) => nav(`/personnel/${id}`)} />
      </Modal>
    </>
  );
}

function Chip({ active, color, children, onClick }: { active: boolean; color?: string; children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className={clsx('shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition lg:py-1', active ? 'border-accent-400/50 bg-accent-400/15 text-accent-200' : 'border-white/10 text-slate-400 hover:border-white/25 hover:text-slate-200')}
      style={active && color ? { borderColor: `${color}80`, background: `${color}22`, color } : undefined}>
      {children}
    </button>
  );
}

/** Repère de sortie sur la carte : clôturé, sorti à clôturer, sortie prévue ou à préparer. */
function SortieInfo({ p, today }: { p: any; today?: string }) {
  if (p.sortie_statut === 'CLOTURE') return <span className="text-slate-500">Dossier clôturé</span>;
  if (p.sortie_statut === 'EN_COURS') return p.date_sortie <= (today ?? '') ? <Badge color={C.amber}>Sortie à clôturer</Badge> : <span className="text-slate-400">Sortie le {fmtDate(p.date_sortie)}</span>;
  if (p.situation !== 'Sorti' && p.date_fin && today && p.date_fin >= today && p.date_fin <= addDays(today, 10)) return <Badge color={C.amber}>Sortie à préparer · {fmtDate(p.date_fin).slice(0, 5)}</Badge>;
  return null;
}
