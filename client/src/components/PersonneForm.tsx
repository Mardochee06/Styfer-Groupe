import { useAuth } from '../lib/auth';
import { useState } from 'react';
import { api } from '../lib/api';
import { BRANCHES, BRANCH_KEYS } from '../lib/constants';
import { useToast } from '../lib/toast';
import { Button } from './ui';

type Props = { personnes: { id: number; nom: string; prenom: string; statut: string }[]; onDone: (id: number) => void };

export default function PersonneForm({ personnes, onDone }: Props) {
  const { user } = useAuth(); // le salaire est saisi par la Direction RH
  const toast = useToast();
  const [f, setF] = useState<Record<string, string>>({ statut: 'Salarié', type_contrat: 'CDD', branche: 'IMMOBILIER', sexe: 'F', date_entree: '' });
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const stagiaire = f.statut === 'Stagiaire';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const p = await api('/personnes', { method: 'POST', body: { ...f, type_contrat: stagiaire ? 'Convention de stage' : f.type_contrat, encadreur_id: f.encadreur_id || null } });
      toast(`Dossier ${p.ref} créé`);
      onDone(p.id);
    } catch (err) {
      toast((err as Error).message, false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <div><label className="label">Nom</label><input required className="input" value={f.nom ?? ''} onChange={set('nom')} /></div>
      <div><label className="label">Prénom(s)</label><input required className="input" value={f.prenom ?? ''} onChange={set('prenom')} /></div>
      <div><label className="label">Sexe</label><select className="input" value={f.sexe} onChange={set('sexe')}><option value="F">Femme</option><option value="M">Homme</option></select></div>
      <div><label className="label">Téléphone</label><input className="input" placeholder="+242 06 …" value={f.telephone ?? ''} onChange={set('telephone')} /></div>
      <div><label className="label">Statut</label><select className="input" value={f.statut} onChange={set('statut')}><option>Salarié</option><option>Stagiaire</option><option>Prestataire</option></select></div>
      {!stagiaire && <div><label className="label">Contrat</label><select className="input" value={f.type_contrat} onChange={set('type_contrat')}><option>CDI</option><option>CDD</option><option>Prestation</option></select></div>}
      {stagiaire && <div><label className="label">Établissement</label><input className="input" value={f.etablissement ?? ''} onChange={set('etablissement')} /></div>}
      <div><label className="label">Branche</label><select className="input" value={f.branche} onChange={set('branche')}>{BRANCH_KEYS.map((b) => <option key={b} value={b}>{BRANCHES[b].label}</option>)}</select></div>
      <div><label className="label">Fonction / poste</label><input required className="input" value={f.fonction ?? ''} onChange={set('fonction')} /></div>
      <div><label className="label">Date d'entrée</label><input required type="date" className="input" value={f.date_entree} onChange={set('date_entree')} /></div>
      <div><label className="label">Date de fin prévue</label><input type="date" className="input" value={f.date_fin ?? ''} onChange={set('date_fin')} /></div>
      <div><label className="label">{stagiaire ? 'Tuteur' : 'Responsable direct'}</label>
        <select className="input" value={f.encadreur_id ?? ''} onChange={set('encadreur_id')}>
          <option value="">—</option>
          {personnes.filter((p) => p.statut === 'Salarié').map((p) => <option key={p.id} value={p.id}>{p.prenom} {p.nom}</option>)}
        </select>
      </div>
      {user?.role === 'DRH' && <div><label className="label">{stagiaire ? 'Gratification (FCFA)' : 'Salaire brut (FCFA)'}</label><input type="number" className="input" value={f.salaire ?? ''} onChange={set('salaire')} /></div>}
      <p className="text-xs text-slate-500 sm:col-span-2">La référence <b>STYFER-RH-DIP-xxxx</b>, la check-list des pièces et les échéances sont créées automatiquement.</p>
      <div className="flex justify-end sm:col-span-2"><Button disabled={busy}>{busy ? 'Création…' : 'Ouvrir le dossier'}</Button></div>
    </form>
  );
}
