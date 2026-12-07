import clsx from 'clsx';
import { motion } from 'motion/react';
import { BookOpenCheck, CalendarDays, Check, CheckCircle2, Coins, Plus, Target, ThumbsDown, ThumbsUp, Users, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Badge, Button, Card, CardTitle, Counter, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, branche, fmtDate, fmtFCFA } from '../lib/constants';
import { C, isLight } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

const MOIS_COURT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const PRIORITE: Record<string, string> = { SECURITE: 'Sécurité', HAUTE: 'Haute', NORMALE: 'Normale' };
const OBJECTIFS = [['OUI', 'Atteints'], ['PARTIEL', 'Partiellement'], ['NON', 'Non atteints']] as const;
const objColor = (o: string) => (o === 'OUI' ? C.green : o === 'PARTIEL' ? C.accent : C.amber);

/** Ce qui reste à faire sur une formation (badge d'attention). */
function aFaire(f: any, today: string) {
  if (f.statut === 'ANNULEE') return null;
  if (f.statut === 'PLANIFIEE' && f.avis_budget === 'EN_ATTENTE') return 'Avis budgétaire attendu';
  if (f.statut === 'PLANIFIEE' && f.avis_budget === 'DEFAVORABLE') return 'Budget refusé';
  if (f.statut === 'PLANIFIEE' && f.date_debut <= today) return 'Émargement à clôturer';
  if (f.statut === 'REALISEE' && f.participants.some((p: any) => p.present && !p.objectifs)) return 'À évaluer';
  return null;
}

export default function Formations() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, reload } = useApi<any>('/formations');
  const { data: personnes } = useApi<any[]>('/personnes');
  const [filtre, setFiltre] = useState<'TOUTES' | 'A_VENIR' | 'REALISEES'>('TOUTES');
  const [ouverte, setOuverte] = useState<number | null>(null);
  const [nouvelle, setNouvelle] = useState(false);
  const drh = user?.role === 'DRH';

  const liste = useMemo(() => (data?.formations ?? []).filter((f: any) =>
    filtre === 'TOUTES' || (filtre === 'REALISEES' ? f.statut === 'REALISEE' : f.statut === 'PLANIFIEE')), [data, filtre]);
  if (!data || !personnes) return <Loader />;

  const fs = data.formations.filter((f: any) => f.statut !== 'ANNULEE');
  const realisees = fs.filter((f: any) => f.statut === 'REALISEE');
  const formes = new Set(realisees.flatMap((f: any) => f.participants.filter((p: any) => p.present).map((p: any) => p.personne_id))).size;
  const evals = realisees.flatMap((f: any) => f.participants.filter((p: any) => p.objectifs));
  const tauxObj = evals.length ? Math.round((evals.filter((p: any) => p.objectifs === 'OUI').length / evals.length) * 100) : 0;
  const budget = fs.filter((f: any) => f.avis_budget === 'FAVORABLE').reduce((a: number, f: any) => a + f.cout, 0);
  const formation = ouverte ? data.formations.find((f: any) => f.id === ouverte) : null;

  return (
    <>
      <PageHeader title="Formations" subtitle="Plan de formation, autorisation du coût, feuille d'émargement et évaluation des acquis (guide 3.8)">
        {drh && <Button onClick={() => setNouvelle(true)}><Plus className="h-4 w-4" /> Nouvelle formation</Button>}
      </PageHeader>

      <div className="mb-6 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4">
        {[
          { icon: BookOpenCheck, label: 'Formations réalisées', v: realisees.length, s: ` / ${fs.length}` },
          { icon: Users, label: 'Personnes formées', v: formes },
          { icon: Target, label: 'Objectifs atteints', v: tauxObj, s: ' %' },
          { icon: Coins, label: 'Budget validé (FCFA)', v: budget },
        ].map((k, i) => (
          <Card key={k.label} delay={i * 0.05} className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: `${C.accent}1f`, color: C.accent, boxShadow: isLight() ? undefined : `0 0 18px -6px ${C.accent}` }}><k.icon className="h-5 w-5" /></div>
            <div className="min-w-0"><div className="whitespace-nowrap font-display text-2xl font-bold text-white"><Counter value={k.v} suffix={k.s ?? ''} /></div><div className="text-xs text-slate-400">{k.label}</div></div>
          </Card>
        ))}
      </div>

      <Card>
        <CardTitle icon={<CalendarDays className="h-4 w-4" />}>Plan de formation 2027</CardTitle>
        <div className="-mx-5 mb-4 flex gap-1.5 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:px-0">
          {([['TOUTES', 'Toutes'], ['A_VENIR', 'Planifiées'], ['REALISEES', 'Réalisées']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setFiltre(k)} className={clsx('shrink-0 rounded-full border px-3 py-1 text-xs', filtre === k ? 'border-accent-400/50 bg-accent-400/15 text-accent-200' : 'border-white/10 text-slate-400')}>{l}</button>
          ))}
        </div>
        {!liste.length ? <Empty>Aucune formation.</Empty> : (
          <div className="space-y-2">
            {liste.map((f: any, i: number) => {
              const alerte = aFaire(f, data.today);
              const presents = f.participants.filter((p: any) => p.present).length;
              return (
                <motion.button key={f.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }}
                  onClick={() => setOuverte(f.id)} className={clsx('flex w-full flex-wrap items-start gap-x-4 gap-y-2 rounded-xl border border-white/5 bg-white/[0.02] p-3 text-left transition hover:border-white/15 sm:items-center', f.statut === 'ANNULEE' && 'opacity-50')}>
                  <div className="w-12 shrink-0 text-center">
                    <div className="font-display text-xl font-bold leading-none text-white">{Number(f.date_debut.slice(8, 10))}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{MOIS_COURT[Number(f.date_debut.slice(5, 7)) - 1]}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium leading-snug text-white">{f.intitule}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{f.public_cible ?? (f.branche ? branche(f.branche).label : 'Toutes branches')}</span>
                      {f.duree && <span>{f.duree}</span>}
                      <span>{f.cout ? fmtFCFA(f.cout) : 'Sans coût'}</span>
                      {f.priorite === 'SECURITE' && <span className="text-slate-300">Priorité sécurité</span>}
                    </div>
                  </div>
                  <div className="ml-16 flex w-full items-center justify-between gap-2 sm:ml-0 sm:w-auto sm:shrink-0 sm:flex-col sm:items-end sm:gap-1.5 sm:text-right">
                    {alerte ? <Badge color={C.amber}>{alerte}</Badge> : (
                      <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-300">
                        <span className="h-2 w-2 rounded-full" style={{ background: f.statut === 'REALISEE' ? C.green : f.statut === 'ANNULEE' ? C.slate : C.accent }} />
                        {f.statut === 'REALISEE' ? 'Réalisée' : f.statut === 'ANNULEE' ? 'Annulée' : 'Planifiée'}
                      </span>
                    )}
                    <span className="whitespace-nowrap text-[11px] text-slate-500">{f.statut === 'REALISEE' ? `${presents} / ${f.participants.length} présents` : `${f.participants.length} inscrit${f.participants.length > 1 ? 's' : ''}`}</span>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </Card>

      <Modal open={!!formation} onClose={() => setOuverte(null)} title={formation?.intitule ?? ''} wide>
        {formation && <Fiche f={formation} today={data.today} personnes={personnes} role={user?.role ?? ''} onChange={reload} toast={toast} />}
      </Modal>
      <Modal open={nouvelle} onClose={() => setNouvelle(false)} title="Nouvelle formation" wide>
        <Nouvelle personnes={personnes} today={data.today} onDone={() => { setNouvelle(false); reload(); }} />
      </Modal>
    </>
  );
}

/** Choix des participants : raccourcis par groupe + liste à cocher. */
function ChoixParticipants({ personnes, value, onChange }: { personnes: any[]; value: number[]; onChange: (v: number[]) => void }) {
  const [q, setQ] = useState('');
  const actifs = personnes.filter((p) => p.situation !== 'Sorti');
  const groupes: [string, number[]][] = [
    ['Stagiaires', actifs.filter((p) => p.statut === 'Stagiaire').map((p) => p.id)],
    ...BRANCH_KEYS.map((b): [string, number[]] => [BRANCHES[b].short, actifs.filter((p) => p.branche === b && p.statut === 'Salarié').map((p) => p.id)]),
  ];
  const ajouter = (ids: number[]) => onChange([...new Set([...value, ...ids])]);
  const visibles = actifs.filter((p) => `${p.prenom} ${p.nom}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {groupes.filter(([, ids]) => ids.length).map(([l, ids]) => (
          <button key={l} type="button" onClick={() => ajouter(ids)} className="rounded-full border border-white/10 px-2.5 py-1 text-xs text-slate-400 hover:text-white">+ {l === 'Stagiaires' ? 'Tous les stagiaires' : `Équipe ${l}`}</button>
        ))}
        {value.length > 0 && <button type="button" onClick={() => onChange([])} className="rounded-full px-2.5 py-1 text-xs text-slate-500 hover:text-white">Vider</button>}
      </div>
      <input className="input mb-2" placeholder="Rechercher une personne…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="max-h-52 space-y-0.5 overflow-y-auto rounded-xl border border-white/10 p-1">
        {visibles.map((p) => {
          const on = value.includes(p.id);
          return (
            <button key={p.id} type="button" onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])}
              className={clsx('flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm', on ? 'bg-accent-400/10 text-white' : 'text-slate-300 hover:bg-white/5')}>
              <span className={clsx('grid h-4 w-4 shrink-0 place-items-center rounded border', on ? 'border-accent-400 bg-accent-500 text-on-accent' : 'border-slate-500/60')}>{on && <Check className="h-3 w-3" />}</span>
              <span className="min-w-0 flex-1">{p.prenom} {p.nom}</span>
              <span className="shrink-0 text-[11px] text-slate-500">{p.statut === 'Stagiaire' ? 'Stagiaire · ' : ''}{branche(p.branche).short}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-1 text-xs text-slate-500">{value.length} participant{value.length > 1 ? 's' : ''}</div>
    </div>
  );
}

function Fiche({ f, today, personnes, role, onChange, toast }: { f: any; today: string; personnes: any[]; role: string; onChange: () => void; toast: (m: string, ok?: boolean) => void }) {
  const [liste, setListe] = useState<number[] | null>(null);
  const [bilan, setBilan] = useState(f.bilan ?? '');
  const drh = role === 'DRH';
  const saisie = drh || role === 'SECRETARIAT';
  const autorisee = f.avis_budget === 'FAVORABLE';
  const emargement = saisie && autorisee && f.date_debut <= today && f.statut === 'PLANIFIEE';
  const appel = async (fn: () => Promise<unknown>, msg?: string) => {
    try { await fn(); if (msg) toast(msg); onChange(); } catch (e) { toast((e as Error).message, false); }
  };
  const maj = (pid: number, body: object) => appel(() => api(`/formations/${f.id}/participants/${pid}`, { method: 'PATCH', body }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm sm:grid-cols-2">
        <div className="sm:col-span-2"><div className="text-xs text-slate-500">Objectif opérationnel</div><div className="text-white">{f.objectif ?? '—'}</div></div>
        <div><div className="text-xs text-slate-500">Date et durée</div><div className="text-slate-300">{fmtDate(f.date_debut)}{f.duree ? ` · ${f.duree}` : ''}</div></div>
        <div><div className="text-xs text-slate-500">Formateur · lieu</div><div className="text-slate-300">{f.formateur ?? '—'}{f.lieu ? ` · ${f.lieu}` : ''}</div></div>
        <div><div className="text-xs text-slate-500">Public · priorité</div><div className="text-slate-300">{f.public_cible ?? '—'} · {PRIORITE[f.priorite]}</div></div>
        <div>
          <div className="text-xs text-slate-500">Coût estimé · autorisation</div>
          <div className="flex flex-wrap items-center gap-2 text-slate-300">
            {f.cout ? fmtFCFA(f.cout) : 'Sans coût'}
            {f.avis_budget === 'EN_ATTENTE' ? <Badge color={C.amber}>Avis budgétaire attendu</Badge> : <span className="text-xs text-slate-500">{f.avis_budget === 'FAVORABLE' ? (f.cout ? '· budget validé' : '· autorisée') : '· budget refusé'}</span>}
          </div>
        </div>
      </div>

      {role === 'DAF' && f.statut === 'PLANIFIEE' && f.avis_budget === 'EN_ATTENTE' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
          <span className="text-sm text-slate-300">Autoriser la dépense de {fmtFCFA(f.cout)} ?</span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => appel(() => api(`/formations/${f.id}/avis`, { method: 'POST', body: { avis: 'FAVORABLE' } }), 'Budget validé')}><ThumbsUp className="h-4 w-4" /> Favorable</Button>
            <Button variant="danger" onClick={() => appel(() => api(`/formations/${f.id}/avis`, { method: 'POST', body: { avis: 'DEFAVORABLE' } }), 'Avis défavorable enregistré')}><ThumbsDown className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="font-display text-xs font-semibold uppercase tracking-wider text-slate-400">
            {emargement || f.statut === 'REALISEE' ? "Feuille d'émargement" : 'Participants convoqués'} · {f.participants.length}
          </div>
          {saisie && f.statut === 'PLANIFIEE' && liste == null && <button onClick={() => setListe(f.participants.map((p: any) => p.personne_id))} className="text-xs text-accent-400 hover:underline">Modifier la liste</button>}
        </div>

        {liste != null ? (
          <div className="space-y-3">
            <ChoixParticipants personnes={personnes} value={liste} onChange={setListe} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setListe(null)}>Annuler</Button>
              <Button onClick={() => appel(() => api(`/formations/${f.id}/participants`, { method: 'PUT', body: { participants: liste } }), 'Liste des participants enregistrée').then(() => setListe(null))}>Enregistrer la liste</Button>
            </div>
          </div>
        ) : !f.participants.length ? <Empty>Aucun participant convoqué.</Empty> : (
          <div className="max-h-[45vh] divide-y divide-white/5 overflow-y-auto rounded-xl border border-white/10">
            {f.participants.map((p: any) => (
              <div key={p.personne_id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
                <Avatar prenom={p.prenom} nom={p.nom} brancheKey={p.branche} size={28} />
                <Link to={`/personnel/${p.personne_id}`} className="min-w-0 flex-1 hover:underline">
                  <div className="text-sm leading-tight text-white">{p.prenom} {p.nom}</div>
                  <div className="text-[11px] text-slate-500">{p.statut === 'Stagiaire' ? 'Stagiaire' : branche(p.branche).short}</div>
                </Link>
                {emargement ? (
                  <div className="flex gap-1">
                    {([[true, 'Présent'], [false, 'Absent']] as const).map(([v, l]) => (
                      <button key={l} onClick={() => maj(p.personne_id, { present: p.present === v ? null : v })}
                        className={clsx('rounded-lg border px-2 py-1 text-xs', p.present === v ? (v ? 'border-transparent text-on-accent' : 'border-slate-400/50 bg-white/10 text-white') : 'border-white/10 text-slate-500 hover:text-white')}
                        style={p.present === v && v ? { background: C.green } : undefined}>{l}</button>
                    ))}
                  </div>
                ) : p.present != null && <span className="text-xs text-slate-400">{p.present ? 'Présent' : 'Absent'}</span>}
                {f.statut === 'REALISEE' && p.present && (
                  drh ? (
                    <div className="flex w-full gap-1 sm:w-auto">
                      {OBJECTIFS.map(([k, l]) => (
                        <button key={k} onClick={() => maj(p.personne_id, { objectifs: p.objectifs === k ? null : k })} title={`Objectifs ${l.toLowerCase()}`}
                          className={clsx('flex-1 rounded-lg border px-2 py-1 text-xs sm:flex-none', p.objectifs === k ? 'text-white' : 'border-white/10 text-slate-500 hover:text-white')}
                          style={p.objectifs === k ? { borderColor: objColor(k), background: `${objColor(k)}22` } : undefined}>{l}</button>
                      ))}
                    </div>
                  ) : p.objectifs && <span className="flex items-center gap-1.5 text-xs text-slate-400"><span className="h-2 w-2 rounded-full" style={{ background: objColor(p.objectifs) }} />{OBJECTIFS.find(([k]) => k === p.objectifs)![1]}</span>
                )}
              </div>
            ))}
          </div>
        )}
        {f.statut === 'PLANIFIEE' && !autorisee && <p className="mt-2 text-xs text-slate-500">L'émargement s'ouvrira après l'avis budgétaire favorable de la Direction Finances.</p>}
        {f.statut === 'PLANIFIEE' && autorisee && f.date_debut > today && <p className="mt-2 text-xs text-slate-500">L'émargement s'ouvrira le jour de la formation, le {fmtDate(f.date_debut)}.</p>}
        {f.statut === 'REALISEE' && drh && <p className="mt-2 text-xs text-slate-500">Évaluation à chaud : les objectifs annoncés ont-ils été atteints ? À compléter par un suivi au poste par le responsable.</p>}
      </div>

      {(f.statut === 'REALISEE' || (drh && emargement)) && (
        <div>
          <label className="label">Bilan de la formation</label>
          {drh ? <textarea className="input min-h-16" placeholder="Acquis constatés, besoins restant à traiter…" value={bilan} onChange={(e) => setBilan(e.target.value)} /> : <div className="text-sm text-slate-300">{f.bilan ?? '—'}</div>}
        </div>
      )}

      {drh && liste == null && (f.statut === 'PLANIFIEE' || bilan !== (f.bilan ?? '')) && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-white/5 pt-4">
          {f.statut === 'PLANIFIEE' && <Button variant="ghost" onClick={() => appel(() => api(`/formations/${f.id}/statut`, { method: 'POST', body: { statut: 'ANNULEE' } }), 'Formation annulée')}><X className="h-4 w-4" /> Annuler la formation</Button>}
          {f.statut === 'REALISEE' && bilan !== (f.bilan ?? '') && <Button variant="ghost" onClick={() => appel(() => api(`/formations/${f.id}/statut`, { method: 'POST', body: { statut: 'REALISEE', bilan } }), 'Bilan enregistré')}>Enregistrer le bilan</Button>}
          {f.statut === 'PLANIFIEE' && emargement && <Button onClick={() => appel(() => api(`/formations/${f.id}/statut`, { method: 'POST', body: { statut: 'REALISEE', bilan } }), 'Formation clôturée : réalisée')}><CheckCircle2 className="h-4 w-4" /> Clôturer : formation réalisée</Button>}
        </div>
      )}
    </div>
  );
}

function Nouvelle({ personnes, today, onDone }: { personnes: any[]; today: string; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ intitule: '', objectif: '', public_cible: '', branche: '', priorite: 'NORMALE', formateur: '', lieu: '', date_debut: today, duree: '', cout: '0' });
  const [participants, setParticipants] = useState<number[]>([]);
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    try {
      await api('/formations', { method: 'POST', body: { ...f, branche: f.branche || null, participants } });
      toast(Number(f.cout) > 0 ? 'Formation inscrite au plan · avis budgétaire demandé aux Finances' : 'Formation inscrite au plan');
      onDone();
    } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
      <div className="space-y-3">
        <div><label className="label">Intitulé</label><input className="input" value={f.intitule} onChange={set('intitule')} /></div>
        <div><label className="label">Objectif opérationnel</label><textarea className="input min-h-16" placeholder="Ce que les participants sauront faire au poste" value={f.objectif} onChange={set('objectif')} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Branche</label><select className="input" value={f.branche} onChange={set('branche')}><option value="">Toutes</option>{BRANCH_KEYS.map((b) => <option key={b} value={b}>{BRANCHES[b].short}</option>)}</select></div>
          <div><label className="label">Priorité</label><select className="input" value={f.priorite} onChange={set('priorite')}>{Object.entries(PRIORITE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        </div>
        <div><label className="label">Public cible</label><input className="input" placeholder="ex. Équipe STYFER Auto" value={f.public_cible} onChange={set('public_cible')} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Date</label><input type="date" className="input" value={f.date_debut} onChange={set('date_debut')} /></div>
          <div><label className="label">Durée</label><input className="input" placeholder="ex. 2 jours" value={f.duree} onChange={set('duree')} /></div>
          <div><label className="label">Formateur</label><input className="input" value={f.formateur} onChange={set('formateur')} /></div>
          <div><label className="label">Lieu</label><input className="input" value={f.lieu} onChange={set('lieu')} /></div>
        </div>
        <div><label className="label">Coût estimé (FCFA)</label><input type="number" min={0} step={5000} className="input" value={f.cout} onChange={set('cout')} /></div>
        <p className="text-xs text-slate-500">Une formation payante doit recevoir l'avis budgétaire favorable de la Direction Finances avant d'avoir lieu.</p>
      </div>
      <div className="flex flex-col">
        <div className="label">Participants convoqués</div>
        <ChoixParticipants personnes={personnes} value={participants} onChange={setParticipants} />
        <div className="mt-auto flex justify-end pt-4"><Button disabled={f.intitule.trim().length < 3 || !f.date_debut} onClick={save}>Inscrire au plan</Button></div>
      </div>
    </div>
  );
}
