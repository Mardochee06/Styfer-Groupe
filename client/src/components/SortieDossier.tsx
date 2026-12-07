/**
 * Dossier individuel, fiche 9 (mouvements, changements et fin de dossier)
 * et fiche 10 (contrôle final et validation du dossier).
 */
import clsx from 'clsx';
import { ArrowRight, Check, DoorOpen, History, Lock, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { BRANCHES, BRANCH_KEYS, fmtDate } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { Badge, Button, Card, CardTitle, Empty, Modal } from './ui';

const TYPE: Record<string, string> = { CHANGEMENT_POSTE: 'Changement de poste', AFFECTATION: 'Affectation', SORTIE: 'Sortie', AUTRE: 'Autre changement' };
const MOTIFS = ['Fin de stage', 'Fin de contrat (CDD arrivé à terme)', 'Démission', "Rupture d'un commun accord", 'Départ à la retraite', 'Autre motif administratif'];
const CONTROLE = [
  ['rubriques', 'Les rubriques utiles sont complétées'],
  ['pieces', 'Les pièces nécessaires sont présentes'],
  ['concordance', 'Les dates et documents concordent'],
  ['echeances', 'Les échéances sont inscrites au suivi RH'],
  ['registre', 'Le registre des effectifs est mis à jour'],
  ['classe', 'Le dossier est classé et sécurisé'],
] as const;

function Case({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick?: () => void; children: React.ReactNode }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={clsx('flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm', !disabled && 'hover:bg-white/5', on ? 'text-slate-200' : 'text-slate-400')}>
      <span className={clsx('grid h-4 w-4 shrink-0 place-items-center rounded border', on ? 'border-transparent text-on-accent' : 'border-slate-500/60')} style={on ? { background: C.green } : undefined}>{on && <Check className="h-3 w-3" />}</span>
      {children}
    </button>
  );
}

export function MouvementsCard({ p, canEdit, onChange }: { p: any; canEdit: boolean; onChange: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ type: 'CHANGEMENT_POSTE', date: p.today ?? '', fonction: '', branche: p.branche, nouvelle: '', justificatif: '' });
  const clos = p.sortie?.statut === 'CLOTURE';
  const save = async () => {
    try {
      await api(`/personnes/${p.id}/mouvements`, { method: 'POST', body: f });
      toast('Mouvement inscrit au dossier');
      setOpen(false);
      onChange();
    } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <Card delay={0.26}>
      <CardTitle icon={<History className="h-4 w-4" />} action={canEdit && !clos && <button onClick={() => setOpen(true)} className="flex items-center gap-1 whitespace-nowrap text-xs text-accent-400 hover:underline"><Plus className="h-3.5 w-3.5" /> Ajouter</button>}>
        Mouvements et changements
      </CardTitle>
      {!p.mouvements.length ? <Empty>Aucun changement depuis l'entrée le {fmtDate(p.date_entree)}.</Empty> : (
        <ol className="space-y-3">
          {p.mouvements.map((m: any) => (
            <li key={m.id} className="relative border-l border-white/10 pl-4">
              <span className="absolute -left-[4.5px] top-1.5 h-2 w-2 rounded-full" style={{ background: m.type === 'SORTIE' ? C.slate : C.accent }} />
              <div className="text-xs text-slate-500">{fmtDate(m.date)} · {TYPE[m.type]}</div>
              <div className="mt-0.5 text-sm text-slate-200">
                {m.ancienne && <><span className="text-slate-400">{m.ancienne}</span><ArrowRight className="mx-1 inline h-3 w-3 text-slate-500" /></>}{m.nouvelle}
              </div>
              {m.justificatif && <div className="text-[11px] text-slate-500">Justificatif : {m.justificatif}</div>}
            </li>
          ))}
        </ol>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Nouveau mouvement">
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-1.5">
            {(['CHANGEMENT_POSTE', 'AFFECTATION', 'AUTRE'] as const).map((t) => (
              <button key={t} onClick={() => setF({ ...f, type: t })} className={clsx('rounded-xl border px-2 py-2 text-xs', f.type === t ? 'border-accent-400/60 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>{TYPE[t]}</button>
            ))}
          </div>
          <div><label className="label">Date d'effet</label><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></div>
          {f.type === 'CHANGEMENT_POSTE' && <div><label className="label">Nouveau poste (actuel : {p.fonction})</label><input className="input" value={f.fonction} onChange={(e) => setF({ ...f, fonction: e.target.value })} /></div>}
          {f.type === 'AFFECTATION' && <div><label className="label">Nouvelle branche</label><select className="input" value={f.branche} onChange={(e) => setF({ ...f, branche: e.target.value })}>{BRANCH_KEYS.map((b) => <option key={b} value={b}>{BRANCHES[b].label}</option>)}</select></div>}
          {f.type === 'AUTRE' && <div><label className="label">Nouvelle situation / décision</label><input className="input" placeholder="ex. CDD renouvelé jusqu'au 31/03/2028" value={f.nouvelle} onChange={(e) => setF({ ...f, nouvelle: e.target.value })} /></div>}
          <div><label className="label">Document justificatif</label><input className="input" list="docs-personne" placeholder="ex. Décision d'affectation STYFER-RH-DA-0004" value={f.justificatif} onChange={(e) => setF({ ...f, justificatif: e.target.value })} />
            <datalist id="docs-personne">{p.documents.map((d: any) => <option key={d.id} value={`${d.modele} ${d.ref}`} />)}</datalist>
          </div>
          <p className="text-xs text-slate-500">Un changement de poste ou d'affectation met aussi à jour la fiche ; l'ancienne situation reste tracée ici.</p>
          <div className="flex justify-end"><Button disabled={!f.date} onClick={save}>Inscrire au dossier</Button></div>
        </div>
      </Modal>
    </Card>
  );
}

export function SortieCard({ p, role, today, onChange }: { p: any; role: string; today: string; onChange: () => void }) {
  const toast = useToast();
  const s = p.sortie;
  const drh = role === 'DRH';
  const saisie = drh || role === 'SECRETARIAT';
  const clos = s?.statut === 'CLOTURE';
  const init = () => ({
    date_sortie: s?.date_sortie ?? p.date_fin ?? today,
    motif: s?.motif ?? (p.statut === 'Stagiaire' ? 'Fin de stage' : p.type_contrat === 'CDD' ? 'Fin de contrat (CDD arrivé à terme)' : ''),
    entretien_fin: s?.entretien_fin ?? false, documents_remis: s?.documents_remis ?? '', materiel_restitue: s?.materiel_restitue ?? false,
    archive: s?.archive ?? '', controle: (s?.controle ?? {}) as Record<string, boolean>, observations: s?.observations ?? '',
  });
  const [f, setF] = useState(init);
  const [prep, setPrep] = useState(false);
  const [modifie, setModifie] = useState(false);
  const maj = (x: Partial<ReturnType<typeof init>>) => { setF({ ...f, ...x }); setModifie(true); };
  const editable = saisie && !!s && !clos;
  const attestation = p.documents.filter((d: any) => /Attestation|Certificat/.test(d.modele));

  const enregistrer = async (msg = 'Sortie enregistrée') => {
    try {
      await api(`/personnes/${p.id}/sortie`, { method: 'PUT', body: f });
      toast(msg); setModifie(false); setPrep(false); onChange();
      return true;
    } catch (e) { toast((e as Error).message, false); return false; }
  };
  const cloturer = async () => {
    if (modifie && !(await enregistrer('Modifications enregistrées'))) return;
    try {
      await api(`/personnes/${p.id}/sortie/cloturer`, { method: 'POST' });
      toast('Dossier clôturé et archivé'); onChange();
    } catch (e) { toast((e as Error).message, false); }
  };

  if (!s && !drh) return null;
  return (
    <Card delay={0.28} className="xl:col-span-2">
      <CardTitle icon={clos ? <Lock className="h-4 w-4" /> : <DoorOpen className="h-4 w-4" />} action={clos ? <span className="text-xs text-slate-400">Clôturé le {fmtDate(s.cloture_le)} par {s.cloture_par}</span> : s && <Badge color={s.date_sortie <= today ? C.amber : C.accent}>{s.date_sortie <= today ? 'À clôturer' : `Sortie le ${fmtDate(s.date_sortie)}`}</Badge>}>
        Sortie et clôture du dossier
      </CardTitle>

      {!s ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-400">{p.date_fin ? `Fin prévue le ${fmtDate(p.date_fin)}. ` : ''}Préparer la sortie ouvre la liste des restitutions et le contrôle final du dossier.</p>
          <Button variant="ghost" onClick={() => setPrep(true)}><DoorOpen className="h-4 w-4" /> Préparer la sortie</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div><label className="label">Date effective de sortie</label>{editable ? <input type="date" className="input" value={f.date_sortie} onChange={(e) => maj({ date_sortie: e.target.value })} /> : <div className="text-sm text-white">{fmtDate(s.date_sortie)}</div>}</div>
              <div><label className="label">Motif administratif</label>{editable ? <select className="input" value={f.motif} onChange={(e) => maj({ motif: e.target.value })}>{[...new Set([f.motif, ...MOTIFS])].filter(Boolean).map((m) => <option key={m}>{m}</option>)}</select> : <div className="text-sm text-white">{s.motif}</div>}</div>
            </div>
            <div className="label !mb-0 pt-1">Restitutions et remises</div>
            <div className="-mx-2">
              <Case on={f.entretien_fin} disabled={!editable} onClick={() => maj({ entretien_fin: !f.entretien_fin })}>Entretien de fin {p.statut === 'Stagiaire' ? 'de stage' : 'de contrat'} réalisé</Case>
              <Case on={f.materiel_restitue} disabled={!editable} onClick={() => maj({ materiel_restitue: !f.materiel_restitue })}>Matériel et accès restitués (badge, clés, outils)</Case>
            </div>
            <div>
              <label className="label">Documents de fin remis</label>
              {editable ? <>
                <input className="input" placeholder="ex. Attestation de stage STYFER-RH-AS-0007" value={f.documents_remis} onChange={(e) => maj({ documents_remis: e.target.value })} />
                <div className="mt-1.5 flex flex-wrap gap-1.5 text-xs">
                  {attestation.map((d: any) => (
                    <button key={d.id} onClick={() => maj({ documents_remis: [f.documents_remis, `${d.modele} ${d.ref}`].filter(Boolean).join(' ; ') })} className="rounded-full border border-white/10 px-2 py-0.5 text-slate-400 hover:text-white">+ {d.modele} {d.ref.replace('STYFER-RH-', '')}</button>
                  ))}
                  {!attestation.length && <Link to={`/documents?modele=${p.statut === 'Stagiaire' ? 'AS' : 'AT'}&personne=${p.id}`} className="text-accent-400 hover:underline">Générer l'attestation de {p.statut === 'Stagiaire' ? 'stage' : 'travail'}</Link>}
                </div>
              </> : <div className="text-sm text-slate-200">{s.documents_remis || '—'}</div>}
            </div>
            <div><label className="label">Dossier archivé à l'emplacement</label>{editable ? <input className="input" placeholder="ex. Armoire RH n°2, classeur « Sorties 2027 »" value={f.archive} onChange={(e) => maj({ archive: e.target.value })} /> : <div className="text-sm text-slate-200">{s.archive || '—'}</div>}</div>
          </div>

          <div className="space-y-3">
            <div className="label !mb-0">Contrôle final du dossier</div>
            <div className="-mx-2">
              {CONTROLE.map(([k, l]) => <Case key={k} on={!!f.controle[k]} disabled={!editable} onClick={() => maj({ controle: { ...f.controle, [k]: !f.controle[k] } })}>{l}</Case>)}
            </div>
            <div><label className="label">Observations</label>{editable ? <textarea className="input min-h-16" value={f.observations} onChange={(e) => maj({ observations: e.target.value })} /> : <div className="text-sm text-slate-200">{s.observations || '—'}</div>}</div>
            <p className="text-[11px] text-slate-500">Le dossier est confidentiel : consultation limitée aux personnes autorisées et aux informations nécessaires.</p>
          </div>
        </div>
      )}

      {editable && (
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-white/5 pt-4">
          <Button variant="ghost" disabled={!modifie} onClick={() => enregistrer()}>Enregistrer</Button>
          {drh && <Button onClick={cloturer}><Lock className="h-4 w-4" /> Clôturer le dossier</Button>}
        </div>
      )}

      <Modal open={prep} onClose={() => setPrep(false)} title={`Préparer la sortie de ${p.prenom} ${p.nom}`}>
        <div className="space-y-3">
          <div><label className="label">Date effective de sortie</label><input type="date" className="input" value={f.date_sortie} onChange={(e) => maj({ date_sortie: e.target.value })} /></div>
          <div><label className="label">Motif administratif (formulation neutre)</label><select className="input" value={f.motif} onChange={(e) => maj({ motif: e.target.value })}><option value="" disabled>Choisir…</option>{MOTIFS.map((m) => <option key={m}>{m}</option>)}</select></div>
          <p className="text-xs text-slate-500">À la date effective, la personne passe « Sorti » au registre des effectifs. Le dossier se clôture une fois les restitutions faites et le contrôle final validé.</p>
          <div className="flex justify-end"><Button disabled={!f.date_sortie || !f.motif} onClick={() => enregistrer('Sortie préparée')}>Enregistrer la sortie</Button></div>
        </div>
      </Modal>
    </Card>
  );
}
