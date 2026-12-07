/**
 * Fiche de signalement de retard (classeur « Suivi des présences ») et vue des retards du mois.
 * La fiche constate un fait et recueille les explications : elle ne vaut pas sanction.
 */
import clsx from 'clsx';
import { AlertTriangle, ChevronRight, FilePen, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Avatar, Button, Card, CardTitle, Loader, Modal } from './ui';
import { api } from '../lib/api';
import { fmtDate } from '../lib/constants';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { C } from '../lib/theme';

export type Cible = { personne_id: number; jour: string; nom: string; prenom: string; branche: string; fonction?: string; heure: string | null };
type Fiche = { id: number; personne_id: number; jour: string; horaire_prevu: string; heure_constatee: string; prevenu: boolean; explication: string | null; observation: string | null; suite: string | null; statut: 'OUVERT' | 'CLOS'; redige_par: string | null; clos_par: string | null; nom: string; prenom: string; branche: string; fonction: string };

/** Minutes de retard par rapport à l'horaire prévu. */
export const minutesRetard = (heure: string | null | undefined, prevu = '08:00') => {
  if (!heure) return 0;
  const m = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
  return Math.max(0, m(heure) - m(prevu));
};
export const duree = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`);

export function FicheRetardModal({ cible, role, onClose, onSaved }: { cible: Cible | null; role: string; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [fiche, setFiche] = useState<Partial<Fiche> | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!cible) return setFiche(null);
    // Fiche existante éventuelle pour ce jour
    api(`/presences/retards?mois=${cible.jour.slice(0, 7)}`).then((r) => {
      setFiche(r.fiches.find((f: Fiche) => f.personne_id === cible.personne_id && f.jour === cible.jour) ?? { prevenu: false, explication: '', observation: '', suite: '', statut: 'OUVERT' });
    });
  }, [cible]);
  if (!cible) return null;
  const close = fiche?.statut === 'CLOS';
  const lecture = close || role === 'DAF';
  const heure = fiche?.heure_constatee ?? cible.heure;
  const min = minutesRetard(heure, fiche?.horaire_prevu ?? '08:00');
  const maj = (x: Partial<Fiche>) => setFiche((f) => ({ ...f, ...x }));

  const enregistrer = async (clore = false) => {
    setBusy(true);
    try {
      const r = await api('/presences/retards', { method: 'PUT', body: { personne_id: cible.personne_id, jour: cible.jour, prevenu: !!fiche?.prevenu, explication: fiche?.explication, observation: fiche?.observation, suite: fiche?.suite } });
      if (clore) await api(`/presences/retards/${r.id}/clore`, { method: 'POST' });
      toast(clore ? 'Fiche de retard close' : 'Fiche de signalement enregistrée');
      onSaved(); onClose();
    } catch (e) { toast((e as Error).message, false); }
    setBusy(false);
  };

  const champ = (k: 'explication' | 'observation' | 'suite', label: string, ph: string) => (
    <div>
      <label className="label">{label}</label>
      {lecture ? <p className="whitespace-pre-line text-sm text-white">{fiche?.[k] || <span className="text-slate-500">—</span>}</p>
        : <textarea rows={2} className="input resize-none" placeholder={ph} value={fiche?.[k] ?? ''} onChange={(e) => maj({ [k]: e.target.value })} />}
    </div>
  );

  return (
    <Modal open onClose={onClose} title="Fiche de signalement de retard">
      {!fiche ? <Loader /> : (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Avatar prenom={cible.prenom} nom={cible.nom} brancheKey={cible.branche} size={40} />
            <div className="min-w-0">
              <div className="font-medium text-white">{cible.prenom} {cible.nom}</div>
              <div className="truncate text-xs text-slate-400">{cible.fonction ?? fiche.fonction}</div>
            </div>
            {close && <span className="ml-auto flex shrink-0 items-center gap-1 text-xs text-slate-400"><Lock className="h-3.5 w-3.5" />Close</span>}
          </div>
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 p-3 text-sm sm:grid-cols-4">
            <div><div className="text-[11px] uppercase tracking-wider text-slate-500">Date</div><div className="text-white">{fmtDate(cible.jour)}</div></div>
            <div><div className="text-[11px] uppercase tracking-wider text-slate-500">Horaire prévu</div><div className="text-white">{fiche.horaire_prevu ?? '08:00'}</div></div>
            <div><div className="text-[11px] uppercase tracking-wider text-slate-500">Arrivée constatée</div><div className="text-white">{heure ?? '—'}</div></div>
            <div><div className="text-[11px] uppercase tracking-wider text-slate-500">Durée</div><div className="font-semibold" style={{ color: C.amber }}>{duree(min)}</div></div>
          </div>
          <label className={clsx('flex items-center gap-2.5 text-sm text-slate-200', !lecture && 'cursor-pointer')}>
            <input type="checkbox" disabled={lecture} className="h-4 w-4 accent-[var(--color-accent-500)]" checked={!!fiche.prevenu} onChange={(e) => maj({ prevenu: e.target.checked })} />
            Information donnée à l'avance
          </label>
          {champ('explication', 'Explication communiquée par la personne', 'Ce que la personne indique, sans détail médical inutile')}
          {champ('observation', 'Observation factuelle du responsable', 'Faits constatés')}
          {champ('suite', 'Suite proposée / mesure d’accompagnement', 'Ex. : rappel des horaires, aménagement, aucune suite')}
          <p className="text-[11px] leading-snug text-slate-500">Ce document constate un événement et recueille des observations. Il ne constitue pas, à lui seul, une sanction disciplinaire.{fiche.redige_par ? ` Rédigée par ${fiche.redige_par}${fiche.clos_par ? `, close par ${fiche.clos_par}` : ''}.` : ''}</p>
          {!lecture && (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={onClose}>Annuler</Button>
              <Button variant="secondary" disabled={busy} onClick={() => enregistrer(false)}>Enregistrer</Button>
              {role === 'DRH' && <Button disabled={busy || !fiche.explication?.trim() || !fiche.suite?.trim()} onClick={() => enregistrer(true)}>Enregistrer et clore</Button>}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/** Onglet « Retards » : retards répétés sans fiche, puis fiches du mois. */
export function RetardsVue({ mois, role }: { mois: string; role: string }) {
  const { data, reload } = useApi<{ fiches: Fiche[]; repetes: { id: number; nom: string; prenom: string; branche: string; n: number; dernier: string }[]; seuil: number }>(`/presences/retards?mois=${mois}`);
  const [cible, setCible] = useState<Cible | null>(null);
  if (!data) return <Loader />;
  const ouvrir = async (personne_id: number, jour: string, x: { nom: string; prenom: string; branche: string; fonction?: string }) => {
    const r = await api(`/presences?jour=${jour}`);
    const l = r.lignes.find((y: { id: number }) => y.id === personne_id);
    setCible({ personne_id, jour, ...x, fonction: l?.fonction ?? x.fonction, heure: l?.heure_arrivee ?? null });
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-4 md:p-5">
        <CardTitle icon={<AlertTriangle className="h-4 w-4" style={{ color: C.amber }} />}>Retards répétés sans fiche</CardTitle>
        <p className="mb-3 text-xs text-slate-400">{data.seuil} retards ou plus dans le mois : entendre la personne et consigner ses explications.</p>
        {data.repetes.length === 0 ? <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-400">Aucun retard répété à examiner.</div> : (
          <div className="space-y-2">
            {data.repetes.map((r) => (
              <button key={r.id} onClick={() => ouvrir(r.id, r.dernier, r)} className="flex w-full items-center gap-3 rounded-xl border border-white/10 p-3 text-left transition hover:bg-white/5">
                <Avatar prenom={r.prenom} nom={r.nom} brancheKey={r.branche} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-white">{r.prenom} {r.nom}</div>
                  <div className="text-xs text-slate-400">{r.n} retards · dernier le {fmtDate(r.dernier)}</div>
                </div>
                {role !== 'DAF' && <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent-300"><FilePen className="h-3.5 w-3.5" />Rédiger</span>}
              </button>
            ))}
          </div>
        )}
      </Card>
      <Card className="p-4 md:p-5">
        <CardTitle icon={<FilePen className="h-4 w-4" style={{ color: C.accent }} />}>Fiches de signalement du mois</CardTitle>
        {data.fiches.length === 0 ? <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-slate-400">Aucune fiche ce mois-ci.</div> : (
          <div className="space-y-2">
            {data.fiches.map((f) => (
              <button key={f.id} onClick={() => setCible({ personne_id: f.personne_id, jour: f.jour, nom: f.nom, prenom: f.prenom, branche: f.branche, fonction: f.fonction, heure: f.heure_constatee })}
                className="flex w-full items-center gap-3 rounded-xl border border-white/10 p-3 text-left transition hover:bg-white/5">
                <Avatar prenom={f.prenom} nom={f.nom} brancheKey={f.branche} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-white">{f.prenom} {f.nom}</div>
                  <div className="text-xs text-slate-400">{fmtDate(f.jour)} · arrivée {f.heure_constatee} · {duree(minutesRetard(f.heure_constatee, f.horaire_prevu))}</div>
                </div>
                <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-300">
                  <span className="h-2 w-2 rounded-full" style={{ background: f.statut === 'CLOS' ? C.slate : C.amber }} />{f.statut === 'CLOS' ? 'Close' : 'À clore'}
                  <ChevronRight className="h-4 w-4 text-slate-500" />
                </span>
              </button>
            ))}
          </div>
        )}
      </Card>
      <FicheRetardModal cible={cible} role={role} onClose={() => setCible(null)} onSaved={reload} />
    </div>
  );
}
