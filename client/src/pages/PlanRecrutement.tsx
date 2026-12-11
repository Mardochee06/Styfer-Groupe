/**
 * Plan prévisionnel de recrutement (guide missions RH 3.10 D) : besoins des branches par trimestre,
 * budget mensuel et coût estimé sur l'année, avis budgétaire, réalisation. Export Word du plan.
 */
import clsx from 'clsx';
import { ArrowLeft, CalendarRange, CheckCircle2, Download, Users, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, BrancheBadge, Button, Card, CardTitle, Empty, Loader, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, fmtDate, fmtFCFA } from '../lib/constants';
import { toDocx, type Bloc } from '../lib/documents';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type P = Record<string, any>;
const trimestre = (d?: string | null) => (d ? Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1 : null);
/** Mois de présence sur l'année civile à partir de la date souhaitée (estimation). */
const mois = (d: string | null, annee: number) => (d && Number(d.slice(0, 4)) === annee ? 13 - Number(d.slice(5, 7)) : 12);
const coutAnnuel = (p: P, annee: number) => (p.budget_mensuel ?? 0) * p.nombre * mois(p.date_souhaitee, annee);
const AVIS: Record<string, [string, () => string]> = { FAVORABLE: ['Autorisé', () => C.green], EN_ATTENTE: ['Avis attendu', () => C.amber], DEFAVORABLE: ['Non retenu', () => C.red] };

export default function PlanRecrutement() {
  const { user } = useAuth();
  const toast = useToast();
  const [annee, setAnnee] = useState<number | null>(null);
  const { data, reload } = useApi<{ today: string; annee: number; annees: number[]; postes: P[]; effectifs: Record<string, number> }>(`/recrutement/plan${annee ? `?annee=${annee}` : ''}`);
  if (!data) return <Loader />;
  const a = data.annee;
  const retenus = data.postes.filter((p) => p.avis_budget !== 'DEFAVORABLE');
  const autorises = data.postes.filter((p) => p.avis_budget === 'FAVORABLE');
  const somme = (l: P[], f: (p: P) => number) => l.reduce((s, p) => s + f(p), 0);
  const prevus = somme(retenus, (p) => p.nombre);
  const pourvus = somme(autorises, (p) => Math.min(p.pourvus, p.nombre));
  const parT = [1, 2, 3, 4].map((t) => somme(retenus.filter((p) => trimestre(p.date_souhaitee) === t), (p) => p.nombre));

  const avis = async (p: P, v: string) => {
    try { await api(`/recrutement/postes/${p.id}/avis`, { method: 'POST', body: { avis: v } }); toast(`Avis ${v === 'FAVORABLE' ? 'favorable' : 'défavorable'} : ${p.intitule}`); reload(); } catch (e) { toast((e as Error).message, false); }
  };
  const exporter = async () => {
    const blocs: Bloc[] = [
      { t: 'kv', rows: [['Année', String(a)], ['Postes prévus', String(prevus)], ['Postes autorisés', String(somme(autorises, (p) => p.nombre))], ['Coût estimé des postes autorisés', fmtFCFA(somme(autorises, (p) => coutAnnuel(p, a)))], ['Coût estimé de l’ensemble du plan', fmtFCFA(somme(retenus, (p) => coutAnnuel(p, a)))]] },
      ...BRANCH_KEYS.flatMap((b): Bloc[] => {
        const l = data.postes.filter((p) => p.branche === b);
        return l.length ? [{ t: 'h', text: BRANCHES[b].label }, ...l.map((p): Bloc => ({ t: 'kv', rows: [
          ['Poste à pourvoir', p.intitule], ['Nombre souhaité', String(p.nombre)], ['Motif du besoin', p.motif ?? '—'], ['Date souhaitée', `${fmtDate(p.date_souhaitee)} (T${trimestre(p.date_souhaitee) ?? '—'})`],
          ['Budget', p.budget_mensuel ? `${fmtFCFA(p.budget_mensuel)} par mois et par personne · ${fmtFCFA(coutAnnuel(p, a))} sur ${a}` : '—'], ['Avis budgétaire', AVIS[p.avis_budget][0]], ['Réalisé', `${p.pourvus}/${p.nombre}`]] }))] : [];
      }),
      { t: 'p', text: `Coût estimé : budget mensuel × nombre × mois restants dans l'année à partir de la date souhaitée (hors charges sociales). Les besoins sont établis avec chaque branche, puis autorisés au vu du budget (guide 3.10).` },
    ];
    const blob = await toDocx({ titre: 'PLAN PRÉVISIONNEL DE RECRUTEMENT', sousTitre: `Année ${a}`, ref: `STYFER-RH-PPR-${a}`, date: fmtDate(data.today), blocs, signatures: ['Directeur général RH & Communication', 'Directeur général Finances & Logistique'] });
    const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = `STYFER-RH-PPR-${a}.docx`; l.click();
  };

  return (
    <div className="space-y-5">
      <Link to="/recrutement" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft className="h-4 w-4" /> Recrutement</Link>
      <PageHeader title="Plan prévisionnel" subtitle="Besoins des branches, budget et calendrier de recrutement (guide 3.10 D)">
        <Button variant="ghost" onClick={exporter}><Download className="h-4 w-4" /> Exporter le plan (.docx)</Button>
      </PageHeader>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {data.annees.map((y) => (
          <button key={y} onClick={() => setAnnee(y)} className={clsx('shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition', y === a ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>{y}</button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { icon: Users, label: 'Postes prévus', v: String(prevus), sub: `${data.postes.length} besoin${data.postes.length > 1 ? 's' : ''} exprimé${data.postes.length > 1 ? 's' : ''}` },
          { icon: CheckCircle2, label: 'Autorisés', v: String(somme(autorises, (p) => p.nombre)), sub: `${somme(data.postes.filter((p) => p.avis_budget === 'EN_ATTENTE'), (p) => p.nombre)} en attente d'avis` },
          { icon: CalendarRange, label: 'Pourvus', v: `${pourvus}`, sub: prevus ? `${Math.round((pourvus / Math.max(somme(autorises, (p) => p.nombre), 1)) * 100)} % des postes autorisés` : '—' },
          { icon: Wallet, label: `Coût estimé ${a}`, v: fmtFCFA(somme(autorises, (p) => coutAnnuel(p, a))), sub: `${fmtFCFA(somme(retenus, (p) => coutAnnuel(p, a)))} si tout le plan est autorisé` },
        ].map((k, i) => (
          <Card key={k.label} delay={0.03 * i}>
            <k.icon className="h-5 w-5" style={{ color: C.accent }} />
            <div className="mt-3 text-xs text-slate-400">{k.label}</div>
            <div className="mt-0.5 font-display text-xl font-bold text-white md:text-2xl">{k.v}</div>
            <div className="mt-1 text-xs text-slate-500">{k.sub}</div>
          </Card>
        ))}
      </div>

      <Card delay={0.1}>
        <CardTitle icon={<CalendarRange className="h-4 w-4" />}>Calendrier · postes prévus par trimestre</CardTitle>
        <div className="grid grid-cols-4 gap-2">
          {parT.map((n, i) => (
            <div key={i} className="rounded-2xl border border-white/10 p-3 text-center">
              <div className="text-xs text-slate-500">T{i + 1}</div>
              <div className="font-display text-2xl font-bold text-white">{n}</div>
              <div className="mx-auto mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-accent-400" style={{ width: `${prevus ? (n / Math.max(...parT, 1)) * 100 : 0}%` }} /></div>
            </div>
          ))}
        </div>
      </Card>

      {!data.postes.length ? <Card><Empty>Aucun besoin exprimé pour {a}. Ajoutez des postes depuis la page Recrutement.</Empty></Card> : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {BRANCH_KEYS.filter((b) => data.postes.some((p) => p.branche === b)).map((b, i) => {
            const l = data.postes.filter((p) => p.branche === b);
            return (
              <Card key={b} delay={0.12 + i * 0.03}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <BrancheBadge value={b} />
                  <span className="text-xs text-slate-400">Effectif actuel : {data.effectifs[b] ?? 0} salarié{(data.effectifs[b] ?? 0) > 1 ? 's' : ''}</span>
                </div>
                <div className="space-y-2">
                  {l.map((p) => (
                    <div key={p.id} className="rounded-2xl border border-white/10 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white">{p.nombre > 1 ? `${p.nombre} × ` : ''}{p.intitule}</div>
                          <div className="mt-0.5 text-xs text-slate-400">{p.motif ?? '—'}</div>
                        </div>
                        <Badge color={AVIS[p.avis_budget][1]()}>{AVIS[p.avis_budget][0]}</Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-400">
                        <span>T{trimestre(p.date_souhaitee) ?? '—'} · {fmtDate(p.date_souhaitee)}</span>
                        <span>{p.budget_mensuel ? `${fmtFCFA(p.budget_mensuel)} / mois` : 'Budget non chiffré'}</span>
                        {p.budget_mensuel ? <span>{fmtFCFA(coutAnnuel(p, a))} sur {a}</span> : null}
                        {p.avis_budget === 'FAVORABLE' && <span style={{ color: p.pourvus >= p.nombre ? C.green : undefined }}>Pourvu{p.nombre > 1 ? 's' : ''} : {p.pourvus}/{p.nombre}</span>}
                      </div>
                      {user?.role === 'DAF' && p.avis_budget === 'EN_ATTENTE' && (
                        <div className="mt-3 flex gap-2">
                          <Button className="px-3 py-1.5 text-xs" onClick={() => avis(p, 'FAVORABLE')}>Favorable</Button>
                          <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={() => avis(p, 'DEFAVORABLE')}>Défavorable</Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <p className="text-xs text-slate-500">Coût estimé : budget mensuel × nombre × mois restants dans l'année à partir de la date souhaitée, hors charges sociales. Un poste n'est publié qu'après avis budgétaire favorable.</p>
    </div>
  );
}
