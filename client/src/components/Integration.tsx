/**
 * Parcours d'intégration d'une personne recrutée : liste de contrôle avant l'arrivée,
 * plan du premier mois (Jour 1, semaines 1 à 4) et bilan d'intégration.
 */
import clsx from 'clsx';
import { Check, ChevronRight, Lock, Route } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Button, Card, CardTitle, Empty, Loader, Modal } from './ui';
import { api } from '../lib/api';
import { addDays, fmtDate } from '../lib/constants';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';
import { C } from '../lib/theme';

const CONTROLE: [string, string][] = [
  ['poste', 'Poste et besoin validés par la direction'], ['budget', 'Budget et conditions financières confirmés'],
  ['decision', "Décision d'embauche prise par l'autorité habilitée"], ['pieces', 'Identité et pièces nécessaires vérifiées'],
  ['contrat', 'Contrat conforme vérifié avant signature'], ['fiche_poste', 'Fiche de poste et rattachement hiérarchique confirmés'],
  ['accueil', "Date de prise de fonction et responsable d'accueil définis"], ['regles', 'Présentation des règles, consignes de sécurité et outils organisée'],
  ['dossier', 'Dossier individuel créé et registre des effectifs à jour'],
];
const ETAPES: { k: string; jours: number; label: string; action: string; resp: string }[] = [
  { k: 'J1', jours: 0, label: 'Jour 1', action: "Accueil, présentation de l'équipe, documents et poste", resp: 'RH / responsable' },
  { k: 'S1', jours: 7, label: 'Semaine 1', action: 'Explication des tâches, outils, règles et attentes', resp: 'Responsable' },
  { k: 'S2', jours: 14, label: 'Semaine 2', action: 'Point de compréhension et résolution des difficultés', resp: 'Responsable / RH' },
  { k: 'S3', jours: 21, label: 'Semaine 3', action: 'Suivi de la qualité, des délais et de la coopération', resp: 'Responsable' },
  { k: 'S4', jours: 28, label: 'Semaine 4', action: "Bilan d'intégration et objectifs de progression", resp: 'RH / responsable' },
];
const APPRECIATIONS: [string, string][] = [['TRES_SATISFAISANT', 'Très satisfaisant'], ['SATISFAISANT', 'Satisfaisant'], ['A_RENFORCER', 'À renforcer'], ['NON_EVALUE', 'Non évalué']];
const BILAN: [string, string][] = [['points_forts', 'Points forts observés'], ['competences', 'Compétences à développer'], ['difficultes', 'Difficultés rencontrées'], ['actions', "Actions d'accompagnement décidées"]];

type Integ = {
  personne_id: number; date_prise_fonction: string; responsable_accueil: string | null; controle: Record<string, boolean>;
  etapes: Record<string, { le: string; par: string; note: string | null }>; points_forts: string | null; competences: string | null; difficultes: string | null; actions: string | null;
  appreciation: string | null; observations_personne: string | null; prochain_point: string | null; statut: 'EN_COURS' | 'TERMINE';
  prochaine: { k: string; label: string; date: string } | null; nom: string; prenom: string; branche: string; fonction: string;
};

/** Résumé de l'avancement : point de couleur + libellé (ambre seulement si une étape est due). */
export function avancement(i: Integ, today: string) {
  if (i.statut === 'TERMINE') return { label: 'Intégration terminée', color: C.green, alerte: false };
  const p = i.prochaine;
  if (!p) return { label: 'En cours', color: C.accent, alerte: false };
  if (p.date <= today) return { label: `${p.label} à valider${p.k === 'S4' ? ' · bilan' : ''}`, color: C.amber, alerte: true };
  return { label: `${p.label} le ${fmtDate(p.date)}`, color: C.accent, alerte: false };
}

export function IntegrationCard({ personneId, role, encadreur }: { personneId: number; role: string; encadreur?: string | null }) {
  const toast = useToast();
  const { data, reload } = useApi<{ today: string; integration: Integ | null }>(`/integrations/personne/${personneId}`);
  const [f, setF] = useState<Partial<Integ> | null>(null);
  const [etape, setEtape] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [ouvrir, setOuvrir] = useState<{ date: string; resp: string } | null>(null);
  if (!data) return <Card className="p-5"><Loader /></Card>;
  const i = data.integration;
  const t = data.today;
  const peut = role !== 'DAF';

  if (!i) {
    if (role !== 'DRH') return null;
    return (
      <Card className="p-5">
        <CardTitle icon={<Route className="h-4 w-4" />}>Parcours d'intégration</CardTitle>
        <p className="mb-3 text-sm text-slate-400">Aucun parcours ouvert. Il est créé d'office pour chaque salarié recruté ; ouvrez-le ici pour une personne déjà en poste.</p>
        {ouvrir ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input type="date" className="input" value={ouvrir.date} onChange={(e) => setOuvrir({ ...ouvrir, date: e.target.value })} />
              <input className="input" placeholder="Responsable d'accueil" value={ouvrir.resp} onChange={(e) => setOuvrir({ ...ouvrir, resp: e.target.value })} />
            </div>
            <Button className="w-full justify-center" onClick={async () => {
              try { await api(`/integrations/personne/${personneId}`, { method: 'POST', body: { date_prise_fonction: ouvrir.date, responsable_accueil: ouvrir.resp } }); toast("Parcours d'intégration ouvert"); reload(); } catch (e) { toast((e as Error).message, false); }
            }}>Ouvrir le parcours</Button>
          </div>
        ) : <Button variant="secondary" onClick={() => setOuvrir({ date: t, resp: encadreur ?? '' })}><Route className="h-4 w-4" /> Ouvrir un parcours</Button>}
      </Card>
    );
  }

  const v = { ...i, ...f };
  const fini = i.statut === 'TERMINE';
  const editable = peut && !fini;
  const ctrlOk = CONTROLE.filter(([k]) => v.controle?.[k]).length;
  const s = avancement(i, t);
  const maj = (x: Partial<Integ>) => setF({ ...f, ...x });
  const enregistrer = async (silencieux = false) => {
    if (!f) return true;
    try {
      await api(`/integrations/personne/${personneId}`, { method: 'PUT', body: { controle: v.controle, responsable_accueil: v.responsable_accueil, points_forts: v.points_forts, competences: v.competences, difficultes: v.difficultes, actions: v.actions, appreciation: v.appreciation, observations_personne: v.observations_personne, prochain_point: v.prochain_point } });
      setF(null); if (!silencieux) toast('Parcours enregistré'); reload(); return true;
    } catch (e) { toast((e as Error).message, false); return false; }
  };
  const valider = async () => {
    if (!etape) return;
    if (!(await enregistrer(true))) return;
    try {
      await api(`/integrations/personne/${personneId}/etape/${etape}`, { method: 'POST', body: { note } });
      toast(etape === 'S4' ? "Bilan d'intégration arrêté · point de suivi ajouté aux échéances" : 'Étape validée'); setEtape(null); setNote(''); reload();
    } catch (e) { toast((e as Error).message, false); }
  };
  const et = ETAPES.find((e) => e.k === etape);

  return (
    <Card className="p-5 xl:col-span-2">
      <CardTitle icon={<Route className="h-4 w-4" />} action={<span className="flex items-center gap-1.5 text-xs" style={s.alerte ? { color: s.color } : undefined}>{fini ? <Lock className="h-3.5 w-3.5 text-slate-400" /> : <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />}<span className={s.alerte ? '' : 'text-slate-300'}>{s.label}</span></span>}>Parcours d'intégration</CardTitle>
      <p className="mb-4 text-xs text-slate-400">Prise de fonction le {fmtDate(i.date_prise_fonction)} · responsable d'accueil : {i.responsable_accueil ?? '—'}</p>

      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Avant l'arrivée</h4>
            <span className="text-xs text-slate-500">{ctrlOk}/{CONTROLE.length}</span>
          </div>
          <div className="space-y-1.5">
            {CONTROLE.map(([k, l]) => (
              <label key={k} className={clsx('flex items-start gap-2.5 text-sm', v.controle?.[k] ? 'text-slate-200' : 'text-slate-400', editable && !i.etapes.J1 && 'cursor-pointer')}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-accent-500)]" disabled={!editable || !!i.etapes.J1} checked={!!v.controle?.[k]}
                  onChange={(e) => maj({ controle: { ...v.controle, [k]: e.target.checked } })} />{l}
              </label>
            ))}
          </div>
        </div>

        <div>
          <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Premier mois</h4>
          <ol className="relative space-y-3 border-l border-white/10 pl-5">
            {ETAPES.map((e) => {
              const fait = i.etapes[e.k];
              const date = addDays(i.date_prise_fonction, e.jours);
              const due = !fait && i.prochaine?.k === e.k && date <= t;
              return (
                <li key={e.k} className="relative">
                  <span className={clsx('absolute -left-[27px] top-0.5 grid h-4 w-4 place-items-center rounded-full border', fait ? 'border-transparent' : 'border-white/20 bg-ink-900')}
                    style={fait ? { background: C.green } : due ? { borderColor: C.amber } : undefined}>{fait && <Check className="h-2.5 w-2.5 text-white" strokeWidth={3} />}</span>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm text-white">{e.label} <span className="text-xs text-slate-500">· {fmtDate(date)} · {e.resp}</span></div>
                      <div className="text-xs text-slate-400">{e.action}</div>
                      {fait && <div className="mt-0.5 text-xs text-slate-500">Validée le {fmtDate(fait.le)} par {fait.par}{fait.note ? ` · ${fait.note}` : ''}</div>}
                    </div>
                    {editable && i.prochaine?.k === e.k && (e.k !== 'S4' || role === 'DRH') && (
                      <button disabled={date > t} title={date > t ? `Prévue le ${fmtDate(date)}` : undefined} onClick={() => setEtape(e.k)}
                        className="shrink-0 text-xs font-medium text-accent-300 hover:underline disabled:cursor-not-allowed disabled:text-slate-500 disabled:no-underline">Valider</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {(i.etapes.S3 || fini) && (
        <div className="mt-5 border-t border-white/10 pt-4">
          <h4 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Bilan d'intégration</h4>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {APPRECIATIONS.map(([k, l]) => (
              <button key={k} disabled={!editable} onClick={() => maj({ appreciation: k })}
                className={clsx('rounded-full border px-3 py-1 text-xs transition', v.appreciation === k ? 'border-accent-400/50 bg-accent-400/15 text-white' : 'border-white/10 text-slate-400', !editable && v.appreciation !== k && 'hidden')}>{l}</button>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {BILAN.map(([k, l]) => (
              <div key={k}>
                <label className="label">{l}</label>
                {editable ? <textarea rows={2} className="input resize-none" value={(v as Record<string, any>)[k] ?? ''} onChange={(e) => maj({ [k]: e.target.value })} />
                  : <p className="text-sm text-white">{(v as Record<string, any>)[k] || <span className="text-slate-500">—</span>}</p>}
              </div>
            ))}
            <div>
              <label className="label">Observations de la personne</label>
              {editable ? <textarea rows={2} className="input resize-none" value={v.observations_personne ?? ''} onChange={(e) => maj({ observations_personne: e.target.value })} />
                : <p className="text-sm text-white">{v.observations_personne || <span className="text-slate-500">—</span>}</p>}
            </div>
            <div>
              <label className="label">Date du prochain point de suivi</label>
              {editable ? <input type="date" className="input" value={v.prochain_point ?? ''} onChange={(e) => maj({ prochain_point: e.target.value })} /> : <p className="text-sm text-white">{fmtDate(v.prochain_point)}</p>}
            </div>
          </div>
        </div>
      )}
      {editable && f && <div className="mt-4 flex justify-end"><Button variant="secondary" onClick={() => enregistrer()}>Enregistrer</Button></div>}

      <Modal open={!!et} onClose={() => setEtape(null)} title={et ? `Valider : ${et.label}` : ''}>
        {et && (
          <div className="space-y-3">
            <p className="text-sm text-slate-300">{et.action}.</p>
            {et.k === 'S4' && <p className="text-xs text-slate-400">Le bilan d'intégration (appréciation, points forts, actions, prochain point) sera arrêté et le parcours terminé.</p>}
            <div><label className="label">Vérification / observation</label><textarea rows={3} className="input resize-none" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ce qui a été fait, points relevés" /></div>
            <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setEtape(null)}>Annuler</Button><Button onClick={valider}><Check className="h-4 w-4" /> Valider</Button></div>
          </div>
        )}
      </Modal>
    </Card>
  );
}

/** Liste des parcours (page Recrutement) : nouvelles recrues et étape attendue. */
export function IntegrationsListe() {
  const { data } = useApi<{ today: string; integrations: Integ[] }>('/integrations');
  if (!data) return null;
  const en = data.integrations.filter((i) => i.statut === 'EN_COURS');
  const finis = data.integrations.filter((i) => i.statut === 'TERMINE').slice(0, 4);
  return (
    <Card className="mt-6 p-4 md:p-5">
      <CardTitle icon={<Route className="h-4 w-4" />}>Parcours d'intégration</CardTitle>
      <p className="mb-3 text-xs text-slate-400">Ouvert d'office pour chaque salarié recruté : contrôle avant l'arrivée, puis Jour 1 et semaines 1 à 4 jusqu'au bilan.</p>
      {data.integrations.length === 0 ? <Empty>Aucun parcours.</Empty> : (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {[...en, ...finis].map((i) => {
            const s = avancement(i, data.today);
            const n = Object.keys(i.etapes ?? {}).length;
            return (
              <Link key={i.personne_id} to={`/personnel/${i.personne_id}`} className="flex items-center gap-3 rounded-xl border border-white/10 p-3 transition hover:bg-white/5">
                <Avatar prenom={i.prenom} nom={i.nom} brancheKey={i.branche} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-white">{i.prenom} {i.nom}</div>
                  <div className="truncate text-xs text-slate-500">{i.fonction} · arrivée le {fmtDate(i.date_prise_fonction)}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="flex gap-0.5">{ETAPES.map((e, k) => <span key={e.k} className={clsx('h-1.5 w-4 rounded-full', k >= n && 'bg-white/10')} style={k < n ? { background: C.green } : undefined} />)}</div>
                    <span className="truncate text-xs" style={s.alerte ? { color: s.color } : undefined}><span className={s.alerte ? '' : 'text-slate-400'}>{s.label}</span></span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
              </Link>
            );
          })}
        </div>
      )}
    </Card>
  );
}
