import clsx from 'clsx';
import { motion } from 'motion/react';
import { AlertOctagon, CalendarCheck, CalendarClock, CheckCircle2, Circle, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, BrancheBadge, Loader, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { fmtDate } from '../lib/constants';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { C } from '../lib/theme';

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
          <motion.div key={g.titre} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="glass min-w-[118px] shrink-0 snap-start p-4 md:min-w-0" style={{ boxShadow: `inset 0 2px 0 ${g.color}` }}>
            <g.icon className="h-5 w-5" style={{ color: g.color }} />
            <div className="mt-2 font-display text-3xl font-bold text-white">{data.filter(g.test).length}</div>
            <div className="text-xs text-slate-400">{g.titre}</div>
          </motion.div>
        ))}
      </div>
      <div className="space-y-8">
        {GROUPES.map((g) => {
          const items = data.filter(g.test);
          if (!items.length) return null;
          return (
            <section key={g.titre}>
              <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold uppercase tracking-wider" style={{ color: g.color }}>
                <span className="h-2 w-2 rounded-full" style={{ background: g.color, boxShadow: `0 0 10px ${g.color}` }} />{g.titre}
              </h3>
              <div className="glass divide-y divide-white/5">
                {items.map((e) => (
                  <div key={e.id} className="flex items-center gap-3 p-3">
                    <button onClick={() => toggle(e)} className="shrink-0 self-start pt-1.5 md:self-center md:pt-0" aria-label={e.fait ? 'Rouvrir' : 'Marquer comme traitée'}>
                      {e.fait ? <CheckCircle2 className="h-6 w-6 text-emerald-400" /> : <Circle className="h-6 w-6 text-slate-600 hover:text-accent-400" />}
                    </button>
                    <div className="min-w-0 flex-1 md:flex md:items-center md:gap-3">
                      <Link to={`/personnel/${e.personne_id}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <Avatar prenom={e.prenom} nom={e.nom} brancheKey={e.branche} size={34} />
                        <div className="min-w-0">
                          <div className={clsx('text-sm font-medium', e.fait ? 'text-slate-500 line-through' : 'text-white')}>{e.nature} · {e.prenom} {e.nom}</div>
                          <div className="mt-0.5 line-clamp-2 text-xs text-slate-500">{e.action}</div>
                        </div>
                      </Link>
                      <div className="mt-2 flex flex-wrap items-center gap-2 pl-[46px] md:mt-0 md:pl-0">
                        <BrancheBadge value={e.branche} />
                        <span className="text-xs text-slate-400">{e.responsable}</span>
                      </div>
                    </div>
                    <div className="shrink-0 self-start text-right md:w-32 md:self-center">
                      <div className="text-xs text-white md:text-sm">{fmtDate(e.date_prevue)}</div>
                      {!e.fait && <Badge color={g.color}>{e.jours < 0 ? `${-e.jours} j de retard` : `J-${e.jours}`}</Badge>}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
