/**
 * Comptes de l'équipe (Service informatique) : création avec mot de passe provisoire, réinitialisation,
 * changement de rôle, désactivation. Le mot de passe provisoire n'est affiché qu'une fois : à remettre en main propre.
 */
import clsx from 'clsx';
import { Copy, KeyRound, Pencil, Plus, Trash2, UserCheck, UserX, Users } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Empty, Loader, Modal, PageHeader } from '../components/ui';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ROLES } from '../lib/constants';
import { C } from '../lib/theme';
import { useToast } from '../lib/toast';
import { useApi } from '../lib/useApi';

type Compte = { id: number; email: string; nom: string; role: keyof typeof ROLES; titre: string; actif: boolean; doit_changer: boolean; derniere_connexion: string | null; personne_ref: string | null };
type Fiche = { id: number; ref: string; prenom: string; nom: string; branche: string; fonction: string; email: string | null };
const DESC: Record<string, string> = {
  DRH: 'Tout le personnel, décisions RH, discipline',
  DAF: 'Avis budgétaires, dépenses, prêts, flotte',
  SECRETARIAT: 'Pointage, dossiers, courriers (sans les salaires)',
  INFORMATIQUE: 'Publications, contenu du site, comptes',
  EMPLOYE: 'Son propre espace : fiche, présences, congés, demandes',
};
const quand = (d: string | null) => (d ? new Date(d).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'jamais');

export default function Comptes() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, reload } = useApi<Compte[]>('/comptes');
  const [edit, setEdit] = useState<Compte | 'nouveau' | null>(null);
  const [mdp, setMdp] = useState<{ nom: string; email: string; provisoire: string } | null>(null);
  if (!data) return <Loader />;
  const agir = async (c: Compte, action: string) => {
    if (action === 'desactiver' && !confirm(`Désactiver le compte de ${c.nom} ? Il perdra l'accès immédiatement.`)) return;
    if (action === 'reinitialiser' && !confirm(`Réinitialiser le mot de passe de ${c.nom} ? Un mot de passe provisoire sera créé.`)) return;
    try {
      const r = await api<{ provisoire?: string }>(`/comptes/${c.id}/${action}`, { method: 'POST' });
      if (r.provisoire) setMdp({ nom: c.nom, email: c.email, provisoire: r.provisoire });
      else toast(action === 'activer' ? 'Compte réactivé' : 'Compte désactivé');
      reload();
    } catch (e) { toast((e as Error).message, false); }
  };
  const supprimer = async (c: Compte) => {
    if (!confirm(`Supprimer définitivement le compte de ${c.nom} (${c.email}) ? Cette action est réservée aux erreurs de création.`)) return;
    try {
      await api(`/comptes/${c.id}`, { method: 'DELETE' });
      toast('Compte supprimé');
      reload();
    } catch (e) { toast((e as Error).message, false); }
  };
  return (
    <div>
      <PageHeader title="Comptes" subtitle="Accès de l'équipe à l'application STYFER">
        <Button onClick={() => setEdit('nouveau')}><Plus className="h-4 w-4" />Nouveau compte</Button>
      </PageHeader>
      {data.length === 0 ? <Empty>Aucun compte.</Empty> : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {data.map((c) => (
            <div key={c.id} className={clsx('glass !p-4', !c.actif && 'opacity-60')}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-white">{c.nom}{c.id === user?.id && <span className="text-xs font-normal text-slate-400"> · vous</span>}</div>
                  <div className="truncate text-sm text-slate-400">{c.email}</div>
                  <div className="truncate text-xs text-slate-500">{c.titre}{c.personne_ref && <span className="font-mono"> · {c.personne_ref}</span>}</div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge color={C.accent}>{ROLES[c.role]}</Badge>
                  {!c.actif ? <Badge color={C.slate}>Désactivé</Badge> : c.doit_changer ? <Badge color={C.amber}>Mot de passe provisoire</Badge> : null}
                </div>
              </div>
              <div className="mt-2 text-xs text-slate-500">Dernière connexion : {quand(c.derniere_connexion)}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => setEdit(c)}><Pencil className="h-3.5 w-3.5" />Modifier</Button>
                {c.actif && <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => agir(c, 'reinitialiser')}><KeyRound className="h-3.5 w-3.5" />Réinitialiser le mot de passe</Button>}
                {c.id !== user?.id && (c.actif
                  ? <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => agir(c, 'desactiver')}><UserX className="h-3.5 w-3.5" style={{ color: C.red }} />Désactiver</Button>
                  : <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => agir(c, 'activer')}><UserCheck className="h-3.5 w-3.5" />Réactiver</Button>)}
                {c.id !== user?.id && <Button variant="ghost" className="!px-3 !py-1.5 text-xs" onClick={() => supprimer(c)}><Trash2 className="h-3.5 w-3.5" style={{ color: C.red }} />Supprimer</Button>}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 flex items-start gap-2 text-xs text-slate-500"><Users className="h-4 w-4 shrink-0" />Un compte par personne : ne partagez jamais un compte. Quand quelqu'un quitte STYFER, désactivez son compte le jour même.</p>
      {edit && <CompteModal c={edit === 'nouveau' ? null : edit} soi={edit !== 'nouveau' && edit.id === user?.id} onClose={() => setEdit(null)}
        onDone={(r) => { setEdit(null); reload(); if (r) setMdp(r); else toast('Compte mis à jour'); }} />}
      {mdp && <Provisoire {...mdp} onClose={() => setMdp(null)} />}
    </div>
  );
}

function CompteModal({ c, soi, onClose, onDone }: { c: Compte | null; soi: boolean; onClose: () => void; onDone: (r?: { nom: string; email: string; provisoire: string }) => void }) {
  const toast = useToast();
  const [f, setF] = useState<{ email: string; nom: string; role: keyof typeof ROLES; titre: string; personne_id: number | null }>({ email: c?.email ?? '', nom: c?.nom ?? '', role: c?.role ?? 'EMPLOYE', titre: c?.titre ?? '', personne_id: null });
  const { data: fiches } = useApi<Fiche[]>(c ? null : '/comptes/personnes');
  const choisir = (id: number) => { const x = fiches?.find((p) => p.id === id); if (x) setF({ ...f, personne_id: x.id, nom: `${x.prenom} ${x.nom}`, titre: x.fonction, email: f.email || (x.email ?? '') }); };
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      if (c) { await api(`/comptes/${c.id}/modifier`, { method: 'POST', body: { nom: f.nom, email: f.email, role: f.role, titre: f.titre } }); onDone(); }
      else { const r = await api<{ provisoire: string }>('/comptes', { method: 'POST', body: f }); onDone({ nom: f.nom, email: f.email.toLowerCase().trim(), provisoire: r.provisoire }); }
    } catch (e) { toast((e as Error).message, false); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={c ? `Modifier · ${c.nom}` : 'Nouveau compte'}>
      <div className="space-y-3">
        {!c && f.role === 'EMPLOYE' && (
          <div><label className="label">Fiche du collaborateur</label>
            <select className="input" value={f.personne_id ?? ''} onChange={(e) => choisir(Number(e.target.value))}>
              <option value="">Choisir dans le registre…</option>
              {fiches?.map((p) => <option key={p.id} value={p.id}>{p.prenom} {p.nom} · {p.fonction}</option>)}
            </select>
            {fiches && fiches.length === 0 && <p className="mt-1 text-xs text-slate-500">Tout le personnel en activité a déjà un compte.</p>}
          </div>
        )}
        <div><label className="label">Nom affiché</label><input className="input" value={f.nom} onChange={(e) => setF({ ...f, nom: e.target.value })} placeholder="Prénom NOM" /></div>
        <div><label className="label">Adresse e-mail (identifiant)</label><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="prenom.nom@styfer.cg" /></div>
        <div><label className="label">Fonction</label><input className="input" value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} placeholder="Ex. Secrétaire de direction" /></div>
        <div>
          <label className="label">Rôle</label>
          <div className="grid grid-cols-1 gap-2">
            {(Object.keys(ROLES) as (keyof typeof ROLES)[]).map((r) => (
              <button key={r} disabled={soi && r !== 'INFORMATIQUE'} onClick={() => setF({ ...f, role: r })}
                className={clsx('rounded-xl border px-3 py-2 text-left text-sm transition disabled:opacity-40', f.role === r ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}>
                <div className="font-medium">{ROLES[r]}</div><div className="text-xs opacity-80">{DESC[r]}</div>
              </button>
            ))}
          </div>
        </div>
        {!c && <p className="text-xs text-slate-500">Un mot de passe provisoire sera créé ; la personne le remplacera à sa première connexion.</p>}
        <div className="flex gap-2"><Button disabled={busy} onClick={go}>{c ? 'Enregistrer' : 'Créer le compte'}</Button><Button variant="ghost" onClick={onClose}>Annuler</Button></div>
      </div>
    </Modal>
  );
}

function Provisoire({ nom, email, provisoire, onClose }: { nom: string; email: string; provisoire: string; onClose: () => void }) {
  const toast = useToast();
  return (
    <Modal open onClose={onClose} title="Mot de passe provisoire">
      <div className="space-y-4">
        <p className="text-sm text-slate-300">Remettez ces informations à <span className="font-semibold text-white">{nom}</span>, de préférence en main propre. Le mot de passe ne sera plus affiché ensuite.</p>
        <div className="rounded-2xl border border-white/10 p-4">
          <div className="text-xs text-slate-500">Identifiant</div><div className="font-mono text-white">{email}</div>
          <div className="mt-2 text-xs text-slate-500">Mot de passe provisoire</div><div className="font-mono text-2xl font-bold tracking-wider text-white">{provisoire}</div>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => { navigator.clipboard?.writeText(`Identifiant : ${email}\nMot de passe provisoire : ${provisoire}`).then(() => toast('Copié')); }}><Copy className="h-4 w-4" />Copier</Button>
          <Button variant="ghost" onClick={onClose}>J'ai noté</Button>
        </div>
        <p className="text-xs text-slate-500">À la première connexion, l'application demandera de choisir un mot de passe personnel.</p>
      </div>
    </Modal>
  );
}
