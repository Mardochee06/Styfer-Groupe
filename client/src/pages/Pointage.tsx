import clsx from 'clsx';
import { motion } from 'motion/react';
import { CalendarDays, CheckCheck, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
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
  const { data, setData, reload } = useApi<{ jour: string; today: string; lignes: Ligne[] }>(`/presences${jour ? `?jour=${jour}` : ''}`);
  const canEdit = user?.role !== 'DAF';

  if (!data) return <Loader />;
  const d = data.jour;
  const counts = Object.fromEntries((Object.keys(PRESENCE) as string[]).map((s) => [s, data.lignes.filter((l) => l.statut === s).length]));
  const done = data.lignes.filter((l) => l.statut).length;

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
          <div className="mb-6 grid gap-4 lg:grid-cols-[auto_1fr]">
            <Card className="flex items-center justify-between gap-2 md:gap-4">
              <button onClick={() => setJour(addDays(d, -1))} className="rounded-lg p-2 text-slate-400 hover:bg-white/10"><ChevronLeft /></button>
              <div className="min-w-0 flex-1 text-center">
                <div className="flex items-center justify-center gap-2 text-xs uppercase tracking-wider text-slate-400"><CalendarDays className="h-4 w-4 text-accent-400" />{d === data.today ? "Aujourd'hui" : 'Archive'}</div>
                <div className="font-display text-lg font-semibold capitalize text-white">{fmtLong(d)}</div>
              </div>
              <button onClick={() => setJour(addDays(d, 1))} disabled={d >= data.today} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 disabled:opacity-30"><ChevronRight /></button>
            </Card>
            <Card className="flex flex-wrap items-center gap-4 md:gap-6">
              <Ring value={done / data.lignes.length} size={64} stroke={6} color={C.accent}><span className="text-xs font-bold text-white">{done}/{data.lignes.length}</span></Ring>
              <div className="grid flex-1 grid-cols-4 gap-2 md:flex md:flex-none md:gap-6">
                {(Object.keys(PRESENCE) as (keyof typeof PRESENCE)[]).map((s) => (
                  <div key={s} className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] leading-tight text-slate-400 md:text-xs"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: PRESENCE[s].color, boxShadow: isLight() ? undefined : `0 0 8px ${PRESENCE[s].color}` }} />{PRESENCE[s].label}</div>
                    <div className="font-display text-2xl font-bold text-white">{counts[s]}</div>
                  </div>
                ))}
              </div>
              <div className="hidden flex-1 md:block" />
              {canEdit && done < data.lignes.length && <Button variant="secondary" className="w-full justify-center md:w-auto" onClick={toutPresent}><CheckCheck className="h-4 w-4" /> Marquer les {data.lignes.length - done} restants présents</Button>}
            </Card>
          </div>

          <div className="space-y-6">
            {BRANCH_KEYS.map((b) => {
              const lignes = data.lignes.filter((l) => l.branche === b);
              if (!lignes.length) return null;
              return (
                <div key={b}>
                  <div className="mb-2 flex items-center gap-3">
                    <span className="h-2 w-2 rounded-full" style={{ background: BRANCHES[b].color, boxShadow: `0 0 10px ${BRANCHES[b].color}` }} />
                    <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">{BRANCHES[b].label}</h3>
                    <span className="text-xs text-slate-500">{lignes.filter((l) => l.statut).length}/{lignes.length} pointés</span>
                  </div>
                  <div className="glass divide-y divide-white/5">
                    {lignes.map((l, i) => (
                      <motion.div key={l.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.02 }}
                        className={clsx('flex flex-col gap-3 p-3 md:flex-row md:items-center', !l.statut && 'bg-accent-400/[0.03]')}>
                        <div className="flex flex-1 items-center gap-3">
                          <Avatar prenom={l.prenom} nom={l.nom} brancheKey={l.branche} size={36} />
                          <div className="min-w-0">
                            <div className="text-sm font-medium leading-tight text-white">{l.prenom} {l.nom}</div>
                            <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{l.fonction}</div>
                          </div>
                        </div>
                        <div className="grid grid-cols-[auto_1fr] items-center gap-2 md:flex">
                          <div className="flex h-full items-center gap-1.5 rounded-lg border border-white/10 bg-ink-800/60 px-2 py-1 text-xs text-slate-300">
                            <Clock className="hidden h-3.5 w-3.5 text-slate-500 sm:block" />
                            <input type="time" disabled={!canEdit} className="w-[88px] bg-transparent sm:w-[92px] outline-none [color-scheme:dark]" value={l.heure_arrivee ?? ''}
                              onChange={(e) => setData({ ...data, lignes: data.lignes.map((x) => (x.id === l.id ? { ...x, heure_arrivee: e.target.value } : x)) })}
                              onBlur={(e) => e.target.value && pointer(l, 'PRESENT', e.target.value)} />
                          </div>
                          <div className="flex min-w-0 rounded-xl border border-white/10 bg-ink-800/60 p-0.5">
                            {(Object.keys(PRESENCE) as (keyof typeof PRESENCE)[]).map((s) => {
                              const active = l.statut === s;
                              return (
                                <button key={s} disabled={!canEdit} onClick={() => pointer(l, s)}
                                  className={clsx('flex-1 rounded-lg px-1 py-1.5 text-[11px] font-medium transition sm:px-2.5 sm:py-1 sm:text-xs', active ? 'text-ink-900' : 'text-slate-400 hover:text-white')}
                                  style={active ? { background: PRESENCE[s].color, boxShadow: `0 0 14px -2px ${PRESENCE[s].color}` } : undefined}>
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
