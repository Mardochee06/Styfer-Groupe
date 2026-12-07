/**
 * Fiche de suivi hebdomadaire du stagiaire (guide missions RH 3.11 C) :
 * le tuteur remplit la fiche papier, la RH ou le secrétariat la saisit ici.
 */
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { fmtDate, fmtShort } from '../lib/constants';
import { C } from '../lib/theme';
import { useApi } from '../lib/useApi';
import { useToast } from '../lib/toast';
import { Badge, Button, Empty } from './ui';

export const APPRECIATION: Record<string, { label: string; court: string; readonly color: string }> = {
  BONNE: { label: 'Bonne semaine', court: 'Bonne', get color() { return C.green; } },
  CORRECTE: { label: 'Semaine correcte', court: 'Correcte', get color() { return C.accent; } },
  DIFFICILE: { label: 'Semaine difficile', court: 'Difficile', get color() { return C.amber; } },
};

const CHAMPS = [
  ['activites', 'Activités réalisées / observées'],
  ['competences', 'Compétences travaillées'],
  ['points_positifs', 'Points positifs'],
  ['difficultes', 'Difficultés et accompagnement nécessaire'],
  ['objectifs', 'Objectifs de la semaine suivante'],
] as const;

type Mini = { semaine: string; appreciation: string };

/** Une case par semaine du stage : couleur = appréciation du tuteur, case vide = fiche non reçue. */
export function Frise({ semaines, suivis, onClick, compact }: { semaines: string[]; suivis: Mini[]; onClick?: () => void; compact?: boolean }) {
  const par = new Map(suivis.map((x) => [x.semaine, x.appreciation]));
  const manquantes = semaines.filter((w) => !par.has(w)).length;
  return (
    <button type="button" onClick={onClick} disabled={!onClick} title={manquantes ? `${manquantes} fiche(s) non reçue(s)` : 'Toutes les fiches reçues'}
      className={clsx('group inline-flex items-center rounded-md py-1 disabled:cursor-default', compact ? 'gap-[2px]' : 'gap-[3px]')}>
      {semaines.map((w) => {
        const a = par.get(w);
        return (
          <span key={w} title={`Semaine du ${fmtShort(w)} : ${a ? APPRECIATION[a].label.toLowerCase() : 'fiche non reçue'}`}
            className={clsx('h-3.5 rounded-[3px]', compact ? 'w-[5px]' : 'w-2', ' transition group-hover:scale-y-110', !a && 'border border-dashed border-slate-500/60')}
            style={a ? { background: APPRECIATION[a].color } : undefined} />
        );
      })}
    </button>
  );
}

export function Legende() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
      {Object.entries(APPRECIATION).map(([k, a]) => <span key={k} className="flex items-center gap-1.5"><span className="h-2.5 w-2 rounded-[2px]" style={{ background: a.color }} />{a.court}</span>)}
      <span className="flex items-center gap-1.5"><span className="h-2.5 w-2 rounded-[2px] border border-dashed border-slate-500/60" />Fiche non reçue</span>
    </div>
  );
}

/** Fiches déjà saisies, de la plus récente à la plus ancienne. */
export function Historique({ fiches, onEdit, limite }: { fiches: any[]; onEdit?: (f: any) => void; limite?: number }) {
  const [tout, setTout] = useState(false);
  if (!fiches.length) return <Empty>Aucune fiche de suivi saisie.</Empty>;
  const visibles = limite && !tout ? fiches.slice(0, limite) : fiches;
  return (
    <div className="space-y-2">
      {visibles.map((f) => (
        <div key={f.id} className="rounded-xl border border-white/5 bg-white/[0.03] p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-medium text-white">Semaine du {fmtDate(f.semaine)}</div>
            <div className="flex items-center gap-2">
              {f.appreciation === 'DIFFICILE'
                ? <Badge color={APPRECIATION.DIFFICILE.color}>{APPRECIATION.DIFFICILE.label}</Badge>
                : <span className="flex items-center gap-1.5 text-xs text-slate-400"><span className="h-2 w-2 rounded-full" style={{ background: APPRECIATION[f.appreciation].color }} />{APPRECIATION[f.appreciation].label}</span>}
              {onEdit && <button onClick={() => onEdit(f)} className="text-xs text-slate-400 hover:text-white">Modifier</button>}
            </div>
          </div>
          <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-xs sm:grid-cols-2">
            {CHAMPS.filter(([k]) => f[k]).map(([k, l]) => (
              <div key={k}><dt className="text-slate-500">{l}</dt><dd className="text-slate-200">{f[k]}</dd></div>
            ))}
          </dl>
          {f.tuteur && <div className="mt-2 text-[11px] text-slate-500">Tuteur : {f.tuteur} · saisie : {f.saisi_par}</div>}
        </div>
      ))}
      {limite && fiches.length > limite && (
        <button onClick={() => setTout(!tout)} className="text-xs text-slate-500 hover:text-slate-300">{tout ? 'Réduire' : `Afficher les ${fiches.length - limite} semaines précédentes`}</button>
      )}
    </div>
  );
}

/** Contenu de la fenêtre « Suivi hebdomadaire » : saisie de la fiche puis historique. */
export function SuiviPanel({ s, semaines, canEdit, onSaved }: { s: any; semaines: string[]; canEdit: boolean; onSaved: () => void }) {
  const toast = useToast();
  const { data: fiches, reload } = useApi<any[]>(`/stage/suivis/${s.id}`);
  const recues = new Set((fiches ?? []).map((f) => f.semaine));
  // Par défaut : la plus ancienne semaine manquante, sinon la dernière semaine écoulée
  const defaut = semaines.find((w) => !recues.has(w)) ?? semaines.at(-1) ?? '';
  const vide = { semaine: defaut, appreciation: '', activites: '', competences: '', points_positifs: '', difficultes: '', objectifs: '' };
  const [f, setF] = useState<Record<string, string>>(vide);
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => { if (fiches) setF((x) => ({ ...x, semaine: x.semaine && !recues.has(x.semaine) ? x.semaine : defaut })); }, [fiches]); // eslint-disable-line

  const charger = (fiche: any) => {
    setF(Object.fromEntries(Object.keys(vide).map((k) => [k, fiche[k] ?? ''])));
    document.getElementById('suivi-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const enregistrer = async () => {
    setEnvoi(true);
    try {
      await api('/stage/suivis', { method: 'PUT', body: { ...f, personne_id: s.id } });
      toast(`Fiche de la semaine du ${fmtShort(f.semaine)} enregistrée`);
      setF({ ...vide, semaine: '' });
      reload();
      onSaved();
    } catch (e) {
      toast((e as Error).message, false);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
        <div className="text-sm text-slate-300">Tuteur : <span className="text-white">{s.tuteur_prenom ? `${s.tuteur_prenom} ${s.tuteur_nom}` : '—'}</span></div>
        <Frise semaines={semaines} suivis={(fiches ?? []).map((x) => ({ semaine: x.semaine, appreciation: x.appreciation }))} />
      </div>

      {canEdit && (
        <div id="suivi-form" className="scroll-mt-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_1fr]">
            <label className="block">
              <span className="label">Semaine du</span>
              <select className="input" value={f.semaine} onChange={(e) => {
                const ex = fiches?.find((x) => x.semaine === e.target.value);
                ex ? charger(ex) : setF({ ...vide, semaine: e.target.value });
              }}>
                {[...semaines].reverse().map((w) => <option key={w} value={w}>{fmtDate(w)}{recues.has(w) ? ' · reçue' : ''}</option>)}
              </select>
            </label>
            <div>
              <span className="label">Appréciation du tuteur</span>
              <div className="grid grid-cols-3 gap-1.5">
                {Object.entries(APPRECIATION).map(([k, a]) => (
                  <button key={k} type="button" onClick={() => setF({ ...f, appreciation: k })}
                    className="rounded-xl border px-2 py-2 text-xs font-medium transition"
                    style={f.appreciation === k ? { borderColor: a.color, background: `${a.color}1f`, color: a.color } : { borderColor: 'rgba(148,163,184,.25)', color: C.slate }}>
                    {a.court}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {CHAMPS.map(([k, l]) => (
              <label key={k} className={clsx('block', k === 'objectifs' && 'sm:col-span-2')}>
                <span className="label">{l}</span>
                <textarea rows={2} className="input min-h-[60px] resize-y" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">À saisir d'après la fiche signée par le stagiaire, le tuteur et la RH.</p>
            <Button disabled={!f.semaine || !f.appreciation || envoi} onClick={enregistrer}>{recues.has(f.semaine) ? 'Mettre à jour la fiche' : 'Enregistrer la fiche'}</Button>
          </div>
        </div>
      )}

      <div>
        <div className="mb-2 font-display text-xs font-semibold uppercase tracking-wider text-slate-400">Fiches reçues</div>
        {fiches ? <Historique fiches={fiches} onEdit={canEdit ? charger : undefined} limite={4} /> : null}
      </div>
    </div>
  );
}
