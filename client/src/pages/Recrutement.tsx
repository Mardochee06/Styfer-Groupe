import clsx from 'clsx';
import { motion } from 'motion/react';
import { BriefcaseBusiness, CalendarRange, Check, CheckCircle2, FileCheck2, Plus, ThumbsDown, ThumbsUp, UserPlus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, BrancheBadge, Button, Card, CardTitle, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { IntegrationsListe } from '../components/Integration';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, fmtDate } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

const ETAPES = [
  { key: 'RECUE', label: 'Reçue', pluriel: 'Reçues' },
  { key: 'PRESELECTIONNEE', label: 'Présélectionnée', pluriel: 'Présélection' },
  { key: 'ENTRETIEN', label: 'Entretien réalisé', pluriel: 'Entretien' },
  { key: 'RETENUE', label: 'Retenue', pluriel: 'Retenues' },
  { key: 'NON_RETENUE', label: 'Non retenue', pluriel: 'Non retenues' },
] as const;
const etapeColor = (e: string) => (e === 'RETENUE' ? C.green : e === 'NON_RETENUE' ? C.slate : e === 'RECUE' ? C.slate : C.accent);
const virgule = (n: number) => String(n).replace('.', ',');

function Etape({ c }: { c: any }) {
  const e = ETAPES.find((x) => x.key === c.etape)!;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-300">
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: etapeColor(c.etape) }} />
      {e.label}{c.note != null && <span className="text-slate-500">· {virgule(c.note)}/20</span>}
    </span>
  );
}

export default function Recrutement() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, reload } = useApi<any>('/recrutement');
  const [etape, setEtape] = useState<string | null>(null);
  const [posteF, setPosteF] = useState<number | null>(null);
  const [ouverte, setOuverte] = useState<number | null>(null);
  const [nouveauPoste, setNouveauPoste] = useState(false);
  const [nouvelleCand, setNouvelleCand] = useState(false);
  const drh = user?.role === 'DRH';
  const saisie = drh || user?.role === 'SECRETARIAT';

  const liste = useMemo(() => (data?.candidatures ?? []).filter((c: any) => (!etape || c.etape === etape) && (!posteF || c.poste_id === posteF)), [data, etape, posteF]);
  if (!data) return <Loader />;
  const poste = (id: number) => data.postes.find((p: any) => p.id === id);
  const ouverts = data.postes.filter((p: any) => p.avis_budget === 'FAVORABLE' && !p.cloture);
  const cand = ouverte ? data.candidatures.find((c: any) => c.id === ouverte) : null;
  const dePoste = (id: number) => data.candidatures.filter((c: any) => c.poste_id === id);

  const avis = async (p: any, a: string) => {
    await api(`/recrutement/postes/${p.id}/avis`, { method: 'POST', body: { avis: a } });
    toast(a === 'FAVORABLE' ? 'Avis favorable : le poste est ouvert aux candidatures' : 'Avis défavorable enregistré');
    reload();
  };

  return (
    <>
      <PageHeader title="Recrutement" subtitle="Postes autorisés et registre des candidatures · présélection, grille d'entretien et résultat (guide 3.10)">
        <div className="flex flex-wrap gap-2">
          <Link to="/recrutement/plan"><Button variant="secondary"><CalendarRange className="h-4 w-4" /> Plan prévisionnel</Button></Link>
          {drh && <Button variant="ghost" onClick={() => setNouveauPoste(true)}><Plus className="h-4 w-4" /> Nouveau poste</Button>}
        </div>
        {saisie && <Button disabled={!ouverts.length} onClick={() => setNouvelleCand(true)}><UserPlus className="h-4 w-4" /> Enregistrer une candidature</Button>}
      </PageHeader>

      <div className="mb-3 font-display text-xs font-semibold uppercase tracking-wider text-slate-400">Postes à pourvoir</div>
      <div className="mb-8 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {data.postes.map((p: any, i: number) => {
          const cs = dePoste(p.id);
          const actif = posteF === p.id;
          return (
            <motion.div key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
              className={clsx('glass flex flex-col p-4', p.cloture && 'opacity-60', actif && '!border-accent-400/60 ring-1 ring-accent-400/40')}>
              <div className="flex items-start justify-between gap-2">
                <BrancheBadge value={p.branche} />
                <span className="whitespace-nowrap text-xs text-slate-500">{p.nombre} poste{p.nombre > 1 ? 's' : ''}</span>
              </div>
              <div className="mt-2 font-medium leading-snug text-white">{p.intitule}</div>
              {p.motif && <div className="mt-1 text-xs leading-relaxed text-slate-500">{p.motif}</div>}
              <div className="mt-auto pt-3">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  {p.cloture ? <span className="text-slate-500">Clôturé</span>
                    : p.avis_budget === 'FAVORABLE' ? <span className="flex items-center gap-1.5 text-slate-300"><span className="h-2 w-2 rounded-full" style={{ background: C.green }} />Ouvert · budget validé</span>
                      : p.avis_budget === 'EN_ATTENTE' ? <Badge color={C.amber}>Avis budgétaire attendu</Badge>
                        : <span className="flex items-center gap-1.5 text-slate-400"><span className="h-2 w-2 rounded-full" style={{ background: C.red }} />Budget refusé</span>}
                </div>
                {p.date_souhaitee && <div className="mb-2 text-xs text-slate-500">Prise de poste souhaitée : {fmtDate(p.date_souhaitee)}</div>}
                {user?.role === 'DAF' && p.avis_budget === 'EN_ATTENTE' && (
                  <div className="flex gap-1.5">
                    <Button variant="secondary" className="px-2.5 py-1 text-xs" onClick={() => avis(p, 'FAVORABLE')}><ThumbsUp className="h-3.5 w-3.5" /> Budget OK</Button>
                    <Button variant="danger" className="px-2.5 py-1 text-xs" onClick={() => avis(p, 'DEFAVORABLE')}><ThumbsDown className="h-3.5 w-3.5" /></Button>
                  </div>
                )}
                {cs.length > 0 && (
                  <button onClick={() => setPosteF(actif ? null : p.id)} className="flex w-full items-center justify-between gap-2 border-t border-white/5 pt-2 text-left text-xs text-slate-400 hover:text-white">
                    <span>{cs.length} candidature{cs.length > 1 ? 's' : ''}{cs.some((c: any) => c.etape === 'RETENUE') && ` · ${cs.filter((c: any) => c.etape === 'RETENUE').length} retenue`}</span>
                    <span className="shrink-0 text-accent-400">{actif ? 'Tout voir' : 'Voir au registre'}</span>
                  </button>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      <Card>
        <CardTitle icon={<BriefcaseBusiness className="h-4 w-4" />} action={<span className="text-xs text-slate-500">{liste.length} / {data.candidatures.length}</span>}>Registre des candidatures</CardTitle>
        <div className="-mx-5 mb-4 flex gap-1.5 overflow-x-auto px-5 pb-0.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:px-0">
          {[{ key: null, pluriel: 'Toutes' }, ...ETAPES].map((e) => {
            const n = e.key ? data.candidatures.filter((c: any) => c.etape === e.key && (!posteF || c.poste_id === posteF)).length : null;
            return (
              <button key={e.pluriel} onClick={() => setEtape(e.key)} className={clsx('shrink-0 rounded-full border px-3 py-1 text-xs', etape === e.key ? 'border-accent-400/50 bg-accent-400/15 text-accent-200' : 'border-white/10 text-slate-400')}>
                {e.pluriel}{n != null && <span className="ml-1 text-slate-500">{n}</span>}
              </button>
            );
          })}
          {posteF && (
            <button onClick={() => setPosteF(null)} className="flex shrink-0 items-center gap-1 rounded-full border border-accent-400/40 px-3 py-1 text-xs text-accent-300">
              {poste(posteF)?.intitule.split(' – ')[0]} <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {!liste.length ? <Empty>Aucune candidature.</Empty> : (
          <>
            {/* Téléphone : cartes */}
            <div className="space-y-2 lg:hidden">
              {liste.map((c: any) => (
                <button key={c.id} onClick={() => setOuverte(c.id)} className="w-full rounded-xl border border-white/5 bg-white/[0.02] p-3 text-left">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white">{c.prenom} {c.nom}</div>
                      <div className="mt-0.5 text-xs text-slate-500">{poste(c.poste_id)?.intitule}</div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">{c.ref.replace('STYFER-RH-', '')}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <Etape c={c} />
                    {!c.pieces_verifiees && c.etape === 'RECUE' && <Badge color={C.amber}>Pièces à vérifier</Badge>}
                    {c.personne_id && <span className="text-[11px] text-slate-500">Stagiaire 2027</span>}
                    <span className="text-[11px] text-slate-500">reçue le {fmtDate(c.date_reception)}</span>
                  </div>
                </button>
              ))}
            </div>
            {/* Grand écran : tableau du registre (guide 3.10 B) */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-white/10 text-left text-xs uppercase tracking-wider text-slate-500">
                  {['N°', 'Candidat', 'Poste demandé', 'Reçue le', 'Pièces', 'Étape · entretien'].map((h) => <th key={h} className="whitespace-nowrap px-3 py-3 font-medium">{h}</th>)}
                </tr></thead>
                <tbody>
                  {liste.map((c: any) => (
                    <tr key={c.id} onClick={() => setOuverte(c.id)} className="cursor-pointer border-b border-white/5 hover:bg-white/[0.03]">
                      <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-400">{c.ref.replace('STYFER-RH-', '')}</td>
                      <td className="px-3 py-3"><div className="whitespace-nowrap font-medium text-white">{c.prenom} {c.nom}</div>{c.personne_id && <div className="text-xs text-slate-500">Stagiaire 2027</div>}</td>
                      <td className="px-3 py-3"><div className="flex items-center gap-2"><BrancheBadge value={poste(c.poste_id)?.branche} /><span className="text-slate-300">{poste(c.poste_id)?.intitule}</span></div></td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-400">{fmtDate(c.date_reception)}</td>
                      <td className="px-3 py-3">{c.pieces_verifiees ? <span className="flex items-center gap-1 text-xs text-slate-400"><Check className="h-3.5 w-3.5" style={{ color: C.green }} />Vérifiées</span> : <Badge color={C.amber}>À vérifier</Badge>}</td>
                      <td className="px-3 py-3"><Etape c={c} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <IntegrationsListe />

      <Modal open={!!cand} onClose={() => setOuverte(null)} title={cand ? `${cand.prenom} ${cand.nom}` : ''} wide>
        {cand && <Dossier c={cand} poste={poste(cand.poste_id)} criteres={data.criteres} drh={drh} saisie={saisie} onChange={reload} />}
      </Modal>
      <Modal open={nouveauPoste} onClose={() => setNouveauPoste(false)} title="Nouveau poste à pourvoir">
        <NouveauPoste onDone={() => { setNouveauPoste(false); reload(); }} />
      </Modal>
      <Modal open={nouvelleCand} onClose={() => setNouvelleCand(false)} title="Enregistrer une candidature">
        <NouvelleCandidature postes={ouverts} today={data.today} onDone={() => { setNouvelleCand(false); reload(); }} />
      </Modal>
    </>
  );
}

/** Fiche d'une candidature : pièces, étapes, grille d'entretien, résultat. */
function Dossier({ c, poste, criteres, drh, saisie, onChange }: { c: any; poste: any; criteres: { key: string; label: string }[]; drh: boolean; saisie: boolean; onChange: () => void }) {
  const toast = useToast();
  const [notes, setNotes] = useState<Record<string, number>>(() => Object.fromEntries(criteres.map((k) => [k.key, c.entretien?.[k.key] ?? 3])));
  const [commentaire, setCommentaire] = useState(c.entretien?.commentaire ?? '');
  const [grille, setGrille] = useState(false);
  const note = Math.round((Object.values(notes).reduce((a, b) => a + b, 0) / 30) * 200) / 10;
  const idx = ETAPES.findIndex((e) => e.key === c.etape);

  const appel = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); toast(msg); onChange(); } catch (e) { toast((e as Error).message, false); }
  };
  const etape = (e: string, observation?: string) => appel(() => api(`/recrutement/candidatures/${c.id}/etape`, { method: 'POST', body: { etape: e, observation } }), `Candidature ${ETAPES.find((x) => x.key === e)!.label.toLowerCase()}`);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm sm:grid-cols-2">
        <div><div className="text-xs text-slate-500">Poste demandé</div><div className="text-white">{poste?.intitule}</div></div>
        <div><div className="text-xs text-slate-500">N° au registre</div><div className="font-mono text-slate-300">{c.ref}</div></div>
        <div><div className="text-xs text-slate-500">Contact</div><div className="text-slate-300">{c.telephone ?? '—'}<br />{c.email ?? ''}</div></div>
        <div><div className="text-xs text-slate-500">Reçue le</div><div className="text-slate-300">{fmtDate(c.date_reception)}{c.personne_id && <> · <Link to={`/personnel/${c.personne_id}`} className="text-accent-400 hover:underline">Stagiaire 2027, voir la fiche</Link></>}</div></div>
      </div>

      {/* Parcours de la candidature */}
      <ol className="grid grid-cols-4 gap-1.5 text-center text-[11px]">
        {['Reçue', 'Présélection', 'Entretien', 'Résultat'].map((l, i) => {
          const fait = c.etape === 'NON_RETENUE' ? false : i <= Math.min(idx, 3);
          return (
            <li key={l} className={clsx('rounded-lg border px-1 py-1.5', fait ? 'border-accent-400/40 bg-accent-400/10 text-white' : 'border-white/10 text-slate-500')}>
              {i === 3 && (c.etape === 'RETENUE' || c.etape === 'NON_RETENUE') ? ETAPES.find((e) => e.key === c.etape)!.label : l}
            </li>
          );
        })}
      </ol>

      <label className={clsx('flex items-center gap-3 rounded-xl border border-white/10 p-3 text-sm', saisie && c.etape === 'RECUE' ? 'cursor-pointer' : 'opacity-80')}>
        <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--accent-rgb))]" checked={c.pieces_verifiees} disabled={!saisie || c.etape !== 'RECUE'}
          onChange={(e) => appel(() => api(`/recrutement/candidatures/${c.id}/pieces`, { method: 'PATCH', body: { pieces_verifiees: e.target.checked } }), e.target.checked ? 'Pièces vérifiées' : 'Pièces à revoir')} />
        <FileCheck2 className="h-4 w-4 text-slate-400" />
        <span className="text-slate-300">Pièces du dossier vérifiées (CV, diplômes, pièce d'identité)</span>
      </label>

      {c.entretien && !grille && (
        <div className="rounded-xl border border-white/10 p-3 text-sm">
          <div className="mb-2 flex items-center justify-between"><span className="text-xs text-slate-500">Entretien du {fmtDate(c.date_entretien)}</span><span className="font-display text-lg font-bold text-white">{virgule(c.note)}<span className="text-xs text-slate-500">/20</span></span></div>
          <div className="grid grid-cols-1 gap-x-10 gap-y-1 text-xs sm:grid-cols-2">
            {criteres.map((k) => <div key={k.key} className="flex justify-between gap-3 border-b border-white/5 py-0.5 text-slate-400"><span>{k.label}</span><span className="text-white">{c.entretien[k.key]}/5</span></div>)}
          </div>
          {c.entretien.commentaire && <div className="mt-2 text-slate-300">« {c.entretien.commentaire} »</div>}
        </div>
      )}

      {grille && (
        <div className="space-y-3 rounded-xl border border-accent-400/30 p-3">
          <div className="flex items-center justify-between text-sm"><span className="text-slate-300">Grille d'entretien · notes de 0 à 5</span><span className="font-display text-xl font-bold text-white">{virgule(note)}<span className="text-xs text-slate-500">/20</span></span></div>
          {criteres.map((k) => (
            <div key={k.key} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm text-slate-300">{k.label}</span>
              <div className="flex gap-1">
                {[0, 1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => setNotes({ ...notes, [k.key]: n })} className={clsx('h-8 w-8 rounded-lg border text-sm', notes[k.key] === n ? 'border-accent-400 bg-accent-500 text-on-accent' : 'border-white/10 text-slate-400 hover:border-white/30')}>{n}</button>
                ))}
              </div>
            </div>
          ))}
          <div><label className="label">Commentaire factuel</label><textarea className="input min-h-16" value={commentaire} onChange={(e) => setCommentaire(e.target.value)} /></div>
          <p className="text-[11px] text-slate-500">Mêmes critères pour tous les candidats, liés au poste ; aucune question discriminatoire.</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setGrille(false)}>Annuler</Button>
            <Button onClick={() => appel(() => api(`/recrutement/candidatures/${c.id}/entretien`, { method: 'PUT', body: { ...notes, commentaire } }), `Entretien enregistré : ${virgule(note)}/20`).then(() => setGrille(false))}>Enregistrer l'entretien</Button>
          </div>
        </div>
      )}

      {c.observation && <div className="text-sm text-slate-400">Observation : <span className="text-slate-200">{c.observation}</span></div>}

      {drh && !grille && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-white/5 pt-4">
          {c.etape === 'RECUE' && <Button disabled={!c.pieces_verifiees} title={c.pieces_verifiees ? '' : "Vérifiez d'abord les pièces"} onClick={() => etape('PRESELECTIONNEE')}><CheckCircle2 className="h-4 w-4" /> Présélectionner</Button>}
          {(c.etape === 'PRESELECTIONNEE' || c.etape === 'ENTRETIEN') && <Button variant="ghost" onClick={() => setGrille(true)}>{c.entretien ? "Modifier l'entretien" : "Saisir l'entretien"}</Button>}
          {c.etape === 'ENTRETIEN' && <Button onClick={() => etape('RETENUE', "Proposé à l'autorité habilitée")}><CheckCircle2 className="h-4 w-4" /> Retenir</Button>}
          {c.etape !== 'NON_RETENUE' && c.etape !== 'RETENUE' && <Button variant="ghost" onClick={() => etape('NON_RETENUE')}>Non retenue</Button>}
          {(c.etape === 'NON_RETENUE' || c.etape === 'RETENUE') && <Button variant="ghost" onClick={() => etape(c.entretien ? 'PRESELECTIONNEE' : 'RECUE')}>Revenir à l'étape précédente</Button>}
        </div>
      )}
      {c.etape === 'RETENUE' && <p className="text-xs text-slate-500">Retenir une candidature ne vaut pas embauche : la décision revient à l'autorité habilitée, puis un contrat conforme est préparé (liste de contrôle avant intégration).</p>}
    </div>
  );
}

function NouveauPoste({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ branche: 'AUTO', intitule: '', nombre: '1', motif: '', date_souhaitee: '', budget_mensuel: '' });
  const save = async () => {
    try { await api('/recrutement/postes', { method: 'POST', body: f }); toast('Poste soumis à l’avis budgétaire de la Direction Finances'); onDone(); } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_100px]">
        <div><label className="label">Branche</label><select className="input" value={f.branche} onChange={(e) => setF({ ...f, branche: e.target.value })}>{BRANCH_KEYS.map((b) => <option key={b} value={b}>{BRANCHES[b].label}</option>)}</select></div>
        <div><label className="label">Nombre</label><input type="number" min={1} className="input" value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} /></div>
      </div>
      <div><label className="label">Intitulé du poste</label><input className="input" placeholder="ex. Assistant(e) commercial(e) – CDD 6 mois" value={f.intitule} onChange={(e) => setF({ ...f, intitule: e.target.value })} /></div>
      <div><label className="label">Motif du besoin</label><textarea className="input min-h-16" value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} /></div>
      <div><label className="label">Date de prise de poste souhaitée</label><input type="date" className="input" value={f.date_souhaitee} onChange={(e) => setF({ ...f, date_souhaitee: e.target.value })} /></div>
      <div><label className="label">Budget mensuel prévu par personne (FCFA)</label><input type="number" min={0} className="input" value={f.budget_mensuel} onChange={(e) => setF({ ...f, budget_mensuel: e.target.value })} /></div>
      <p className="text-xs text-slate-500">Le poste sera ouvert aux candidatures après l'avis budgétaire favorable de la Direction Finances & Logistique.</p>
      <div className="flex justify-end"><Button disabled={f.intitule.trim().length < 3} onClick={save}>Soumettre le poste</Button></div>
    </div>
  );
}

function NouvelleCandidature({ postes, today, onDone }: { postes: any[]; today: string; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ poste_id: String(postes[0]?.id ?? ''), prenom: '', nom: '', telephone: '+242 ', email: '', date_reception: today });
  const save = async () => {
    try {
      const r = await api('/recrutement/candidatures', { method: 'POST', body: { ...f, poste_id: Number(f.poste_id), telephone: f.telephone.trim() === '+242' ? '' : f.telephone } });
      toast(`Candidature ${r.ref} enregistrée`);
      onDone();
    } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <div className="space-y-3">
      <div><label className="label">Poste demandé</label><select className="input" value={f.poste_id} onChange={(e) => setF({ ...f, poste_id: e.target.value })}>{postes.map((p) => <option key={p.id} value={p.id}>{p.intitule}</option>)}</select></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><label className="label">Prénom</label><input className="input" value={f.prenom} onChange={(e) => setF({ ...f, prenom: e.target.value })} /></div>
        <div><label className="label">Nom</label><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} /></div>
        <div><label className="label">Téléphone</label><input className="input" value={f.telephone} onChange={(e) => setF({ ...f, telephone: e.target.value })} /></div>
        <div><label className="label">E-mail</label><input type="email" className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
      </div>
      <div><label className="label">Date de réception</label><input type="date" className="input" value={f.date_reception} onChange={(e) => setF({ ...f, date_reception: e.target.value })} /></div>
      <p className="text-xs text-slate-500">Ne collecter que les informations utiles au poste. Les pièces seront vérifiées depuis le registre.</p>
      <div className="flex justify-end"><Button disabled={!f.prenom.trim() || !f.nom.trim() || !f.poste_id} onClick={save}>Enregistrer au registre</Button></div>
    </div>
  );
}
