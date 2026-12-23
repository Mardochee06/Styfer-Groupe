/** STYFER Service (devis instantané), Online (formules), Finance (simulateur de prêt) et espace annonceurs. */
import clsx from 'clsx';
import { BadgeCheck, CalendarClock, Check, FileText, Globe, IdCard, Megaphone, Minus, Moon, Plus, RefreshCcw, Smartphone, Sun, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '../components/ui';
import { C } from '../lib/theme';
import { NOMS_PRESTATIONS, fcfa, simulerPret } from './data';
import { media, useReglages, useVitrine } from './vitrine';
import { DemandePret } from './Pret';
import { ChampsContact, Envoyer, NoteAgence, Titre, WhatsAppButton, signature, useContact } from './ui';

function Choix<T extends string>({ valeurs, valeur, onChange, cols = 2 }: { valeurs: [T, React.ReactNode][]; valeur: T; onChange: (v: T) => void; cols?: number }) {
  return (
    <div className={clsx('grid gap-2', cols === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
      {valeurs.map(([v, l]) => <button key={v} onClick={() => onChange(v)} className={clsx('rounded-xl border px-3 py-2.5 text-sm font-medium transition', valeur === v ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>{l}</button>)}
    </div>
  );
}
function Compteur({ valeur, onChange, min = 1, max = 20 }: { valeur: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <div className="flex items-center gap-3">
      <button onClick={() => onChange(Math.max(min, valeur - 1))} className="grid h-10 w-10 place-items-center rounded-full border border-white/10 text-white"><Minus className="h-4 w-4" /></button>
      <span className="w-8 text-center font-display text-xl font-bold text-white">{valeur}</span>
      <button onClick={() => onChange(Math.min(max, valeur + 1))} className="grid h-10 w-10 place-items-center rounded-full border border-white/10 text-white"><Plus className="h-4 w-4" /></button>
    </div>
  );
}

// ---------- STYFER Service ----------
const PERIODES = { jour: 'Jour', semaine: 'Semaine', mois: 'Mois' } as const;
export function Service() {
  const c = useContact();
  const { site } = useReglages();
  const { vitrine } = useVitrine();
  const PRESTATIONS = { SECURITE: { ...NOMS_PRESTATIONS.SECURITE, tarifs: site.prestations.SECURITE }, MENAGE: { ...NOMS_PRESTATIONS.MENAGE, tarifs: site.prestations.MENAGE } };
  const [f, setF] = useState<{ type: 'SECURITE' | 'MENAGE'; horaire: 'JOUR' | 'NUIT'; nombre: number; periode: keyof typeof PERIODES; duree: number; debut: string }>({ type: 'SECURITE', horaire: 'JOUR', nombre: 1, periode: 'mois', duree: 1, debut: '' });
  const [profilId, setProfilId] = useState<string | null>(null);
  const agents = (vitrine?.agents ?? []).filter((a) => a.metier === f.type);
  const profil = agents.find((a) => a.id === profilId) ?? null;
  const p = PRESTATIONS[f.type];
  const tarifs = (p.tarifs as Record<string, Record<string, number>>)[f.type === 'MENAGE' ? 'JOUR' : f.horaire];
  const total = tarifs[f.periode] * f.nombre * f.duree;
  const unite = f.periode === 'jour' ? 'jour' : f.periode === 'semaine' ? 'semaine' : 'mois';
  const msg = `Bonjour STYFER Service, je souhaite ${f.nombre} ${p.nom.toLowerCase()}${f.nombre > 1 ? 's' : ''}${f.type === 'SECURITE' ? ` (${f.horaire === 'NUIT' ? 'de nuit' : 'de jour'})` : ''}${profil ? `\nProfil souhaité : ${profil.titre}` : ''}.\nDurée : ${f.duree} ${unite}${f.duree > 1 && unite !== 'mois' ? 's' : ''} · à partir du ${f.debut ? f.debut.split('-').reverse().join('/') : 'jour qui vous convient'}\nDevis estimé : ${fcfa(total)}${signature(c.contact)}`;
  return (
    <div>
      <Titre surtitre="STYFER Service" titre="Sécurité et ménage, sans souci">Du personnel vérifié, formé et encadré par STYFER, à la journée, à la semaine ou au mois.</Titre>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-3">
          {(Object.keys(PRESTATIONS) as ('SECURITE' | 'MENAGE')[]).map((k) => {
            const imgSrc = site.photos?.[k] ? media(site.photos[k]) : (k === 'SECURITE' ? '/client/securite.jpg' : '/client/menage.jpg');
            return (
              <button key={k} onClick={() => { setF({ ...f, type: k }); setProfilId(null); }} className={clsx('glass flex w-full items-center gap-4 !p-4 text-left transition', f.type === k && 'ring-2 ring-accent-400/50')}>
                <img src={imgSrc} alt="" className="h-20 w-20 shrink-0 rounded-2xl object-cover" />
                <div className="min-w-0">
                  <div className="font-display text-lg font-semibold text-white">{PRESTATIONS[k].nom}</div>
                  <div className="text-sm text-slate-400">{PRESTATIONS[k].detail}</div>
                  <div className="mt-1 text-sm font-semibold text-white">dès {fcfa(Object.values(PRESTATIONS[k].tarifs)[0].jour)} / jour</div>
                </div>
              </button>
            );
          })}
          <div className="glass !p-5">
            <div className="mb-3 flex items-center gap-2 font-semibold text-white"><BadgeCheck className="h-5 w-5" style={{ color: C.branche('SERVICE') }} />Vérifié STYFER</div>
            <ul className="space-y-2 text-sm text-slate-300">
              {['Identité, casier judiciaire et références contrôlés', 'Formés aux consignes STYFER et en tenue', 'Encadrés par une coordinatrice joignable', 'Remplacés sous 24 h en cas d’absence'].map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-400" />{t}</li>)}
            </ul>
          </div>
        </div>
        <div className="glass space-y-4 !p-5">
          <div className="font-display text-lg font-semibold text-white">Devis instantané</div>
          {profil && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-accent-400/40 bg-accent-400/10 px-3.5 py-2 text-xs text-white">
              <span>Profil sélectionné : <strong>{profil.titre}</strong></span>
              <button type="button" onClick={() => setProfilId(null)} className="text-slate-300 underline hover:text-white">Retirer</button>
            </div>
          )}
          {f.type === 'SECURITE' && <Choix valeur={f.horaire} onChange={(horaire) => setF({ ...f, horaire })} valeurs={[['JOUR', <span className="flex items-center justify-center gap-1.5"><Sun className="h-4 w-4" />Jour</span>], ['NUIT', <span className="flex items-center justify-center gap-1.5"><Moon className="h-4 w-4" />Nuit</span>]]} />}
          <div className="flex items-center justify-between gap-3"><span className="text-sm text-slate-300">Nombre de personnes</span><Compteur valeur={f.nombre} onChange={(nombre) => setF({ ...f, nombre })} max={10} /></div>
          <Choix cols={3} valeur={f.periode} onChange={(periode) => setF({ ...f, periode, duree: 1 })} valeurs={Object.entries(PERIODES) as [keyof typeof PERIODES, string][]} />
          <div className="flex items-center justify-between gap-3"><span className="text-sm text-slate-300">Durée ({unite}{f.duree > 1 && unite !== 'mois' ? 's' : ''})</span><Compteur valeur={f.duree} onChange={(duree) => setF({ ...f, duree })} max={f.periode === 'jour' ? 30 : 12} /></div>
          <div><label className="label">À partir du</label><input type="date" className="input" value={f.debut} onChange={(e) => setF({ ...f, debut: e.target.value })} /></div>
          <div className="flex items-baseline justify-between rounded-2xl border border-white/10 p-4"><span className="text-sm text-slate-400">Devis estimé</span><span className="font-display text-2xl font-bold text-white">{fcfa(total)}</span></div>
          {f.periode === 'mois' && <p className="flex items-center gap-1.5 text-xs text-slate-400"><RefreshCcw className="h-3.5 w-3.5" />Contrat mensuel renouvelable, sans engagement au-delà.</p>}
          <ChampsContact {...c} />
          <Envoyer c={c} message={msg} demande={{ branche: 'SERVICE', type: 'DEVIS', objet: `${f.nombre} ${p.nom.toLowerCase()}${f.nombre > 1 ? 's' : ''}${f.type === 'SECURITE' ? (f.horaire === 'NUIT' ? ' de nuit' : ' de jour') : ''}${profil ? ` (${profil.titre})` : ''} · ${f.duree} ${unite}${f.duree > 1 && unite !== 'mois' ? 's' : ''}`, montant_estime: total, date_souhaitee: f.debut || null }}>Commander</Envoyer>
          <NoteAgence>Le contrat de prestation est signé en agence avant la première intervention.</NoteAgence>
        </div>
      </div>

      {agents.length > 0 && (
        <section className="mt-8">
          <div className="mb-3 flex items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Nos profils vérifiés · {f.type === 'SECURITE' ? 'Sécurité' : 'Ménage'}</h2>
              <p className="text-xs text-slate-400">Touchez un profil pour le présélectionner dans votre demande.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {agents.map((a) => {
              const choisi = profilId === a.id;
              return (
                <div key={a.id} className={clsx('glass flex flex-col overflow-hidden !p-0 transition', choisi && 'ring-2 ring-accent-400/60')}>
                  <div className="relative h-56 overflow-hidden bg-black/20">
                    <img src={media(a.photo)} alt={a.titre} loading="lazy" className="h-full w-full object-cover" />
                    <span className="on-photo absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold backdrop-blur">
                      <BadgeCheck className="h-3.5 w-3.5" style={{ color: C.branche('SERVICE') }} />Vérifié STYFER
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="font-display text-lg font-semibold text-white">{a.titre}</div>
                      {a.experience && <span className="shrink-0 text-xs text-slate-400">{a.experience}</span>}
                    </div>
                    <p className="mt-1.5 flex-1 text-sm text-slate-300">{a.presentation}</p>
                    {a.atouts && a.atouts.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {a.atouts.map((at) => <span key={at} className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-slate-300">{at}</span>)}
                      </div>
                    )}
                    <button type="button" onClick={() => setProfilId(choisi ? null : a.id)}
                      className={clsx('mt-4 w-full rounded-full py-2.5 text-sm font-semibold transition', choisi ? 'bg-accent-500 text-on-accent' : 'border border-white/15 text-white hover:bg-white/5')}>
                      {choisi ? 'Profil sélectionné ✓' : 'Choisir ce profil'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

// ---------- STYFER Online ----------
export function Online() {
  const c = useContact();
  const { site } = useReglages();
  const RESEAUX = site.reseaux; const WEB = site.web;
  const [reseau, setReseau] = useState(0);
  const [commande, setCommande] = useState<{ quoi: string; prix: number } | null>(null);
  const [compte, setCompte] = useState('');
  const r = RESEAUX[Math.min(reseau, RESEAUX.length - 1)];
  return (
    <div>
      <Titre surtitre="STYFER Online" titre="Votre visibilité, notre métier">Abonnés et mentions sur les réseaux, sites internet et applications : on s'occupe de tout.</Titre>
      <section className="glass !p-5">
        <div className="mb-3 font-display text-lg font-semibold text-white">Réseaux sociaux</div>
        <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
          {RESEAUX.map((x, i) => <button key={x.reseau} onClick={() => setReseau(i)} className={clsx('shrink-0 rounded-full border px-4 py-2 text-sm font-medium transition', reseau === i ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>{x.reseau}</button>)}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {r.offres.map(([quoi, prix]) => (
            <button key={quoi} onClick={() => setCommande({ quoi: `${quoi} ${r.reseau}`, prix })} className="flex items-center justify-between rounded-2xl border border-white/10 p-4 text-left transition hover:bg-white/5">
              <div><div className="font-medium text-white">{quoi}</div><div className="text-xs text-slate-400">{r.reseau} · livraison progressive</div></div>
              <div className="font-display text-lg font-bold text-white">{fcfa(prix)}</div>
            </button>
          ))}
        </div>
      </section>
      <section className="mt-5">
        <div className="mb-3 font-display text-lg font-semibold text-white">Sites et applications</div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {WEB.map((w, i) => {
            const I = [Globe, Wallet, Smartphone, Megaphone][i % 4];
            return (
              <div key={w.titre} className="glass flex flex-col !p-5">
                <I className="h-6 w-6" style={{ color: C.branche('ONLINE') }} />
                <div className="mt-3 font-semibold text-white">{w.titre}</div>
                <p className="mt-1 flex-1 text-sm text-slate-400">{w.detail}</p>
                <div className="mt-3 text-sm text-slate-400">dès <span className="font-display text-lg font-bold text-white">{fcfa(w.prix)}</span> · {w.delai}</div>
                <WhatsAppButton variant="ghost" className="mt-3" message={`Bonjour STYFER Online, je souhaite un devis pour : ${w.titre}.${signature(c.contact)}`}>Demander un devis</WhatsAppButton>
              </div>
            );
          })}
        </div>
      </section>
      {commande && (
        <Modal open onClose={() => setCommande(null)} title={commande.quoi}>
          <div className="space-y-3">
            <div className="flex items-baseline justify-between rounded-2xl border border-white/10 p-4"><span className="text-sm text-slate-400">Prix</span><span className="font-display text-2xl font-bold text-white">{fcfa(commande.prix)}</span></div>
            <div><label className="label">Votre compte ou lien</label><input className="input" placeholder="@moncompte ou lien de la page" value={compte} onChange={(e) => setCompte(e.target.value)} /></div>
            <ChampsContact {...c} />
            <Envoyer c={c} disabled={!compte.trim()} message={`Bonjour STYFER Online, je commande : ${commande.quoi} (${fcfa(commande.prix)}).
Compte : ${compte}${signature(c.contact)}`} demande={{ branche: 'ONLINE', type: 'COMMANDE', objet: `${commande.quoi} · ${compte.trim()}`, montant_estime: commande.prix }}>Commander</Envoyer>
            <p className="text-center text-xs text-slate-500">Une fois la commande confirmée, payez par MTN MoMo ou Airtel Money depuis Mon espace.</p>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------- STYFER Finance ----------
export function Finance() {
  const [demande, setDemande] = useState(false);
  const { pret: PRET } = useReglages();
  const [choixMontant, setMontant] = useState(2000000);
  const [choixDuree, setDuree] = useState(12);
  // Valeurs ramenées dans les conditions en vigueur (réglées par le DG Finances)
  const montant = Math.min(PRET.max, Math.max(PRET.min, choixMontant));
  const duree = PRET.durees.includes(choixDuree) ? choixDuree : PRET.durees[Math.floor((PRET.durees.length - 1) / 2)];
  const s = simulerPret(montant, duree, PRET);
  return (
    <div>
      <Titre surtitre="STYFER Finance" titre="Financez votre projet">De {fcfa(PRET.min)} à {fcfa(PRET.max)}, remboursables en mensualités fixes.</Titre>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.1fr_1fr]">
        <div className="glass space-y-6 !p-5 md:!p-6">
          <div>
            <div className="flex items-baseline justify-between"><span className="text-sm text-slate-400">Montant</span><span className="font-display text-2xl font-bold text-white">{fcfa(montant)}</span></div>
            <input type="range" min={PRET.min} max={PRET.max} step={PRET.pas} value={montant} onChange={(e) => setMontant(Number(e.target.value))} className="mt-3 w-full accent-[var(--color-accent-500)]" />
            <div className="flex justify-between text-xs text-slate-500"><span>{fcfa(PRET.min)}</span><span>{fcfa(PRET.max)}</span></div>
          </div>
          <div>
            <div className="mb-2 text-sm text-slate-400">Durée de remboursement</div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {PRET.durees.map((d) => <button key={d} onClick={() => setDuree(d)} className={clsx('rounded-xl border py-2.5 text-sm font-medium transition', duree === d ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400 hover:text-white')}>{d} mois</button>)}
            </div>
          </div>
          <div className="rounded-2xl border border-accent-400/30 p-5 text-center">
            <div className="text-sm text-slate-400">Votre mensualité estimée</div>
            <div className="mt-1 font-display text-4xl font-bold text-white">{fcfa(s.mensualite)}</div>
            <div className="text-xs text-slate-500">pendant {duree} mois</div>
          </div>
          <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
            {[['Intérêts', s.interets], ['Coût total', s.total], ['Frais de dossier', s.frais]].map(([l, v]) => (
              <div key={l as string} className="rounded-xl border border-white/10 p-3"><dt className="text-xs text-slate-500">{l}</dt><dd className="font-semibold text-white">{fcfa(v as number)}</dd></div>
            ))}
          </dl>
          <p className="text-xs text-slate-500">Simulation indicative au taux de {(PRET.tauxMensuel * 100).toLocaleString('fr-FR')} % par mois, sous réserve d'étude du dossier. Le taux et les conditions définitifs figurent au contrat.</p>
        </div>
        <div className="space-y-4">
          <div className="glass !p-5">
            <div className="mb-3 font-display text-lg font-semibold text-white">Comment ça marche</div>
            <ol className="space-y-3">
              {[[CalendarClock, 'Simulez et faites votre demande', 'Ici, en trois minutes.'], [FileText, 'Constituez votre dossier', 'Un conseiller étudie votre projet et votre capacité de remboursement.'], [IdCard, 'Signez en agence', 'Contrat remis et expliqué, signature en face à face.'], [Wallet, 'Recevez les fonds', 'Décaissement en agence, puis remboursement par mensualités.']].map(([I, t, d], i) => (
                <li key={t as string} className="flex gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/10 text-sm font-bold text-white">{i + 1}</span>
                  <div><div className="flex items-center gap-1.5 font-medium text-white">{(() => { const Ic = I as typeof Wallet; return <Ic className="h-4 w-4" style={{ color: C.branche('FINANCE') }} />; })()}{t as string}</div><div className="text-sm text-slate-400">{d as string}</div></div>
                </li>
              ))}
            </ol>
          </div>
          <div className="glass !p-5">
            <div className="mb-2 font-semibold text-white">Pièces à apporter</div>
            <ul className="space-y-1.5 text-sm text-slate-300">{['Pièce d’identité en cours de validité', 'Justificatif de domicile', 'Justificatif de revenus (bulletins, relevés, activité)', 'Description du projet à financer'].map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-400" />{t}</li>)}</ul>
          </div>
          <div className="glass space-y-3 !p-5">
            <button onClick={() => setDemande(true)} className="flex w-full items-center justify-center gap-2 rounded-full bg-accent-500 px-5 py-3 text-sm font-semibold text-on-accent transition hover:bg-accent-600 active:scale-[.97]"><FileText className="h-4 w-4" />Faire ma demande de prêt</button>
            <NoteAgence>La signature du contrat et le décaissement se font uniquement en agence.</NoteAgence>
          </div>
        </div>
      </div>
      {demande && <DemandePret montant={montant} duree={duree} onClose={() => setDemande(false)} />}
    </div>
  );
}

// ---------- Annonceurs ----------
export function Annonceurs() {
  const c = useContact();
  const { site } = useReglages();
  return (
    <div>
      <Titre surtitre="Publicité" titre="Diffusez votre affiche chez STYFER">Concerts, showcases, lancements, promotions : votre affiche en tête de l'application, vue par nos clients.</Titre>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {site.annonces.map(({ duree: d, prix: p, detail: t }) => (
          <div key={d as string} className="glass !p-5">
            <div className="text-sm text-slate-400">{d as string}</div>
            <div className="mt-1 font-display text-2xl font-bold text-white">{fcfa(p as number)}</div>
            <p className="mt-1 text-sm text-slate-400">{t as string}</p>
          </div>
        ))}
      </div>
      <div className="glass mt-5 space-y-3 !p-5">
        <ul className="space-y-1.5 text-sm text-slate-300">{['Envoyez votre visuel (format vertical ou carré) et vos dates', 'Nous préparons l’affiche et vous l’envoyons pour validation', 'Diffusion en tête de l’accueil, avec un bouton vers vos réservations'].map((t) => <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-accent-400" />{t}</li>)}</ul>
        <ChampsContact {...c} />
        <Envoyer c={c} message={`Bonjour STYFER, je souhaite diffuser une affiche publicitaire dans votre application.${signature(c.contact)}`} demande={{ branche: 'ONLINE', type: 'DEVIS', objet: 'Diffusion d’une affiche publicitaire' }}>Diffuser ma pub</Envoyer>
      </div>
    </div>
  );
}
