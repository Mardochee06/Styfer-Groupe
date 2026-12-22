import clsx from 'clsx';
import { motion } from 'motion/react';
import { useState } from 'react';
import { api } from '../lib/api';
import { photoDepuisFichier } from '../lib/photo';
import { useToast } from '../lib/toast';
import { ArrowLeft, Camera, BadgeCheck, BookOpenCheck, CalendarCheck, Briefcase, CalendarClock, CheckCircle2, FileText, GraduationCap, Mail, MapPin, Pencil, Phone, Trash2, UserRoundX } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import { MouvementsCard, SortieCard } from '../components/SortieDossier';
import { EntretiensCard } from './Entretiens';
import { DisciplineCard } from './Discipline';
import { ParcoursCard } from './Carrieres';
import { IntegrationCard } from '../components/Integration';
import { PiecesCard } from '../components/Pieces';
import { Historique } from '../components/SuiviHebdo';
import { Avatar, Badge, BrancheBadge, Button, Card, CardTitle, Empty, Loader, Modal, Ring, chartTooltip } from '../components/ui';
import { useAuth } from '../lib/auth';
import { BRANCHES, BRANCH_KEYS, PRESENCE, branche, fmtDate, fmtFCFA } from '../lib/constants';
import { useApi } from '../lib/useApi';
import { ABS_STATUT } from './Absences';
import { C, isLight } from '../lib/theme';

const CRIT = [['discipline', 'Discipline'], ['comportement', 'Comportement'], ['technique', 'Technique'], ['apprentissage', 'Apprentissage'], ['equipe', 'Équipe'], ['initiative', 'Initiative'], ['qualite', 'Qualité']];

export default function Dossier() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const { data: p, reload } = useApi<any>(`/personnes/${id}`);
  const [edit, setEdit] = useState(false);
  const [suppr, setSuppr] = useState(false);
  if (!p) return <Loader />;
  const ok = p.pieces.filter((x: any) => x.recu).length;
  const pct = ok / p.pieces.length;
  const color = branche(p.branche).color;
  const stagiaire = p.statut === 'Stagiaire';
  const totalPres = Object.values(p.presences as Record<string, number>).reduce((s, n) => s + n, 0);
  const canEdit = user?.role !== 'DAF';
  const isDRH = user?.role === 'DRH';

  const radar = CRIT.map(([k, l]) => ({ critere: l, inter: p.evaluations.find((e: any) => e.type === 'INTERMEDIAIRE')?.[k], finale: p.evaluations.find((e: any) => e.type === 'FINALE')?.[k] }));
  const modeles = stagiaire ? [['CS', 'Convention de stage'], ['AS', 'Attestation de stage'], ['DA', "Décision d'affectation"]] : [['CT', 'Contrat de travail'], ['AT', 'Attestation de travail'], ['DA', "Décision d'affectation"]];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/personnel" className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-accent-300"><ArrowLeft className="h-4 w-4" /> Registre du personnel</Link>
        {canEdit && (
          <div className="flex items-center gap-2">
            <Button variant="secondary" className="!px-3.5 !py-1.5 text-xs" onClick={() => setEdit(true)}><Pencil className="h-3.5 w-3.5" />Modifier la fiche</Button>
            {isDRH && <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => setSuppr(true)}><Trash2 className="h-3.5 w-3.5" style={{ color: C.red }} />Supprimer</Button>}
          </div>
        )}
      </div>
      {edit && <ModifierDossierModal p={p} isDRH={isDRH} onClose={() => setEdit(false)} onDone={() => { setEdit(false); reload(); }} />}
      {suppr && <SupprimerDossierModal p={p} onClose={() => setSuppr(false)} onDone={() => nav('/personnel', { replace: true })} />}

      {/* En-tête du dossier */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-ink-700/70 to-ink-900/50 p-5 md:p-6">
        {!isLight() && <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full blur-[90px]" style={{ background: `${color}40` }} />}
        <div className="relative flex flex-col gap-6 md:flex-row md:items-center">
          <PhotoPersonne p={p} canEdit={canEdit} onDone={reload} />
          <div className="flex-1">
            <div className="font-mono text-xs tracking-wider text-slate-400">{p.ref}</div>
            <h1 className="font-display text-2xl font-bold text-white md:text-3xl">{p.prenom} {p.nom}</h1>
            <div className="mt-1 text-slate-300">{p.fonction}</div>
            <div className="mt-3 flex flex-wrap gap-2">
              <BrancheBadge value={p.branche} />
              <Badge color={stagiaire ? C.accent : C.soft}>{p.statut} · {p.type_contrat}</Badge>
              <Badge color={p.situation === 'En activité' ? C.green : p.situation === 'Sorti' ? C.slate : C.amber}>{p.situation}{p.situation === 'Sorti' && p.sortie ? ` le ${fmtDate(p.sortie.date_sortie)}` : ''}</Badge>
              {p.sortie?.statut === 'CLOTURE' && <Badge color={C.slate}>Dossier clôturé et archivé</Badge>}
            </div>
          </div>
          <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
            <Ring value={pct} size={72} stroke={6} color={pct === 1 ? C.green : C.amber}><span className="text-sm font-bold text-white">{Math.round(pct * 100)}%</span></Ring>
            <div><div className="text-sm font-semibold text-white">Dossier {pct === 1 ? 'complet' : 'incomplet'}</div><div className="text-xs text-slate-400">{ok}/{p.pieces.length} pièces reçues</div></div>
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Fiche 1 & 2 */}
        <Card delay={0.05}>
          <CardTitle icon={<Briefcase className="h-4 w-4" />}>Identification & affectation</CardTitle>
          <dl className="space-y-3 text-sm">
            <Row icon={<Phone className="h-4 w-4" />} k="Téléphone" v={p.telephone} />
            <Row icon={<Mail className="h-4 w-4" />} k="E-mail" v={p.email} />
            <Row icon={<MapPin className="h-4 w-4" />} k="Adresse" v={p.adresse} />
            <div className="my-2 border-t border-white/5" />
            <Row k={stagiaire ? 'Tuteur' : 'Responsable'} v={p.encadreur_nom ? `${p.encadreur_prenom} ${p.encadreur_nom}` : '—'} />
            <Row k="Date d'entrée" v={fmtDate(p.date_entree)} />
            <Row k="Fin prévue" v={fmtDate(p.date_fin)} />
            {'salaire' in p && <Row k={stagiaire ? 'Gratification' : 'Salaire brut'} v={fmtFCFA(p.salaire)} />}
            {stagiaire && <Row k="Établissement" v={p.etablissement} />}
            {stagiaire && <Row k="Formation" v={p.formation} />}
          </dl>
        </Card>

        {/* Fiche 3 : check-list et pièces numérisées */}
        <PiecesCard pieces={p.pieces} canEdit={canEdit} closed={p.situation === 'Sorti'} reload={reload} delay={0.1} />

        {/* Présences */}
        <Card delay={0.15}>
          <CardTitle icon={<BadgeCheck className="h-4 w-4" />}>Assiduité · 30 derniers jours</CardTitle>
          <div className="mb-4 flex h-3 overflow-hidden rounded-full bg-white/5">
            {(Object.keys(PRESENCE) as (keyof typeof PRESENCE)[]).map((s) => (
              <motion.div key={s} initial={{ width: 0 }} animate={{ width: `${((p.presences[s] ?? 0) / (totalPres || 1)) * 100}%` }} transition={{ duration: 1 }} style={{ background: PRESENCE[s].color }} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(Object.keys(PRESENCE) as (keyof typeof PRESENCE)[]).map((s) => (
              <div key={s} className="rounded-xl border border-white/5 bg-white/[0.03] p-3">
                <div className="flex items-center gap-2 text-xs text-slate-400"><span className="h-2 w-2 rounded-full" style={{ background: PRESENCE[s].color }} />{PRESENCE[s].label}</div>
                <div className="mt-1 font-display text-2xl font-bold text-white">{p.presences[s] ?? 0}<span className="text-sm text-slate-500"> j</span></div>
              </div>
            ))}
          </div>
        </Card>

        {/* Évaluations */}
        {stagiaire && (
          <Card delay={0.2} className="xl:col-span-2">
            <CardTitle icon={<GraduationCap className="h-4 w-4" />} action={<div className="flex flex-wrap justify-end gap-1.5">{p.evaluations.map((e: any) => <Badge key={e.id} color={e.type === 'FINALE' ? C.accent : C.cyan}>{e.type === 'FINALE' ? 'Finale' : 'Interm.'} {String(e.score).replace('.', ',')}/20</Badge>)}</div>}>
              Évaluations de stage
            </CardTitle>
            {p.evaluations.length ? (
              <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={radar} outerRadius="75%">
                      <PolarGrid stroke={C.grid} />
                      <PolarAngleAxis dataKey="critere" tick={{ get fill() { return C.slate; }, fontSize: 11 }} />
                      <Radar name="Intermédiaire (août)" dataKey="inter" stroke={C.cyan} fill={C.cyan} fillOpacity={0.15} strokeWidth={2} />
                      <Radar name="Finale (sept.)" dataKey="finale" stroke={C.accent} fill={C.accent} fillOpacity={0.25} strokeWidth={2} />
                      <Tooltip {...chartTooltip} />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-3">
                  <div className="flex gap-4 text-xs"><span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded bg-neon-cyan" /> Intermédiaire</span><span className="flex items-center gap-1.5"><span className="h-2 w-4 rounded bg-accent-400" /> Finale</span></div>
                  {p.evaluations.map((e: any) => (
                    <div key={e.id} className="rounded-xl border border-white/5 bg-white/[0.03] p-3 text-sm">
                      <div className="text-xs text-slate-500">{e.type === 'FINALE' ? 'Évaluation finale' : 'Évaluation intermédiaire'} · {fmtDate(e.date_eval)}</div>
                      <div className="mt-1 text-slate-200">« {e.commentaire} »</div>
                    </div>
                  ))}
                  {p.decision && <div className="rounded-xl border border-accent-400/30 bg-white/[0.03] p-3 text-sm text-slate-200">Proposition : <b className="text-white">{p.decision.proposition}</b>{p.decision.poste_propose && ` · ${p.decision.poste_propose}`}</div>}
                </div>
              </div>
            ) : <Empty>Aucune évaluation enregistrée.</Empty>}
          </Card>
        )}

        {stagiaire && <SuiviCard id={p.id} />}

        <FormationsCard id={p.id} />
        {p.statut === 'Salarié' && <IntegrationCard personneId={p.id} role={user?.role ?? ''} encadreur={p.encadreur_nom ? `${p.encadreur_prenom} ${p.encadreur_nom}` : null} />}
        {p.statut === 'Salarié' && <ParcoursCard personneId={p.id} />}
        {p.statut === 'Salarié' && <EntretiensCard personneId={p.id} today={p.today} />}
        <DisciplineCard personne={p} today={p.today} />

        <MouvementsCard p={p} canEdit={user?.role === 'DRH'} onChange={reload} />
        <SortieCard p={p} role={user?.role ?? ''} today={p.today} onChange={reload} />

        {/* Échéances */}
        <Card delay={0.25}>
          <CardTitle icon={<CalendarClock className="h-4 w-4" />}>Échéances</CardTitle>
          {p.echeances.length ? (
            <div className="space-y-2">
              {p.echeances.map((e: any) => (
                <div key={e.id} className="flex items-center gap-3 rounded-xl border border-white/5 p-2.5 text-sm">
                  {e.fait ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <CalendarClock className="h-4 w-4 text-neon-cyan" />}
                  <div className="flex-1"><div className={e.fait ? 'text-slate-500 line-through' : 'text-slate-200'}>{e.nature}</div><div className="text-xs text-slate-500">{e.action}</div></div>
                  <span className="text-xs text-slate-400">{fmtDate(e.date_prevue)}</span>
                </div>
              ))}
            </div>
          ) : <Empty>Aucune échéance.</Empty>}
        </Card>

        {/* Absences */}
        <Card delay={0.3}>
          <CardTitle icon={<UserRoundX className="h-4 w-4" />}>Absences & congés</CardTitle>
          {p.absences.length ? (
            <div className="space-y-2">
              {p.absences.map((a: any) => (
                <div key={a.id} className="flex items-center gap-3 rounded-xl border border-white/5 p-2.5 text-sm">
                  <div className="flex-1"><div className="text-slate-200">{a.type}</div><div className="text-xs text-slate-500">{fmtDate(a.date_debut)} → {fmtDate(a.date_fin)}</div></div>
                  <Badge color={ABS_STATUT[a.statut]?.color}>{ABS_STATUT[a.statut]?.label}</Badge>
                </div>
              ))}
            </div>
          ) : <Empty>Aucune absence déclarée.</Empty>}
        </Card>

        {/* Fiche 6 : documents */}
        <Card delay={0.35}>
          <CardTitle icon={<FileText className="h-4 w-4" />}>Documents</CardTitle>
          <div className="mb-4 grid gap-2">
            {modeles.map(([code, label]) => (
              <Link key={code} to={`/documents?modele=${code}&personne=${p.id}`} className="flex items-center justify-between rounded-xl border border-accent-400/20 bg-accent-400/5 px-3 py-2 text-sm text-accent-200 transition hover:bg-accent-400/15">
                <span className="flex items-center gap-2"><FileText className="h-4 w-4" /> Générer : {label}</span><span>→</span>
              </Link>
            ))}
          </div>
          {p.documents.map((d: any) => (
            <div key={d.id} className="flex items-center justify-between border-t border-white/5 py-2 text-xs"><span className="text-slate-300">{d.modele}</span><span className="font-mono text-slate-500">{d.ref}</span></div>
          ))}
        </Card>
      </div>
    </div>
  );
}

function Row({ icon, k, v }: { icon?: React.ReactNode; k: string; v?: string | null }) {
  return (
    <div className="flex items-start gap-3">
      {icon && <span className="mt-0.5 text-slate-500">{icon}</span>}
      <dt className="w-28 shrink-0 text-slate-500">{k}</dt>
      <dd className="flex-1 text-slate-200">{v || '—'}</dd>
    </div>
  );
}

/** Fiches de suivi hebdomadaire du stagiaire ; la saisie se fait depuis la page Stage. */
function SuiviCard({ id }: { id: number }) {
  const { data } = useApi<any[]>(`/stage/suivis/${id}`);
  return (
    <Card delay={0.22} className="xl:col-span-2">
      <CardTitle icon={<CalendarCheck className="h-4 w-4" />} action={<Link to="/stage" className="whitespace-nowrap text-xs text-slate-400 hover:text-white">Saisir sur la page Stage</Link>}>
        Suivi hebdomadaire
      </CardTitle>
      {data ? <Historique fiches={data} limite={3} /> : null}
    </Card>
  );
}

/** Fiche 8 du dossier individuel : formations suivies. */
function FormationsCard({ id }: { id: number }) {
  const { data } = useApi<any[]>(`/formations/personne/${id}`);
  const OBJ: Record<string, string> = { OUI: 'objectifs atteints', PARTIEL: 'objectifs partiellement atteints', NON: 'objectifs non atteints' };
  return (
    <Card delay={0.24}>
      <CardTitle icon={<BookOpenCheck className="h-4 w-4" />} action={<Link to="/formations" className="whitespace-nowrap text-xs text-slate-400 hover:text-white">Plan de formation</Link>}>Formations</CardTitle>
      {!data ? null : !data.length ? <Empty>Aucune formation suivie ou prévue.</Empty> : (
        <div className="space-y-2">
          {data.map((f) => (
            <div key={f.id} className="rounded-xl border border-white/5 bg-white/[0.03] p-3 text-sm">
              <div className="text-white">{f.intitule}</div>
              <div className="mt-0.5 text-xs text-slate-500">
                {fmtDate(f.date_debut)}{f.duree ? ` · ${f.duree}` : ''} · {f.statut === 'PLANIFIEE' ? 'convoqué(e)' : f.present === false ? 'absent(e)' : f.objectifs ? OBJ[f.objectifs] : 'présent(e)'}
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/** Photo du collaborateur : touchez-la pour en choisir une (téléphone : appareil photo ou galerie). */
function PhotoPersonne({ p, canEdit, onDone }: { p: any; canEdit: boolean; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const envoyer = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { await api(`/personnes/${p.id}/photo`, { method: 'PUT', body: await photoDepuisFichier(f) }); toast('Photo enregistrée'); onDone(); }
    catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  const retirer = async () => {
    try { await api(`/personnes/${p.id}/photo`, { method: 'PUT', body: { photo: null } }); toast('Photo retirée'); onDone(); } catch (e) { toast((e as Error).message, false); }
  };
  const avatar = <Avatar prenom={p.prenom} nom={p.nom} brancheKey={p.branche} size={88} photo={p.photo ?? p.photo_mini} />;
  if (!canEdit) return avatar;
  return (
    <div className="flex shrink-0 flex-col items-start gap-1.5">
      <label className={clsx('relative cursor-pointer rounded-full', busy && 'animate-pulse')} title="Changer la photo">
        {avatar}
        <span className="absolute bottom-0 right-0 grid h-7 w-7 place-items-center rounded-full bg-accent-500 text-on-accent shadow"><Camera className="h-3.5 w-3.5" /></span>
        <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => envoyer(e.target.files?.[0])} />
      </label>
      {p.photo && <button onClick={retirer} className="text-xs text-slate-400 hover:text-white">Retirer la photo</button>}
    </div>
  );
}

/** Modification des informations d'un dossier (DRH et Secrétariat ; le salaire reste réservé à la DRH). */
function ModifierDossierModal({ p, isDRH, onClose, onDone }: { p: any; isDRH: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { data: liste } = useApi<any[]>('/personnes');
  const [f, setF] = useState<Record<string, string>>({
    nom: p.nom ?? '', prenom: p.prenom ?? '', sexe: p.sexe ?? 'F', date_naissance: p.date_naissance?.slice(0, 10) ?? '',
    telephone: p.telephone ?? '', email: p.email ?? '', adresse: p.adresse ?? '',
    branche: p.branche ?? 'IMMOBILIER', fonction: p.fonction ?? '', statut: p.statut ?? 'Salarié',
    type_contrat: p.type_contrat ?? 'CDD', date_entree: p.date_entree?.slice(0, 10) ?? '',
    date_fin: p.date_fin?.slice(0, 10) ?? '', encadreur_id: p.encadreur_id ? String(p.encadreur_id) : '',
    salaire: p.salaire != null ? String(p.salaire) : '', etablissement: p.etablissement ?? '',
    formation: p.formation ?? '', situation: p.situation ?? 'En activité',
  });
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const stagiaire = f.statut === 'Stagiaire';

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        nom: f.nom, prenom: f.prenom, sexe: f.sexe, date_naissance: f.date_naissance || null,
        telephone: f.telephone || null, email: f.email || null, adresse: f.adresse || null,
        branche: f.branche, fonction: f.fonction, statut: f.statut,
        type_contrat: stagiaire ? 'Convention de stage' : f.type_contrat,
        date_entree: f.date_entree, date_fin: f.date_fin || null,
        encadreur_id: f.encadreur_id ? Number(f.encadreur_id) : null,
        etablissement: stagiaire ? (f.etablissement || null) : null,
        formation: stagiaire ? (f.formation || null) : null,
        situation: f.situation,
      };
      if (isDRH) body.salaire = f.salaire ? Number(f.salaire) : null;
      await api(`/personnes/${p.id}`, { method: 'PATCH', body });
      toast('Fiche mise à jour');
      onDone();
    } catch (err) {
      toast((err as Error).message, false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={`Modifier · ${p.prenom} ${p.nom}`} wide>
      <form onSubmit={enregistrer} className="grid gap-3.5 sm:grid-cols-2">
        <div><label className="label">Nom</label><input required className="input" value={f.nom} onChange={set('nom')} /></div>
        <div><label className="label">Prénom(s)</label><input required className="input" value={f.prenom} onChange={set('prenom')} /></div>
        <div><label className="label">Sexe</label><select className="input" value={f.sexe} onChange={set('sexe')}><option value="F">Femme</option><option value="M">Homme</option></select></div>
        <div><label className="label">Date de naissance</label><input type="date" className="input" value={f.date_naissance} onChange={set('date_naissance')} /></div>
        <div><label className="label">Téléphone</label><input className="input" value={f.telephone} onChange={set('telephone')} placeholder="+242 06 …" /></div>
        <div><label className="label">E-mail</label><input type="email" className="input" value={f.email} onChange={set('email')} /></div>
        <div className="sm:col-span-2"><label className="label">Adresse</label><input className="input" value={f.adresse} onChange={set('adresse')} /></div>
        <div><label className="label">Statut</label><select className="input" value={f.statut} onChange={set('statut')}><option>Salarié</option><option>Stagiaire</option><option>Prestataire</option></select></div>
        {!stagiaire && <div><label className="label">Contrat</label><select className="input" value={f.type_contrat} onChange={set('type_contrat')}><option>CDI</option><option>CDD</option><option>Prestation</option></select></div>}
        <div><label className="label">Branche</label><select className="input" value={f.branche} onChange={set('branche')}>{BRANCH_KEYS.map((b) => <option key={b} value={b}>{BRANCHES[b].label}</option>)}</select></div>
        <div><label className="label">Fonction / poste</label><input required className="input" value={f.fonction} onChange={set('fonction')} /></div>
        <div><label className="label">Date d'entrée</label><input required type="date" className="input" value={f.date_entree} onChange={set('date_entree')} /></div>
        <div><label className="label">Date de fin prévue</label><input type="date" className="input" value={f.date_fin} onChange={set('date_fin')} /></div>
        <div><label className="label">{stagiaire ? 'Tuteur' : 'Responsable direct'}</label>
          <select className="input" value={f.encadreur_id} onChange={set('encadreur_id')}>
            <option value="">—</option>
            {(liste ?? []).filter((x) => x.statut === 'Salarié' && x.id !== p.id).map((x) => <option key={x.id} value={x.id}>{x.prenom} {x.nom}</option>)}
          </select>
        </div>
        <div><label className="label">Situation</label><select className="input" value={f.situation} onChange={set('situation')}><option>En activité</option><option>Suspendu / absent</option><option>Sorti</option></select></div>
        {isDRH && <div><label className="label">{stagiaire ? 'Gratification (FCFA)' : 'Salaire brut (FCFA)'}</label><input type="number" className="input" value={f.salaire} onChange={set('salaire')} /></div>}
        {stagiaire && <>
          <div><label className="label">Établissement</label><input className="input" value={f.etablissement} onChange={set('etablissement')} /></div>
          <div><label className="label">Formation</label><input className="input" value={f.formation} onChange={set('formation')} /></div>
        </>}
        <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
          <Button type="button" variant="ghost" onClick={onClose}>Annuler</Button>
          <Button disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
        </div>
      </form>
    </Modal>
  );
}

/** Suppression définitive d'une fiche créée par erreur (Direction RH uniquement). */
function SupprimerDossierModal({ p, onClose, onDone }: { p: any; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const supprimer = async () => {
    setBusy(true);
    try {
      await api(`/personnes/${p.id}`, { method: 'DELETE' });
      toast(`Dossier ${p.ref} supprimé`);
      onDone();
    } catch (e) {
      toast((e as Error).message, false);
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Supprimer ce dossier ?">
      <div className="space-y-4 text-sm text-slate-300">
        <p>Vous allez supprimer définitivement la fiche de <strong className="text-white">{p.prenom} {p.nom}</strong> (<span className="font-mono">{p.ref}</span>) ainsi que ses pièces, pointages et échéances liés.</p>
        <p className="rounded-xl border border-white/10 bg-white/[.03] p-3 text-xs text-slate-400">
          Cette action est réservée aux <strong className="text-white">erreurs de saisie ou doublons</strong>. Pour un collaborateur qui quitte réellement l’entreprise, utilisez plutôt la procédure <strong className="text-white">Sortie du personnel</strong> afin de conserver l’historique.
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>Annuler</Button>
          <Button variant="danger" disabled={busy} onClick={supprimer}><Trash2 className="h-4 w-4" />{busy ? 'Suppression…' : 'Supprimer définitivement'}</Button>
        </div>
      </div>
    </Modal>
  );
}
