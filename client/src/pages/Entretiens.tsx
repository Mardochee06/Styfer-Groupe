/**
 * Entretiens périodiques d'évaluation des salariés (guide missions RH 3.9) : planification,
 * compte rendu sur 7 critères avec faits observables, prise de connaissance, visa RH, export Word.
 */
import clsx from 'clsx';
import { motion } from 'motion/react';
import { CalendarPlus, ChevronRight, Download, FileCheck2, Lock, MessageSquareText, Stamp, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Button, Card, CardTitle, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtDate } from '../lib/constants';
import { toDocx, type Bloc } from '../lib/documents';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { C } from '../lib/theme';

export const TYPES: Record<string, string> = { PERIODIQUE: 'Entretien périodique', FIN_ESSAI: "Bilan de fin de période d'essai", AVANT_RENOUVELLEMENT: 'Avant renouvellement' };
export const CRITERES: [string, string][] = [
  ['qualite', 'Qualité du travail'], ['delais', 'Respect des délais'], ['assiduite', 'Assiduité et ponctualité'], ['maitrise', 'Maîtrise du poste'],
  ['equipe', 'Communication et travail d’équipe'], ['procedures', 'Respect des procédures et sécurité'], ['initiative', 'Initiative / progression'],
];
const NIVEAUX: [string, string, string][] = [['A_AMELIORER', 'À améliorer', 'À améliorer'], ['CONFORME', 'Conforme', 'Conforme aux attentes'], ['AU_DESSUS', 'Au-dessus', 'Au-dessus des attentes'], ['REMARQUABLE', 'Remarquable', 'Remarquable']];
const niveauLabel = (k?: string | null) => NIVEAUX.find((n) => n[0] === k)?.[2] ?? '—';
const TEXTES: [string, string, string][] = [
  ['reussites', 'Réussites principales', 'Résultats obtenus, faits marquants'],
  ['difficultes', 'Difficultés constatées', 'Faits précis, sans jugement de personne'],
  ['besoins_formation', 'Besoins de formation', 'À inscrire au plan de formation'],
  ['objectifs', 'Objectifs de la période suivante', 'Objectifs mesurables et datés'],
];

type Ent = {
  id: number; personne_id: number; type: string; periode: string; date_entretien: string; evaluateur: string; statut: 'PLANIFIE' | 'REALISE' | 'SIGNE' | 'VISE';
  criteres: Record<string, { niveau?: string | null; faits?: string | null }>; reussites: string | null; difficultes: string | null; besoins_formation: string | null; objectifs: string | null;
  prochain_point: string | null; connaissance_le: string | null; commentaire_collab: string | null; vise_par: string | null; vise_le: string | null;
  nom: string; prenom: string; branche: string; fonction: string; ref: string; type_contrat: string; date_fin: string | null;
  assiduite: { jours: number; presents: number; retards: number; absences: number };
};
type APlanifier = { id: number; nom: string; prenom: string; branche: string; fonction: string; type_contrat: string; date_entree: string; date_fin: string | null; encadreur: string | null };

/** Étape du circuit, lisible : un point de couleur + un libellé ; ambre seulement si en retard. */
export function etape(e: { statut: string; date_entretien: string }, today: string): { label: string; color: string; alerte?: boolean } {
  if (e.statut === 'PLANIFIE') return e.date_entretien <= today ? { label: 'Compte rendu à saisir', color: C.amber, alerte: true } : { label: `Prévu le ${fmtDate(e.date_entretien)}`, color: C.accent };
  if (e.statut === 'REALISE') return { label: 'Prise de connaissance à recueillir', color: C.accent };
  if (e.statut === 'SIGNE') return { label: 'À viser par la RH', color: C.accent };
  return { label: 'Visé et classé', color: C.green };
}

export default function Entretiens() {
  const { user } = useAuth();
  const role = user?.role ?? 'DAF';
  const { data, reload } = useApi<{ today: string; entretiens: Ent[]; aPlanifier: APlanifier[] }>('/entretiens');
  const [filtre, setFiltre] = useState<'COURS' | 'VISE' | 'TOUS'>('COURS');
  const [ouvert, setOuvert] = useState<number | null>(null);
  const [planif, setPlanif] = useState<APlanifier | 'choix' | null>(null);
  if (!data) return <Loader />;
  const enCours = data.entretiens.filter((e) => e.statut !== 'VISE');
  const liste = data.entretiens.filter((e) => filtre === 'TOUS' || (filtre === 'VISE' ? e.statut === 'VISE' : e.statut !== 'VISE'))
    .sort((a, b) => (filtre === 'COURS' ? a.date_entretien.localeCompare(b.date_entretien) : 0));
  const courant = data.entretiens.find((e) => e.id === ouvert) ?? null;

  return (
    <>
      <PageHeader title="Entretiens d'évaluation" subtitle="Salariés · critères connus et faits observables · aucune conséquence automatique (guide 3.9)">
        {role === 'DRH' && <Button onClick={() => setPlanif('choix')}><CalendarPlus className="h-4 w-4" /> Planifier un entretien</Button>}
      </PageHeader>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <div className="-mx-4 mb-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
            {([['COURS', 'En cours', enCours.length], ['VISE', 'Visés et classés', data.entretiens.length - enCours.length], ['TOUS', 'Tous', data.entretiens.length]] as const).map(([k, l, n]) => (
              <button key={k} onClick={() => setFiltre(k)} className={clsx('shrink-0 rounded-full border px-3 py-1.5 text-sm transition', filtre === k ? 'border-accent-400/40 bg-accent-400/15 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>
                {l} <span className={clsx('ml-1 text-xs', filtre === k ? 'text-accent-300' : 'text-slate-500')}>{n}</span>
              </button>
            ))}
          </div>
          {liste.length === 0 ? <Empty>Aucun entretien dans cette liste.</Empty> : (
            <div className="space-y-2">
              {liste.map((e, i) => {
                const s = etape(e, data.today);
                return (
                  <motion.button key={e.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }} onClick={() => setOuvert(e.id)}
                    className="glass flex w-full items-center gap-3 p-3 text-left transition hover:bg-white/5 md:p-4">
                    <Avatar prenom={e.prenom} nom={e.nom} brancheKey={e.branche} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-white">{e.prenom} {e.nom}</div>
                      <div className="truncate text-xs text-slate-400">{e.fonction}</div>
                      <div className="mt-1 text-xs text-slate-500">{TYPES[e.type]} · {fmtDate(e.date_entretien)} · avec {e.evaluateur}</div>
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs sm:hidden" style={s.alerte ? { color: s.color } : undefined}>
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} /><span className={s.alerte ? '' : 'text-slate-300'}>{s.label}</span>
                      </div>
                    </div>
                    <div className="hidden shrink-0 items-center gap-1.5 text-xs sm:flex" style={s.alerte ? { color: s.color } : undefined}>
                      <span className="h-2 w-2 rounded-full" style={{ background: s.color }} /><span className={s.alerte ? '' : 'text-slate-300'}>{s.label}</span>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>

        <Card className="h-fit p-4 md:p-5">
          <CardTitle icon={<CalendarPlus className="h-4 w-4" />}>À planifier</CardTitle>
          <p className="mb-3 text-xs text-slate-400">Salariés présents depuis plus de 3 mois, sans entretien depuis un an.</p>
          {data.aPlanifier.length === 0 ? <Empty>Tous les salariés ont un entretien prévu ou récent.</Empty> : (
            <div className="space-y-2">
              {data.aPlanifier.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-xl border border-white/10 p-2.5">
                  <Avatar prenom={p.prenom} nom={p.nom} brancheKey={p.branche} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">{p.prenom} {p.nom}</div>
                    <div className="truncate text-xs text-slate-500">{p.type_contrat}{p.date_fin ? ` jusqu'au ${fmtDate(p.date_fin)}` : ''} · depuis le {fmtDate(p.date_entree)}</div>
                  </div>
                  {role === 'DRH' && <button onClick={() => setPlanif(p)} className="shrink-0 text-xs font-medium text-accent-300 hover:underline">Planifier</button>}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {courant && <Fiche e={courant} today={data.today} role={role} onClose={() => setOuvert(null)} onChange={reload} />}
      {planif && <Planifier cible={planif === 'choix' ? null : planif} liste={data.aPlanifier} today={data.today} onClose={() => setPlanif(null)} onDone={() => { setPlanif(null); reload(); }} />}
    </>
  );
}

function Planifier({ cible, liste, today, onClose, onDone }: { cible: APlanifier | null; liste: APlanifier[]; today: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [pid, setPid] = useState<number | ''>(cible?.id ?? '');
  const p = liste.find((x) => x.id === pid);
  const proche = (x?: APlanifier) => !!x?.date_fin && x.type_contrat === 'CDD';
  const [f, setF] = useState({ type: proche(cible ?? undefined) ? 'AVANT_RENOUVELLEMENT' : 'PERIODIQUE', periode: '', date_entretien: today, evaluateur: cible?.encadreur ?? '' });
  useEffect(() => {
    if (!p) return;
    setF((x) => ({ ...x, type: proche(p) ? 'AVANT_RENOUVELLEMENT' : 'PERIODIQUE', evaluateur: p.encadreur ?? x.evaluateur,
      periode: proche(p) ? `CDD du ${fmtDate(p.date_entree).slice(0, 5)} au ${fmtDate(p.date_fin)}` : `Depuis le ${fmtDate(p.date_entree)}` }));
  }, [pid]); // eslint-disable-line react-hooks/exhaustive-deps
  const envoyer = async () => {
    try {
      await api('/entretiens', { method: 'POST', body: { personne_id: pid, ...f } });
      toast("Entretien planifié · échéance ajoutée au suivi RH"); onDone();
    } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <Modal open onClose={onClose} title="Planifier un entretien">
      <div className="space-y-3">
        <div><label className="label">Salarié</label>
          <select className="input" value={pid} onChange={(e) => setPid(Number(e.target.value))}>
            <option value="" disabled>Choisir…</option>
            {liste.map((x) => <option key={x.id} value={x.id}>{x.prenom} {x.nom} · {x.fonction}</option>)}
          </select>
        </div>
        <div><label className="label">Type d'entretien</label>
          <div className="grid grid-cols-3 gap-1.5">
            {Object.entries(TYPES).map(([k, l]) => (
              <button key={k} onClick={() => setF({ ...f, type: k })} className={clsx('rounded-xl border px-2 py-2 text-xs leading-tight transition', f.type === k ? 'border-accent-400/50 bg-accent-400/15 text-white' : 'border-white/10 text-slate-400')}>{l}</button>
            ))}
          </div>
        </div>
        <div><label className="label">Période évaluée</label><input className="input" value={f.periode} onChange={(e) => setF({ ...f, periode: e.target.value })} placeholder="Ex. : 1er semestre 2027" /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Date de l'entretien</label><input type="date" className="input" value={f.date_entretien} onChange={(e) => setF({ ...f, date_entretien: e.target.value })} /></div>
          <div><label className="label">Responsable évaluateur</label><input className="input" value={f.evaluateur} onChange={(e) => setF({ ...f, evaluateur: e.target.value })} /></div>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button disabled={!pid || f.periode.trim().length < 3 || f.evaluateur.trim().length < 3} onClick={envoyer}><CalendarPlus className="h-4 w-4" /> Planifier</Button>
        </div>
      </div>
    </Modal>
  );
}

function Fiche({ e, today, role, onClose, onChange }: { e: Ent; today: string; role: string; onClose: () => void; onChange: () => void }) {
  const toast = useToast();
  const [f, setF] = useState(() => ({ criteres: e.criteres ?? {}, reussites: e.reussites ?? '', difficultes: e.difficultes ?? '', besoins_formation: e.besoins_formation ?? '', objectifs: e.objectifs ?? '', prochain_point: e.prochain_point ?? '', date_entretien: e.date_entretien, evaluateur: e.evaluateur }));
  const [modifie, setModifie] = useState(false);
  const [lu, setLu] = useState({ date: today, commentaire: '' });
  const editable = role !== 'DAF' && (e.statut === 'PLANIFIE' || e.statut === 'REALISE');
  const maj = (x: Partial<typeof f>) => { setF({ ...f, ...x }); setModifie(true); };
  const crit = (k: string, x: { niveau?: string | null; faits?: string | null }) => maj({ criteres: { ...f.criteres, [k]: { ...f.criteres[k], ...x } } });
  const s = etape(e, today);
  const manquants = CRITERES.filter(([k]) => !f.criteres[k]?.niveau).length;
  const a = e.assiduite;

  const enregistrer = async (silencieux = false) => {
    try {
      await api(`/entretiens/${e.id}`, { method: 'PUT', body: f });
      setModifie(false); if (!silencieux) toast('Compte rendu enregistré'); onChange(); return true;
    } catch (err) { toast((err as Error).message, false); return false; }
  };
  const action = async (chemin: string, body: unknown, msg: string) => {
    try {
      if (modifie && !(await enregistrer(true))) return;
      await api(`/entretiens/${e.id}/${chemin}`, { method: 'POST', body });
      toast(msg); onChange();
    } catch (err) { toast((err as Error).message, false); }
  };
  const annuler = async () => {
    try { await api(`/entretiens/${e.id}`, { method: 'DELETE' }); toast('Entretien annulé'); onClose(); onChange(); } catch (err) { toast((err as Error).message, false); }
  };

  const exporter = async () => {
    const blocs: Bloc[] = [
      { t: 'kv', rows: [['Nom et prénom', `${e.prenom} ${e.nom}`], ['Fonction', e.fonction], ['Référence dossier', e.ref], ['Responsable évaluateur', f.evaluateur], ['Période évaluée', e.periode], ["Date de l'entretien", fmtDate(f.date_entretien)]] },
      { t: 'h', text: 'Appréciation par critère' },
      { t: 'kv', rows: CRITERES.map(([k, l]): [string, string] => [l, `${niveauLabel(f.criteres[k]?.niveau)}${f.criteres[k]?.faits ? ` – ${f.criteres[k]?.faits}` : ''}`]) },
      ...TEXTES.flatMap(([k, l]): Bloc[] => [{ t: 'h', text: l }, { t: 'p', text: (f as Record<string, any>)[k] || '—' }]),
      { t: 'kv', rows: [['Échéance du prochain point', fmtDate(f.prochain_point || null)], ['Prise de connaissance du collaborateur', e.connaissance_le ? `le ${fmtDate(e.connaissance_le)}` : '—'], ...(e.commentaire_collab ? [['Commentaire du collaborateur', e.commentaire_collab] as [string, string]] : [])] },
      { t: 'p', text: "La signature du collaborateur atteste de la prise de connaissance du compte rendu ; elle ne vaut pas accord. L'entretien n'entraîne aucune conséquence automatique." },
    ];
    const ref = `STYFER-RH-EE-${String(e.id).padStart(4, '0')}`;
    const blob = await toDocx({ titre: "COMPTE RENDU D'ENTRETIEN D'ÉVALUATION", sousTitre: TYPES[e.type], ref, date: fmtDate(today), blocs, signatures: ['Collaborateur – prise de connaissance', 'Responsable évaluateur · RH'] });
    const lien = document.createElement('a'); lien.href = URL.createObjectURL(blob); lien.download = `${ref}.docx`; lien.click();
  };

  return (
    <Modal open onClose={onClose} title={TYPES[e.type]} wide>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <Avatar prenom={e.prenom} nom={e.nom} brancheKey={e.branche} size={44} />
          <div className="min-w-0 flex-1">
            <div className="font-medium text-white">{e.prenom} {e.nom}</div>
            <div className="text-xs text-slate-400">{e.fonction} · {e.periode}</div>
          </div>
          <span className="flex w-full items-center gap-1.5 text-xs sm:w-auto" style={s.alerte ? { color: s.color } : undefined}>
            {e.statut === 'VISE' ? <Lock className="h-3.5 w-3.5 text-slate-400" /> : <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />}
            <span className={s.alerte ? '' : 'text-slate-300'}>{s.label}</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Date de l'entretien</label>{editable ? <input type="date" className="input" value={f.date_entretien} onChange={(x) => maj({ date_entretien: x.target.value })} /> : <div className="text-sm text-white">{fmtDate(f.date_entretien)}</div>}</div>
          <div><label className="label">Responsable évaluateur</label>{editable ? <input className="input" value={f.evaluateur} onChange={(x) => maj({ evaluateur: x.target.value })} /> : <div className="text-sm text-white">{f.evaluateur}</div>}</div>
        </div>

        <div>
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-slate-300">Appréciation / faits observables</h3>
            {editable && manquants > 0 && <span className="text-xs text-slate-500">{manquants} à apprécier</span>}
          </div>
          <div className="divide-y divide-white/5 rounded-xl border border-white/10">
            {CRITERES.map(([k, l]) => {
              const c = f.criteres[k] ?? {};
              return (
                <div key={k} className="space-y-2 p-3">
                  <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                    <div className="text-sm font-medium text-white">{l}</div>
                    {editable ? (
                      <div className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 p-0.5 md:w-[400px]">
                        {NIVEAUX.map(([nk, nl]) => (
                          <button key={nk} onClick={() => crit(k, { niveau: c.niveau === nk ? null : nk })}
                            className={clsx('rounded-lg px-1 py-1.5 text-[11px] font-medium leading-tight transition', c.niveau === nk ? 'bg-accent-500 text-on-accent' : 'text-slate-400 hover:text-white')}>{nl}</button>
                        ))}
                      </div>
                    ) : <span className="text-sm" style={c.niveau === 'A_AMELIORER' ? { color: C.amber } : undefined}><span className={c.niveau === 'A_AMELIORER' ? '' : 'text-slate-200'}>{niveauLabel(c.niveau)}</span></span>}
                  </div>
                  {k === 'assiduite' && a?.jours > 0 && (
                    <p className="text-xs text-slate-500">Pointage des 90 jours précédents : {Math.round((a.presents / a.jours) * 100)} % de présence, {a.retards} retard{a.retards > 1 ? 's' : ''}, {a.absences} absence{a.absences > 1 ? 's' : ''}. Donnée factuelle à commenter, sans conséquence automatique.</p>
                  )}
                  {editable ? <input className="input py-1.5 text-sm" placeholder="Faits observables, exemples ou preuves" value={c.faits ?? ''} onChange={(x) => crit(k, { faits: x.target.value })} />
                    : c.faits ? <p className="text-sm text-slate-400">{c.faits}</p> : null}
                </div>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {TEXTES.map(([k, l, ph]) => (
            <div key={k}>
              <label className="label">{l}</label>
              {editable ? <textarea rows={3} className="input resize-none" placeholder={ph} value={(f as Record<string, any>)[k]} onChange={(x) => maj({ [k]: x.target.value })} />
                : <p className="whitespace-pre-line text-sm text-white">{(f as Record<string, any>)[k] || <span className="text-slate-500">—</span>}</p>}
            </div>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div><label className="label">Échéance du prochain point</label>{editable ? <input type="date" className="input" value={f.prochain_point} onChange={(x) => maj({ prochain_point: x.target.value })} /> : <div className="text-sm text-white">{fmtDate(f.prochain_point || null)}</div>}</div>
          {f.besoins_formation && e.statut !== 'PLANIFIE' && role === 'DRH' && (
            <Link to="/formations" className="flex items-end text-sm text-accent-300 hover:underline">Inscrire le besoin au plan de formation →</Link>
          )}
        </div>

        {(e.connaissance_le || e.statut === 'REALISE') && (
          <div className="rounded-xl border border-white/10 p-3">
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-white"><UserCheck className="h-4 w-4 text-accent-400" />Prise de connaissance du collaborateur</div>
            {e.connaissance_le ? (
              <p className="text-sm text-slate-300">Le {fmtDate(e.connaissance_le)}.{e.commentaire_collab ? ` Commentaire : « ${e.commentaire_collab} »` : ' Pas de commentaire.'}</p>
            ) : role !== 'DAF' ? (
              <div className="grid gap-2 md:grid-cols-[160px_1fr]">
                <input type="date" className="input" value={lu.date} max={today} onChange={(x) => setLu({ ...lu, date: x.target.value })} />
                <input className="input" placeholder="Commentaire du collaborateur (facultatif)" value={lu.commentaire} onChange={(x) => setLu({ ...lu, commentaire: x.target.value })} />
              </div>
            ) : <p className="text-sm text-slate-400">En attente.</p>}
            <p className="mt-2 text-[11px] text-slate-500">La signature atteste la prise de connaissance ; elle ne vaut pas accord.</p>
          </div>
        )}
        {e.vise_par && <p className="text-xs text-slate-500">Visé par {e.vise_par} le {fmtDate(e.vise_le)} · compte rendu classé au dossier individuel.</p>}

        <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-4 sm:flex-row sm:items-center">
          <Button variant="ghost" onClick={exporter}><Download className="h-4 w-4" /> Word</Button>
          {role === 'DRH' && e.statut === 'PLANIFIE' && <Button variant="ghost" onClick={annuler}>Annuler l'entretien</Button>}
          <div className="hidden flex-1 sm:block" />
          {editable && <Button variant="secondary" disabled={!modifie} onClick={() => enregistrer()}>Enregistrer</Button>}
          {role !== 'DAF' && e.statut === 'PLANIFIE' && (
            <Button disabled={f.date_entretien > today} title={f.date_entretien > today ? "Possible à partir de la date de l'entretien" : undefined}
              onClick={() => action('realiser', {}, 'Compte rendu finalisé · point de suivi ajouté aux échéances')}><FileCheck2 className="h-4 w-4" /> Finaliser le compte rendu</Button>
          )}
          {role !== 'DAF' && e.statut === 'REALISE' && <Button onClick={() => action('connaissance', lu, 'Prise de connaissance enregistrée')}><UserCheck className="h-4 w-4" /> Enregistrer la prise de connaissance</Button>}
          {role === 'DRH' && e.statut === 'SIGNE' && <Button onClick={() => action('viser', {}, 'Compte rendu visé et classé')}><Stamp className="h-4 w-4" /> Viser et classer</Button>}
        </div>
      </div>
    </Modal>
  );
}

/** Carte du dossier individuel : entretiens d'évaluation de la personne. */
export function EntretiensCard({ personneId, today }: { personneId: number; today: string }) {
  const { data } = useApi<{ id: number; type: string; periode: string; date_entretien: string; evaluateur: string; statut: string; prochain_point: string | null; objectifs: string | null }[]>(`/entretiens/personne/${personneId}`);
  return (
    <Card className="p-5">
      <CardTitle icon={<MessageSquareText className="h-4 w-4" />} action={<Link to="/entretiens" className="text-xs text-slate-400 hover:text-white">Entretiens</Link>}>Entretiens d'évaluation</CardTitle>
      {!data ? <Loader /> : data.length === 0 ? <Empty>Aucun entretien d'évaluation.</Empty> : (
        <div className="space-y-3">
          {data.map((e) => {
            const s = etape(e, today);
            return (
              <div key={e.id} className="rounded-xl border border-white/10 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white">{TYPES[e.type]}</div>
                    <div className="text-xs text-slate-500">{fmtDate(e.date_entretien)} · {e.evaluateur}</div>
                  </div>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs" style={s.alerte ? { color: s.color } : undefined}><span className="h-2 w-2 rounded-full" style={{ background: s.color }} /><span className={s.alerte ? '' : 'text-slate-300'}>{s.label}</span></span>
                </div>
                {e.objectifs && <p className="mt-2 line-clamp-2 text-xs text-slate-400">Objectifs : {e.objectifs}</p>}
                {e.prochain_point && e.statut !== 'PLANIFIE' && <p className="mt-1 text-xs text-slate-500">Prochain point : {fmtDate(e.prochain_point)}</p>}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
