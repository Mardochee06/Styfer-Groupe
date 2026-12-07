import clsx from 'clsx';
import { motion } from 'motion/react';
import { AlertOctagon, CalendarCheck, CalendarClock, CheckCircle2, ChevronDown, Circle, Clock } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, BrancheBadge, Loader, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { fmtLong } from '../lib/constants';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { C, isLight } from '../lib/theme';

const GROUPES = [
  { titre: 'En retard', test: (e: any) => !e.fait && e.jours < 0, get color() { return C.red; }, icon: AlertOctagon },
  { titre: 'Sous 7 jours', test: (e: any) => !e.fait && e.jours >= 0 && e.jours <= 7, get color() { return C.amber; }, icon: Clock },
  { titre: 'Sous 30 jours', test: (e: any) => !e.fait && e.jours > 7 && e.jours <= 30, get color() { return C.accent; }, icon: CalendarClock },
  { titre: 'Plus tard', test: (e: any) => !e.fait && e.jours > 30, get color() { return C.slate; }, icon: CalendarClock },
  { titre: 'Traitées', test: (e: any) => e.fait, get color() { return C.green; }, icon: CalendarCheck },
];

export default function Echeances() {
  const { data, setData } = useApi<any[]>('/echeances');
  const toast = useToast();
  // Sections repliées : les échéances traitées le sont par défaut
  const [replie, setReplie] = useState<Record<string, boolean>>({ 'Traitées': true });
  if (!data) return <Loader />;

  const toggle = async (e: any) => {
    await api(`/echeances/${e.id}`, { method: 'PATCH', body: { fait: !e.fait } });
    setData(data.map((x) => (x.id === e.id ? { ...x, fait: !e.fait } : x)));
    toast(e.fait ? 'Échéance rouverte' : 'Échéance traitée ✓');
  };

  return (
    <>
      <PageHeader title="Échéances RH" subtitle="Fins de contrat, fins de stage, périodes d'essai et évaluations · alertes à 30 et 7 jours" />
      <div className="-mx-4 mb-6 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0 md:pb-0">
        {GROUPES.map((g, i) => (
          <motion.a key={g.titre} href={`#${g.titre}`} onClick={() => setReplie({ ...replie, [g.titre]: false })} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="glass glass-hover block min-w-[118px] shrink-0 snap-start p-4 md:min-w-0" style={{ boxShadow: `inset 0 2px 0 ${g.color}` }}>
            <g.icon className="h-5 w-5" style={{ color: g.color }} />
            <div className="mt-2 font-display text-3xl font-bold text-white">{data.filter(g.test).length}</div>
            <div className="text-xs text-slate-400">{g.titre}</div>
          </motion.a>
        ))}
      </div>
      <div className="space-y-8">
        {GROUPES.map((g) => {
          const items = data.filter(g.test);
          if (!items.length) return null;
          return (
            <section key={g.titre} id={g.titre} className="scroll-mt-24">
              <button onClick={() => setReplie({ ...replie, [g.titre]: !replie[g.titre] })}
                className="mb-3 flex w-full items-center gap-2 font-display text-sm font-semibold uppercase tracking-wider" style={{ color: g.color }}>
                <span className="h-2 w-2 rounded-full" style={{ background: g.color, boxShadow: isLight() ? undefined : `0 0 10px ${g.color}` }} />{g.titre}
                <span className="font-sans text-xs font-medium normal-case tracking-normal text-slate-500">{items.length}</span>
                <ChevronDown className={clsx('ml-auto h-4 w-4 text-slate-500 transition', replie[g.titre] && '-rotate-90')} />
              </button>
              {!replie[g.titre] && (
                <div className="glass overflow-hidden">
                  {/* Regroupement par date : la date et le compte à rebours ne sont écrits qu'une fois */}
                  {parDate(items).map(([date, lignes]) => (
                    <div key={date}>
                      <div className="flex items-center gap-2 border-b border-white/5 bg-white/[0.03] px-3 py-2 text-xs">
                        <span className="font-semibold capitalize text-white">{fmtLong(date)}</span>
                        {!lignes[0].fait && <Badge color={g.color}>{lignes[0].jours < 0 ? `${-lignes[0].jours} j de retard` : `J-${lignes[0].jours}`}</Badge>}
                        {lignes.length > 1 && <span className="ml-auto text-slate-500">{lignes.length} échéances</span>}
                      </div>
                      <div className="divide-y divide-white/5">
                        {lignes.map((e) => (
                          <div key={e.id} className="flex items-center gap-3 px-3 py-2.5">
                            <button onClick={() => toggle(e)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-white/5" aria-label={e.fait ? 'Rouvrir' : 'Marquer comme traitée'} title={e.fait ? 'Rouvrir' : 'Marquer comme traitée'}>
                              {e.fait ? <CheckCircle2 className="h-6 w-6" style={{ color: C.green }} /> : <Circle className="h-6 w-6 text-slate-600 hover:text-accent-400" />}
                            </button>
                            <Link to={`/personnel/${e.personne_id}`} className="flex min-w-0 flex-1 items-center gap-3">
                              <Avatar prenom={e.prenom} nom={e.nom} brancheKey={e.branche} size={34} />
                              <div className="min-w-0 flex-1">
                                {/* Le nom en premier, la nature de l'échéance ensuite */}
                                <div className={clsx('text-sm font-medium leading-tight', e.fait ? 'text-slate-500 line-through' : 'text-white')}>{e.prenom} {e.nom}</div>
                                <div className="mt-0.5 text-xs leading-snug text-slate-400"><span className="font-medium text-slate-300">{e.nature}</span> · {e.action}</div>
                              </div>
                            </Link>
                            <div className="hidden shrink-0 items-center gap-2 sm:flex">
                              <BrancheBadge value={e.branche} />
                              <span className="w-24 text-right text-xs text-slate-500">{e.responsable}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

/** Regroupe des échéances par date prévue, dans l'ordre d'arrivée. */
function parDate(items: any[]): [string, any[]][] {
  const m = new Map<string, any[]>();
  for (const e of items) m.set(e.date_prevue, [...(m.get(e.date_prevue) ?? []), e]);
  return [...m.entries()];
}
