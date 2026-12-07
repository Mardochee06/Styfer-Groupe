import clsx from 'clsx';
import { motion } from 'motion/react';
import { CalendarDays, CheckCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Avatar, BrancheBadge, Button, Card, Loader, PageHeader, Ring } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, PRESENCE, addDays, fmtLong } from '../lib/constants';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { C, isLight } from '../lib/theme';

type Ligne = { id: number; nom: string; prenom: string; branche: string; fonction: string; statut: keyof typeof PRESENCE | null; heure_arrivee: string | null; motif: string | null };

export default function Pointage() {
  const { user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<'jour' | 'mois'>('jour');
  const [jour, setJour] = useState<string | null>(null);
  // Filtre de la fiche : toutes, à pointer, ou un statut donné
  const [filtre, setFiltre] = useState<'TOUS' | 'A_POINTER' | keyof typeof PRESENCE>('TOUS');
  const { data, setData, reload } = useApi<{ jour: string; today: string; lignes: Ligne[] }>(`/presences${jour ? `?jour=${jour}` : ''}`);
  const canEdit = user?.role !== 'DAF';

  if (!data) return <Loader />;
  const d = data.jour;
  const counts = Object.fromEntries((Object.keys(PRESENCE) as string[]).map((s) => [s, data.lignes.filter((l) => l.statut === s).length]));
  const done = data.lignes.filter((l) => l.statut).length;
  const restants = data.lignes.length - done;
  const visibles = data.lignes.filter((l) => filtre === 'TOUS' || (filtre === 'A_POINTER' ? !l.statut : l.statut === filtre));
  const glow = (c: string, px: number) => (isLight() ? undefined : `0 0 ${px}px ${c}`);

  const pointer = async (l: Ligne, statut: keyof typeof PRESENCE, heure?: string) => {
    const h = heure ?? (statut === 'PRESENT' ? '07:55' : statut === 'RETARD' ? (l.heure_arrivee && l.heure_arrivee > '08:00' ? l.heure_arrivee : '08:20') : null);
    const r = await api('/presences', { method: 'PUT', body: { personne_id: l.id, jour: d, statut, heure_arrivee: h } });
    setData({ ...data, lignes: data.lignes.map((x) => (x.id === l.id ? { ...x, statut: r.statut, heure_arrivee: r.heure_arrivee?.slice(0, 5) ?? null } : x)) });
    if (r.statut === 'RETARD' && statut === 'PRESENT') toast(`${l.prenom} ${l.nom} : arrivée après 08:00, retard enregistré`, false);
  };

  const toutPresent = async () => {
    const restants = data.lignes.filter((l) => !l.statut);
    await Promise.all(restants.map((l) => api('/presences', { method: 'PUT', body: { personne_id: l.id, jour: d, statut: 'PRESENT', heure_arrivee: '07:55' } })));
    toast(`${restants.length} personnes marquées présentes`);
    reload();
  };

  return (
    <>
      <PageHeader title="Pointage & présences" subtitle="Fiche journalière par branche · les retards sont détectés automatiquement après 08:00">
        <div className="flex rounded-xl border border-white/10 p-0.5">
          {(['jour', 'mois'] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={clsx('rounded-lg px-3 py-1.5 text-sm', tab === t ? 'bg-white/10 text-white' : 'text-slate-400')}>{t === 'jour' ? 'Fiche du jour' : 'Synthèse mensuelle'}</button>)}
        </div>
      </PageHeader>

      {tab === 'mois' ? <Mensuel mois={d.slice(0, 7)} /> : (
        <>
          {/* Barre unique : date, résumé, action groupée */}
          <Card className="mb-4 flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:gap-6">
            <div className="flex items-center justify-between gap-2 lg:justify-start">
              <button onClick={() => setJour(addDays(d, -1))} title="Jour précédent" className="rounded-lg p-2 text-slate-400 hover:bg-white/10"><ChevronLeft className="h-5 w-5" /></button>
              <div className="min-w-0 text-center lg:min-w-[220px]">
                <div className="flex items-center justify-center gap-1.5 text-[11px] uppercase tracking-wider text-slate-400"><CalendarDays className="h-3.5 w-3.5 text-accent-400" />{d === data.today ? "Aujourd'hui" : 'Archive'}</div>
                <div className="font-display text-base font-semibold capitalize text-white md:text-lg">{fmtLong(d)}</div>
              </div>
              <button onClick={() => setJour(addDays(d, 1))} disabled={d >= data.today} title="Jour suivant" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 disabled:opacity-30"><ChevronRight className="h-5 w-5" /></button>
            </div>
            <span className="hidden h-10 w-px bg-white/10 lg:block" />
            <div className="flex items-center gap-4 md:gap-6">
              <Ring value={done / data.lignes.length} size={56} stroke={5} color={C.accent}><span className="text-[11px] font-bold text-white">{done}/{data.lignes.length}</span></Ring>
              <div className="grid flex-1 grid-cols-4 gap-2 md:flex md:flex-none md:gap-6">
                {(Object.keys(PRESENCE) as (keyof typeof PRESENCE)[]).map((s) => (
                  <div key={s} className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] leading-tight text-slate-400 md:text-xs"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PRESENCE[s].color, boxShadow: glow(PRESENCE[s].color, 8) }} />{PRESENCE[s].label}</div>
                    <div className="font-display text-xl font-bold text-white md:text-2xl">{counts[s]}</div>
                  </div>
                ))}
              </div>
            </div>
            <div className="hidden flex-1 lg:block" />
            {canEdit && restants > 0 && <Button variant="secondary" className="w-full justify-center lg:w-auto" onClick={toutPresent}><CheckCheck className="h-4 w-4" /> Marquer les {restants} restants présents</Button>}
          </Card>

          {/* 1. Filtres : retrouver vite qui reste à pointer */}
          <div className="-mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
            {([
              ['TOUS', 'Toutes', data.lignes.length],
              ['A_POINTER', 'À pointer', restants],
              ['RETARD', 'Retards', counts.RETARD],
              ['ABSENT', 'Absents', counts.ABSENT],
              ['CONGE', 'Congés', counts.CONGE],
            ] as const).filter(([k, , n]) => k === 'TOUS' || k === 'A_POINTER' || n > 0).map(([k, label, n]) => (
              <button key={k} onClick={() => setFiltre(k as typeof filtre)}
                className={clsx('shrink-0 rounded-full border px-3 py-1.5 text-sm transition', filtre === k ? 'border-accent-400/40 bg-accent-400/15 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                {label} <span className={clsx('ml-1 text-xs', filtre === k ? 'text-accent-300' : 'text-slate-500')}>{n}</span>
              </button>
            ))}
          </div>
          {visibles.length === 0 && (
            <div className="glass grid place-items-center p-10 text-sm text-slate-400">{filtre === 'A_POINTER' ? 'Tout le monde est pointé pour ce jour.' : 'Aucune personne dans ce cas.'}</div>
          )}

          <div className="space-y-6">
            {BRANCH_KEYS.map((b) => {
              const lignes = visibles.filter((l) => l.branche === b);
              if (!lignes.length) return null;
              return (
                <div key={b}>
                  <div className="mb-2 flex items-center gap-3">
                    <span className="h-2 w-2 rounded-full" style={{ background: BRANCHES[b].color, boxShadow: glow(BRANCHES[b].color, 10) }} />
                    <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">{BRANCHES[b].label}</h3>
                    <span className="text-xs text-slate-500">{data.lignes.filter((l) => l.branche === b && l.statut).length}/{data.lignes.filter((l) => l.branche === b).length} pointés</span>
                  </div>
                  <div className="glass divide-y divide-white/5">
                    {lignes.map((l, i) => (
                      <motion.div key={l.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.02 }}
                        className={clsx('relative flex flex-col gap-3 p-3 md:flex-row md:items-center', !l.statut && 'bg-accent-400/[0.04]')}>
                        {!l.statut && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-accent-400" />}
                        <div className="flex flex-1 items-center gap-3">
                          <Avatar prenom={l.prenom} nom={l.nom} brancheKey={l.branche} size={36} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="text-sm font-medium leading-tight text-white">{l.prenom} {l.nom}</span>
                              {!l.statut && <span className="text-[11px] font-medium text-accent-300">À pointer</span>}
                            </div>
                            <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{l.fonction}</div>
                          </div>
                        </div>
                        <div className="grid grid-cols-[auto_1fr] items-center gap-2 md:flex">
                          <div className="flex h-full items-center gap-1.5 rounded-lg border border-white/10 bg-ink-800/60 px-2 py-1 text-xs text-slate-300">
                            <input type="time" disabled={!canEdit} className="w-[88px] bg-transparent sm:w-[92px] outline-none [color-scheme:dark]" value={l.heure_arrivee ?? ''}
                              onChange={(e) => setData({ ...data, lignes: data.lignes.map((x) => (x.id === l.id ? { ...x, heure_arrivee: e.target.value } : x)) })}
                              onBlur={(e) => e.target.value && pointer(l, 'PRESENT', e.target.value)} />
                          </div>
                          <div className="flex min-w-0 rounded-xl border border-white/10 bg-ink-800/60 p-0.5">
                            {(Object.keys(PRESENCE) as (keyof typeof PRESENCE)[]).map((s) => {
                              const active = l.statut === s;
                              return (
                                <button key={s} disabled={!canEdit} onClick={() => pointer(l, s)}
                                  className={clsx('flex-1 rounded-lg px-1 py-2.5 text-xs font-medium transition sm:px-2.5 sm:py-1', active ? 'text-ink-900' : 'text-slate-400 hover:text-white')}
                                  style={active ? { background: PRESENCE[s].color, boxShadow: isLight() ? undefined : `0 0 14px -2px ${PRESENCE[s].color}` } : undefined}>
                                  {PRESENCE[s].label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

function Mensuel({ mois }: { mois: string }) {
  const { data } = useApi<{ lignes: any[] }>(`/presences/mensuel?mois=${mois}`);
  if (!data) return <Loader />;
  return (
    <div className="glass overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead><tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-slate-500">
          {['Nom et prénom(s)', 'Branche', 'Jours suivis', 'Présent', 'Retard', 'Absent', 'Congé', 'Assiduité'].map((h) => <th key={h} className="px-4 py-3 font-medium">{h}</th>)}
        </tr></thead>
        <tbody>
          {data.lignes.map((l) => {
            const taux = l.jours ? (l.presents + l.retards) / l.jours : 0;
            return (
              <tr key={l.id} className="border-b border-white/5 hover:bg-white/5">
                <td className="px-4 py-2.5 font-medium text-white">{l.nom} {l.prenom}</td>
                <td className="px-4 py-2.5"><BrancheBadge value={l.branche} /></td>
                <td className="px-4 py-2.5 text-slate-300">{l.jours}</td>
                <td className="px-4 py-2.5 text-emerald-300">{l.presents}</td>
                <td className="px-4 py-2.5 text-amber-300">{l.retards}</td>
                <td className="px-4 py-2.5 text-red-300">{l.absents}</td>
                <td className="px-4 py-2.5 text-blue-300">{l.conges}</td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${taux * 100}%`, background: taux > 0.9 ? C.green : taux > 0.8 ? C.amber : C.red }} /></div>
                    <span className="text-xs text-slate-400">{Math.round(taux * 100)}%</span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
