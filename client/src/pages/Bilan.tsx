import clsx from 'clsx';
import { motion } from 'motion/react';
import { ArrowDownRight, ArrowUpRight, CheckCircle2, ClipboardList, Download, NotebookPen, Send, Stamp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, CardTitle, Empty, Loader, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate } from '../lib/constants';
import { toDocx, type Bloc } from '../lib/documents';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

const RUBRIQUES = [
  ['actions', 'Actions réalisées / résultats obtenus'],
  ['difficultes', 'Difficultés rencontrées / risques'],
  ['mesures', 'Mesures correctives proposées'],
  ['priorites', 'Priorités et objectifs du mois suivant'],
] as const;
type Val = { valeur: number | null; total?: number };

const virgule = (n: number) => String(n).replace('.', ',');
const afficher = (v: Val, unite?: string) => (v.valeur == null ? '—' : `${virgule(v.valeur)}${v.total != null ? ` / ${v.total}` : ''}${unite ? ` ${unite}` : ''}`);
const ecart = (i: any) => (i.actuel.valeur == null || i.precedent.valeur == null || i.actuel.total != null ? null : Math.round((i.actuel.valeur - i.precedent.valeur) * 10) / 10);
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Ecart({ i }: { i: any }) {
  const e = ecart(i);
  if (e == null) return <span className="text-slate-600">—</span>;
  if (e === 0) return <span className="text-slate-500">=</span>;
  const Icon = e > 0 ? ArrowUpRight : ArrowDownRight;
  return <span className="inline-flex items-center gap-0.5 whitespace-nowrap text-slate-300"><Icon className="h-3.5 w-3.5 text-slate-500" />{e > 0 ? '+' : ''}{virgule(e)}{i.unite === '%' ? ' pt' : ''}</span>;
}

export default function Bilan() {
  const { user } = useAuth();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const mois = params.get('mois');
  const { data, reload } = useApi<any>(`/bilan${mois ? `?mois=${mois}` : ''}`);
  const [f, setF] = useState<Record<string, string>>({});
  const [com, setCom] = useState<Record<string, string>>({});
  const [modifie, setModifie] = useState(false);
  const [obs, setObs] = useState<string | null>(null);
  const moisRef = useRef<HTMLDivElement>(null);
  // Sur téléphone, garder le mois affiché visible dans la rangée défilante
  useEffect(() => {
    const row = moisRef.current;
    const t = row?.querySelector<HTMLElement>('[data-actif="1"]');
    if (row && t && row.scrollWidth > row.clientWidth) row.scrollTo({ left: t.offsetLeft - row.offsetLeft - 16 });
  }, [data?.mois]);
  const drh = user?.role === 'DRH';

  useEffect(() => {
    if (!data) return;
    setF(Object.fromEntries(RUBRIQUES.map(([k]) => [k, data.bilan[k] ?? ''])));
    setCom(data.bilan.commentaires ?? {});
    setModifie(false);
  }, [data]);

  if (!data) return <Loader />;
  const b = data.bilan;
  const editable = drh && b.statut !== 'VISE';
  const groupes = [...new Set<string>(data.indicateurs.map((i: any) => i.groupe))];
  const titre = majuscule(data.label);

  const enregistrer = async (silencieux = false) => {
    await api(`/bilan/${data.mois}`, { method: 'PUT', body: { ...f, commentaires: com } });
    setModifie(false);
    if (!silencieux) toast('Bilan enregistré');
  };
  const transmettre = async () => {
    try {
      await enregistrer(true);
      await api(`/bilan/${data.mois}/transmettre`, { method: 'POST' });
      toast('Bilan transmis au DG Finances & Logistique pour visa');
      reload();
    } catch (e) { toast((e as Error).message, false); }
  };
  const viser = async () => {
    try { await api(`/bilan/${data.mois}/viser`, { method: 'POST' }); toast('Bilan visé'); reload(); } catch (e) { toast((e as Error).message, false); }
  };
  const reprendreJournal = () => {
    const lignes = data.activites.map((a: any) => `${fmtDate(a.created_at.slice(0, 10)).slice(0, 5)} – ${a.message}`).join('\n');
    setF({ ...f, actions: [f.actions?.trim(), lignes].filter(Boolean).join('\n') });
    setModifie(true);
  };

  const exporter = async () => {
    const blocs: Bloc[] = [
      { t: 'kv', rows: [['Période', `${titre}${data.enCours ? ` (au ${fmtDate(data.periode.fin)})` : ''}`], ['Préparé par', 'Directeur général chargé des RH et de la communication'], ['Statut', b.statut === 'VISE' ? `Visé le ${fmtDate(b.vise_le)}` : b.statut === 'TRANSMIS' ? `Transmis le ${fmtDate(b.transmis_le)}, visa attendu` : 'Brouillon']] },
      ...groupes.flatMap((g): Bloc[] => [
        { t: 'h', text: `Indicateurs · ${g}` },
        { t: 'kv', rows: data.indicateurs.filter((i: any) => i.groupe === g).map((i: any): [string, string] => {
          const e = ecart(i);
          return [i.label, `${afficher(i.actuel, i.unite)}  (${data.precedentLabel} : ${afficher(i.precedent, i.unite)}${e != null && e !== 0 ? `, écart ${e > 0 ? '+' : ''}${virgule(e)}${i.unite === '%' ? ' pt' : ''}` : ''})${com[i.key] ? ` – ${com[i.key]}` : ''}`];
        }) },
      ]),
      { t: 'h', text: 'Bilan des activités RH du mois' },
      ...RUBRIQUES.flatMap(([k, l]): Bloc[] => [{ t: 'h', text: l }, ...((f[k] || '—').split('\n').filter(Boolean).map((text): Bloc => ({ t: 'p', text })))]),
    ];
    const ref = `STYFER-RH-TB-${data.mois}`;
    const blob = await toDocx({ titre: 'TABLEAU DE BORD MENSUEL RH', sousTitre: titre, ref, date: fmtDate(data.today), blocs, signatures: ['Préparé par le DG RH & Communication', 'Visa du DG Finances & Logistique'] });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${ref}.docx`;
    a.click();
  };

  const statut = b.statut === 'VISE'
    ? <span className="flex items-center gap-1.5 text-sm text-slate-300"><CheckCircle2 className="h-4 w-4" style={{ color: C.green }} />Visé par {b.vise_par} le {fmtDate(b.vise_le)}</span>
    : b.statut === 'TRANSMIS'
      ? <Badge color={user?.role === 'DAF' ? C.amber : C.accent}>Transmis le {fmtDate(b.transmis_le)} · visa attendu</Badge>
      : <span className="text-sm text-slate-400">Brouillon · non transmis</span>;

  return (
    <>
      <PageHeader title="Bilan mensuel RH" subtitle="Tableau de bord mensuel : indicateurs calculés automatiquement, bilan rédigé par la Direction RH et visé par la Direction Finances">
        <Button variant="ghost" onClick={exporter}><Download className="h-4 w-4" /> Word (.docx)</Button>
      </PageHeader>

      <div ref={moisRef} className="relative -mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
        {data.mois_disponibles.map((m: any) => (
          <button key={m.mois} data-actif={m.mois === data.mois ? '1' : undefined} onClick={() => setParams({ mois: m.mois })}
            className={clsx('flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs', m.mois === data.mois ? 'border-accent-400/50 bg-accent-400/15 text-accent-200' : 'border-white/10 text-slate-400')}>
            {majuscule(m.label)}
            {m.statut === 'VISE' && <CheckCircle2 className="h-3 w-3" style={{ color: C.green }} />}
          </button>
        ))}
      </div>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">{titre}{data.enCours && <span className="ml-2 text-sm font-normal text-slate-500">mois en cours, au {fmtDate(data.periode.fin)}</span>}</h2>
          <div className="mt-1">{statut}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {editable && <Button variant="ghost" disabled={!modifie} onClick={() => enregistrer()}>Enregistrer</Button>}
          {drh && b.statut !== 'VISE' && <Button onClick={transmettre}><Send className="h-4 w-4" /> {b.statut === 'TRANSMIS' ? 'Transmettre à nouveau' : 'Transmettre pour visa'}</Button>}
          {user?.role === 'DAF' && b.statut === 'TRANSMIS' && <Button onClick={viser}><Stamp className="h-4 w-4" /> Viser le bilan</Button>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardTitle icon={<ClipboardList className="h-4 w-4" />}>Indicateurs clés</CardTitle>
          {editable && <p className="-mt-2 mb-3 text-xs text-slate-500">Touchez un indicateur pour expliquer son évolution.</p>}
          <div className="mb-3 hidden grid-cols-[1fr_80px_80px_64px] gap-2 border-b border-white/10 pb-2 text-[11px] uppercase tracking-wider text-slate-500 sm:grid">
            <span>Indicateur</span><span className="text-right">{data.precedentLabel.split(' ')[0]}</span><span className="text-right">{data.label.split(' ')[0]}</span><span className="text-right">Écart</span>
          </div>
          <div className="space-y-5">
            {groupes.map((g) => (
              <div key={g}>
                <div className="mb-1.5 text-xs font-semibold text-slate-400">{g}</div>
                <div className="space-y-0.5">
                  {data.indicateurs.filter((i: any) => i.groupe === g).map((i: any, k: number) => (
                    <motion.div key={i.key} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: k * 0.02 }}
                      onClick={() => editable && setObs(i.key)} className={clsx('-mx-2 rounded-lg px-2 py-2', editable && 'cursor-pointer hover:bg-white/[0.03]')}>
                      <div className="grid grid-cols-[1fr_auto] items-baseline gap-x-2 gap-y-1 text-sm sm:grid-cols-[1fr_80px_80px_64px]">
                        <span className="text-slate-300">{i.label}</span>
                        <span className="hidden text-right text-slate-500 sm:block">{afficher(i.precedent, i.unite)}</span>
                        <span className="text-right font-display font-semibold text-white">{afficher(i.actuel, i.unite)}</span>
                        <span className="col-span-2 flex justify-between text-xs text-slate-500 sm:col-span-1 sm:block sm:text-right sm:text-sm">
                          <span className="sm:hidden">{majuscule(data.precedentLabel.split(' ')[0])} : {afficher(i.precedent, i.unite)}</span>
                          <Ecart i={i} />
                        </span>
                      </div>
                      {editable && obs === i.key
                        ? <input autoFocus className="input mt-1.5 py-1.5 text-xs" placeholder="Observation / explication de l'écart" value={com[i.key] ?? ''} onBlur={() => setObs(null)} onKeyDown={(e) => e.key === 'Enter' && setObs(null)} onChange={(e) => { setCom({ ...com, [i.key]: e.target.value }); setModifie(true); }} />
                        : com[i.key] && <div className="mt-0.5 text-xs text-slate-400">{com[i.key]}</div>}
                    </motion.div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] text-slate-500">Valeurs calculées à partir des registres de l'application. Les dossiers complets ne sont connus qu'à date : pas de comparaison avec le mois précédent.{data.enCours && ' Mois en cours : les écarts comparent une partie du mois à un mois complet.'}</p>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardTitle icon={<NotebookPen className="h-4 w-4" />} action={editable && data.activites.length > 0 && <button onClick={reprendreJournal} className="whitespace-nowrap text-xs text-accent-400 hover:underline">Reprendre le journal du mois</button>}>
              Bilan des activités RH
            </CardTitle>
            <div className="space-y-4">
              {RUBRIQUES.map(([k, l]) => (
                <div key={k}>
                  <div className="label">{l}</div>
                  {editable
                    ? <textarea rows={k === 'actions' ? 5 : 3} className="input resize-y" value={f[k] ?? ''} onChange={(e) => { setF({ ...f, [k]: e.target.value }); setModifie(true); }} />
                    : <div className="whitespace-pre-line text-sm text-slate-200">{f[k]?.trim() || <span className="text-slate-500">—</span>}</div>}
                </div>
              ))}
            </div>
            <div className="mt-4 border-t border-white/5 pt-3 text-xs text-slate-500">Préparé par : Directeur général chargé des ressources humaines{b.prepare_par ? ` (${b.prepare_par})` : ''}</div>
          </Card>

          <Card>
            <CardTitle icon={<ClipboardList className="h-4 w-4" />} action={<span className="text-xs text-slate-500">{data.activites.length}</span>}>Journal des activités du mois</CardTitle>
            {data.activites.length ? (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {data.activites.map((a: any) => (
                  <div key={a.id} className="flex gap-3 text-sm">
                    <span className="w-12 shrink-0 text-xs text-slate-500">{fmtDate(a.created_at.slice(0, 10)).slice(0, 5)}</span>
                    <div className="min-w-0"><span className="text-xs text-slate-500">{a.domaine} · </span><span className="text-slate-300">{a.message}</span></div>
                  </div>
                ))}
              </div>
            ) : <Empty>Aucune activité inscrite au journal pour ce mois.</Empty>}
          </Card>
        </div>
      </div>
    </>
  );
}
