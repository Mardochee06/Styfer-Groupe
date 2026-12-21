/**
 * Tableau de bord par branche : vue d'ensemble comparée, puis détail d'une branche
 * (personnel et présence, activité clients, publications de la vitrine, prêts pour STYFER Finance).
 */
import clsx from 'clsx';
import { AlertTriangle, ArrowRight, BriefcaseBusiness, FolderOpen, Fuel, Handshake, Landmark, LayoutGrid, Megaphone, UserRoundX, Users } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link, useSearchParams } from 'react-router-dom';
import { Card, CardTitle, Empty, Loader, PageHeader } from '../components/ui';
import { fmtFCFA } from '../lib/constants';
import { C } from '../lib/theme';
import { useApi } from '../lib/useApi';
import { chartTooltip } from '../components/ui';

type RH = { effectif: number; parStatut: Record<string, number>; masseSalariale: number | null; tauxPresence: number | null; retards30: number; absences30: number;
  aujourdhui: Record<string, number>; absencesAttente: number; postesOuverts: number; dossiersIncomplets: number; serie: { semaine: string; taux: number }[] };
type Clients = { total: number; recentes: number; parStatut: Record<string, number>; parType: Record<string, number>; montantConfirme: number; publications: { genre: string; enLigne: number; total: number } | null };
type Finance = { parStatut: Record<string, { n: number; montant: number }>; capital_restant: number; interets_attendus: number; encaisse_mois: number; attendu_mois: number; retards: number; montant_retard: number };
type EnergieBr = { actives: number; nouvelles: number; livrees_mois: number; litres_mois: number; ca_mois: number; stock_bas: number; carburants: { code: string; nom: string; prix_litre: number; stock_litres: number; seuil_alerte: number }[] };
type B = { branche: string; rh: RH | null; clients: Clients | null; finance: Finance | null; energie: EnergieBr | null };

const NOMS: Record<string, string> = { IMMOBILIER: 'Immobilier', AUTO: 'Auto', ENERGIE: 'Énergie', SERVICE: 'Service', ONLINE: 'Online', FINANCE: 'Finance', DIRECTION: 'Direction' };
const TYPES: Record<string, string> = { VISITE: 'Visites', RESERVATION: 'Réservations', LOCATION: 'Locations', ESSAI: 'Essais', DEVIS: 'Devis', COMMANDE: 'Commandes', RENDEZ_VOUS: 'Rendez-vous' };
const PUB: Record<string, string> = { BIEN: 'Biens publiés', VEHICULE: 'Véhicules publiés', AFFICHE: 'Affiches publiées' };
const virgule = (n: number) => n.toLocaleString('fr-FR');
const court = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const ouvertes = (c: Clients) => (c.parStatut.NOUVELLE ?? 0) + (c.parStatut.EN_COURS ?? 0);

function Kpi({ label, value, sub, icon: Icon, alerte, to }: { label: string; value: string | number; sub?: string; icon: typeof Users; alerte?: boolean; to?: string }) {
  const corps = (
    <>
      <div className="flex items-center gap-2 text-xs text-slate-400"><Icon className="h-4 w-4" style={{ color: alerte ? C.amber : C.accent }} />{label}</div>
      <div className="mt-1 font-display text-2xl font-bold text-white">{value}</div>
      {sub && <div className="truncate text-xs text-slate-500">{sub}</div>}
    </>
  );
  return to ? <Link to={to} className="glass block !p-4 transition hover:bg-white/[.04]">{corps}</Link> : <div className="glass !p-4">{corps}</div>;
}

export default function Branches() {
  const { data } = useApi<{ today: string; branches: B[] }>('/branches');
  const [params, setParams] = useSearchParams();
  if (!data) return <Loader />;
  const sel = params.get('b') ?? 'ENSEMBLE';
  const b = data.branches.find((x) => x.branche === sel);
  const choisir = (k: string) => setParams(k === 'ENSEMBLE' ? {} : { b: k }, { replace: true });
  return (
    <div>
      <PageHeader title="Branches" subtitle="Personnel, présence, activité clients et finances de chaque branche" />
      <div className="-mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1">
        <button onClick={() => choisir('ENSEMBLE')} className={clsx('flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-sm transition', sel === 'ENSEMBLE' ? 'border-accent-400/50 bg-accent-400/10 text-white' : 'border-white/10 text-slate-400')}><LayoutGrid className="h-4 w-4" />Vue d'ensemble</button>
        {data.branches.map((x) => (
          <button key={x.branche} onClick={() => choisir(x.branche)} className={clsx('flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-sm transition', sel === x.branche ? 'border-white/25 bg-white/5 text-white' : 'border-white/10 text-slate-400')}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: C.branche(x.branche) }} />{NOMS[x.branche]}
          </button>
        ))}
      </div>
      {b ? <Detail b={b} /> : <Ensemble branches={data.branches} choisir={choisir} />}
    </div>
  );
}

function Ensemble({ branches, choisir }: { branches: B[]; choisir: (k: string) => void }) {
  const rh = branches.filter((x) => x.rh);
  const presence = rh.filter((x) => x.rh!.tauxPresence != null).map((x) => ({ k: x.branche, nom: NOMS[x.branche], taux: x.rh!.tauxPresence! }));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {branches.map((x) => {
          const alerte = (x.rh && (x.rh.absencesAttente || x.rh.dossiersIncomplets)) || (x.clients && ouvertes(x.clients)) || (x.finance && x.finance.retards) || (x.energie && (x.energie.nouvelles || x.energie.stock_bas));
          return (
            <button key={x.branche} onClick={() => choisir(x.branche)} className="glass relative overflow-hidden !p-4 text-left transition hover:bg-white/[.04]">
              <span className="absolute inset-x-0 top-0 h-1" style={{ background: C.branche(x.branche) }} />
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-semibold text-white">{NOMS[x.branche]}</span>
                {alerte ? <AlertTriangle className="h-4 w-4" style={{ color: C.amber }} /> : null}
              </div>
              {x.rh && <div className="mt-2 text-sm text-slate-300"><span className="font-display text-2xl font-bold text-white">{x.rh.effectif}</span> personnes</div>}
              {x.rh && <div className="text-xs text-slate-400">Présence {x.rh.tauxPresence != null ? `${virgule(x.rh.tauxPresence)} %` : '—'} · {x.rh.postesOuverts} poste{x.rh.postesOuverts > 1 ? 's' : ''} ouvert{x.rh.postesOuverts > 1 ? 's' : ''}</div>}
              {!x.rh && x.finance && <div className="mt-2 text-sm text-slate-300"><span className="font-display text-2xl font-bold text-white">{x.finance.parStatut.EN_COURS?.n ?? 0}</span> prêt{(x.finance.parStatut.EN_COURS?.n ?? 0) > 1 ? 's' : ''} en cours</div>}
              {!x.rh && !x.finance && x.clients && <div className="mt-2 text-sm text-slate-300"><span className="font-display text-2xl font-bold text-white">{x.clients.total}</span> demande{x.clients.total > 1 ? 's' : ''} clients</div>}
              {x.clients && <div className="text-xs text-slate-400">{x.clients.recentes} demande{x.clients.recentes > 1 ? 's' : ''} clients sur 30 jours</div>}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle icon={<Users className="h-4 w-4" />}>Effectif par branche</CardTitle>
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={rh.map((x) => ({ k: x.branche, nom: NOMS[x.branche], salaries: x.rh!.parStatut['Salarié'] ?? 0, stagiaires: x.rh!.parStatut.Stagiaire ?? 0, autres: x.rh!.effectif - (x.rh!.parStatut['Salarié'] ?? 0) - (x.rh!.parStatut.Stagiaire ?? 0) }))} margin={{ left: -24, right: 8, top: 8 }}>
                <CartesianGrid stroke={C.grid} vertical={false} />
                <XAxis dataKey="nom" tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} interval={0} />
                <YAxis allowDecimals={false} tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...chartTooltip} cursor={{ fill: 'rgba(255,255,255,.04)' }} formatter={(v: any, n: any) => [v, n === 'salaries' ? 'Salariés' : n === 'stagiaires' ? 'Stagiaires' : 'Autres']} />
                <Bar dataKey="salaries" stackId="e" maxBarSize={36}>{rh.map((x) => <Cell key={x.branche} fill={C.branche(x.branche)} />)}</Bar>
                <Bar dataKey="stagiaires" stackId="e" maxBarSize={36} radius={[4, 4, 0, 0]}>{rh.map((x) => <Cell key={x.branche} fill={C.branche(x.branche)} fillOpacity={0.45} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-slate-500">Couleur pleine : salariés · couleur claire : stagiaires</p>
        </Card>
        <Card>
          <CardTitle icon={<UserRoundX className="h-4 w-4" />}>Présence sur 30 jours</CardTitle>
          {presence.length ? (
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={presence} layout="vertical" margin={{ left: 4, right: 56 }}>
                  <CartesianGrid stroke={C.grid} horizontal={false} />
                  <XAxis type="number" domain={[80, 100]} tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
                  <YAxis type="category" dataKey="nom" width={72} tick={{ get fill() { return C.soft; }, fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip {...chartTooltip} cursor={{ fill: 'rgba(255,255,255,.04)' }} formatter={(v: any) => [`${virgule(v)} %`, 'Présence']} />
                  <Bar dataKey="taux" barSize={16} radius={[0, 4, 4, 0]} label={{ position: 'right', get fill() { return C.light; }, fontSize: 12, formatter: (v: any) => `${virgule(v)} %` }}>
                    {presence.map((x) => <Cell key={x.k} fill={x.taux < 95 ? C.amber : C.branche(x.k)} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty>Pas encore de pointage.</Empty>}
        </Card>
      </div>
      <Card>
        <CardTitle icon={<LayoutGrid className="h-4 w-4" />}>Comparatif</CardTitle>
        <div className="-mx-5 overflow-x-auto px-5 md:-mx-6 md:px-6">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="text-left text-xs text-slate-500">{['Branche', 'Effectif', 'Présence', 'Retards 30 j', 'Postes ouverts', 'Demandes clients', 'Montants confirmés'].map((h) => <th key={h} className="pb-2 pr-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-white/5">
              {branches.map((x) => (
                <tr key={x.branche} onClick={() => choisir(x.branche)} className="cursor-pointer text-slate-300 hover:bg-white/[.03]">
                  <td className="py-2 pr-3"><span className="flex items-center gap-2 font-medium text-white"><span className="h-2.5 w-2.5 rounded-full" style={{ background: C.branche(x.branche) }} />{NOMS[x.branche]}</span></td>
                  <td className="pr-3">{x.rh?.effectif ?? '—'}</td>
                  <td className="pr-3">{x.rh?.tauxPresence != null ? `${virgule(x.rh.tauxPresence)} %` : '—'}</td>
                  <td className="pr-3">{x.rh ? x.rh.retards30 : '—'}</td>
                  <td className="pr-3">{x.rh ? x.rh.postesOuverts : '—'}</td>
                  <td className="pr-3">{x.clients ? x.clients.total : '—'}</td>
                  <td className="whitespace-nowrap">{x.clients ? fmtFCFA(x.clients.montantConfirme) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Detail({ b }: { b: B }) {
  const couleur = C.branche(b.branche);
  const { rh, clients, finance } = b;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="h-10 w-1.5 rounded-full" style={{ background: couleur }} />
        <div><div className="font-display text-2xl font-bold text-white">STYFER {NOMS[b.branche]}</div><div className="text-sm text-slate-400">{[rh && 'Personnel et présence', clients && 'Activité clients', finance && 'Portefeuille de prêts'].filter(Boolean).join(' · ')}</div></div>
      </div>

      {rh && <>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi icon={Users} label="Effectif" value={rh.effectif} sub={Object.entries(rh.parStatut).map(([k, n]) => `${n} ${k.toLowerCase()}${n > 1 ? 's' : ''}`).join(' · ')} to={`/personnel?branche=${b.branche}`} />
          <Kpi icon={UserRoundX} label="Présence 30 jours" value={rh.tauxPresence != null ? `${virgule(rh.tauxPresence)} %` : '—'} sub={`${rh.retards30} retards · ${rh.absences30} absences`} alerte={(rh.tauxPresence ?? 100) < 95} to="/pointage" />
          <Kpi icon={BriefcaseBusiness} label="Postes ouverts" value={rh.postesOuverts} sub="recrutement en cours" to="/recrutement" />
          {rh.masseSalariale != null
            ? <Kpi icon={Landmark} label="Masse salariale / mois" value={fmtFCFA(rh.masseSalariale)} sub="salariés, brut" />
            : <Kpi icon={FolderOpen} label="Dossiers incomplets" value={rh.dossiersIncomplets} alerte={rh.dossiersIncomplets > 0} to="/personnel" />}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
          <Card>
            <CardTitle icon={<UserRoundX className="h-4 w-4" />}>Présence par semaine</CardTitle>
            {rh.serie.length ? (
              <div className="h-48">
                <ResponsiveContainer>
                  <AreaChart data={rh.serie} margin={{ left: -20, right: 8, top: 8 }}>
                    <defs><linearGradient id={`g-${b.branche}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={couleur} stopOpacity={0.35} /><stop offset="100%" stopColor={couleur} stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid stroke={C.grid} vertical={false} />
                    <XAxis dataKey="semaine" tickFormatter={court} tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[(min: number) => Math.max(0, Math.floor(min - 5)), 100]} tick={{ get fill() { return C.tick; }, fontSize: 11 }} axisLine={false} tickLine={false} unit="%" />
                    <Tooltip {...chartTooltip} labelFormatter={(l) => `Semaine du ${court(String(l))}`} formatter={(v: any) => [`${virgule(v)} %`, 'Présence']} />
                    <Area type="monotone" dataKey="taux" stroke={couleur} strokeWidth={2} fill={`url(#g-${b.branche})`} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : <Empty>Pas encore de pointage.</Empty>}
          </Card>
          <Card>
            <CardTitle icon={<AlertTriangle className="h-4 w-4" />}>Aujourd'hui et à suivre</CardTitle>
            <ul className="space-y-2 text-sm">
              {([['Présents', (rh.aujourdhui.PRESENT ?? 0) + (rh.aujourdhui.RETARD ?? 0), C.green], ['dont en retard', rh.aujourdhui.RETARD ?? 0, C.amber], ['Absents', rh.aujourdhui.ABSENT ?? 0, C.red], ['En congé', rh.aujourdhui.CONGE ?? 0, C.blue]] as [string, number, string][]).map(([l, n, c]) => (
                <li key={l} className="flex items-center justify-between"><span className="flex items-center gap-2 text-slate-300"><span className="h-2 w-2 rounded-full" style={{ background: c }} />{l}</span><span className="font-semibold text-white">{n}</span></li>
              ))}
              <li className="border-t border-white/10 pt-2"><Link to="/absences" className="flex items-center justify-between text-slate-300 hover:text-white"><span>Absences en attente de décision</span><span className="font-semibold" style={{ color: rh.absencesAttente ? C.amber : undefined }}>{rh.absencesAttente}</span></Link></li>
              <li><Link to={`/personnel?branche=${b.branche}`} className="flex items-center justify-between text-slate-300 hover:text-white"><span>Dossiers incomplets</span><span className="font-semibold" style={{ color: rh.dossiersIncomplets ? C.amber : undefined }}>{rh.dossiersIncomplets}</span></Link></li>
            </ul>
          </Card>
        </div>
      </>}

      {clients && (
        <Card>
          <CardTitle icon={<Handshake className="h-4 w-4" />} action={<Link to="/clients" className="flex items-center gap-1 text-xs text-slate-400 hover:text-white">Demandes <ArrowRight className="h-3.5 w-3.5" /></Link>}>Activité clients</CardTitle>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {([['Demandes reçues', clients.total, `${clients.recentes} sur 30 jours`], ['À traiter', ouvertes(clients), 'nouvelles ou en cours'], ['Confirmées', (clients.parStatut.CONFIRMEE ?? 0) + (clients.parStatut.TERMINEE ?? 0), `${clients.parStatut.ANNULEE ?? 0} annulée(s)`], ['Montants confirmés', fmtFCFA(clients.montantConfirme), 'rendez-vous fixés']] as [string, string | number, string][]).map(([l, v, s]) => (
              <div key={l} className="rounded-2xl border border-white/10 p-3"><div className="text-xs text-slate-400">{l}</div><div className="mt-0.5 font-display text-xl font-bold text-white">{v}</div><div className="text-xs text-slate-500">{s}</div></div>
            ))}
          </div>
          {Object.keys(clients.parType).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">{Object.entries(clients.parType).map(([k, n]) => <span key={k} className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">{TYPES[k] ?? k} · <span className="font-semibold text-white">{n}</span></span>)}</div>
          )}
          {clients.total === 0 && <p className="mt-3 text-sm text-slate-500">Aucune demande client pour l'instant : elles arrivent depuis la vitrine.</p>}
          {clients.publications && (
            <Link to="/publications" className="mt-3 flex items-center gap-2 rounded-2xl border border-white/10 p-3 text-sm text-slate-300 hover:text-white">
              <Megaphone className="h-4 w-4 shrink-0 text-accent-400" /><span className="min-w-0 flex-1">{PUB[clients.publications.genre]} sur la vitrine</span><span className="shrink-0"><span className="font-semibold text-white">{clients.publications.enLigne}</span> / {clients.publications.total} en ligne</span><ArrowRight className="h-4 w-4 shrink-0" />
            </Link>
          )}
        </Card>
      )}

      {finance && (
        <Card>
          <CardTitle icon={<Landmark className="h-4 w-4" />} action={<Link to="/prets" className="flex items-center gap-1 text-xs text-slate-400 hover:text-white">Prêts <ArrowRight className="h-3.5 w-3.5" /></Link>}>Portefeuille de prêts</CardTitle>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {([['Prêts en cours', finance.parStatut.EN_COURS?.n ?? 0, `${finance.parStatut.SOLDE?.n ?? 0} soldé(s)`, false], ['Capital restant dû', fmtFCFA(finance.capital_restant), `intérêts à venir ${fmtFCFA(finance.interets_attendus)}`, false],
              ['Encaissé ce mois', fmtFCFA(finance.encaisse_mois), `attendu encore ${fmtFCFA(finance.attendu_mois)}`, false], ['Échéances en retard', finance.retards, fmtFCFA(finance.montant_retard), finance.retards > 0]] as [string, string | number, string, boolean][]).map(([l, v, s, al]) => (
              <div key={l} className="rounded-2xl border border-white/10 p-3" style={al ? { borderColor: `${C.red}66` } : undefined}><div className="text-xs text-slate-400">{l}</div><div className="mt-0.5 font-display text-xl font-bold text-white">{v}</div><div className="text-xs text-slate-500">{s}</div></div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {([['DEMANDE', 'Demandes'], ['ETUDE', 'En étude'], ['A_DECIDER', 'À décider'], ['ACCORDE', 'À signer'], ['REFUSE', 'Refusés']] as [string, string][]).map(([k, l]) => (
              <span key={k} className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300">{l} · <span className="font-semibold text-white">{finance.parStatut[k]?.n ?? 0}</span></span>
            ))}
          </div>
        </Card>
      )}

      {b.energie && (
        <Card>
          <CardTitle icon={<Fuel className="h-4 w-4" />} action={<Link to="/energie" className="flex items-center gap-1 text-xs text-slate-400 hover:text-white">Gérer Énergie <ArrowRight className="h-3.5 w-3.5" /></Link>}>Activité carburant & stocks</CardTitle>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {([['Commandes actives', b.energie.actives, `${b.energie.nouvelles} nouvelle(s)`, b.energie.nouvelles > 0],
              ['Volume vendu (mois)', `${virgule(b.energie.litres_mois)} L`, `${b.energie.livrees_mois} commande(s)`, false],
              ['Encaissé (mois)', fmtFCFA(b.energie.ca_mois), 'carburant + livraisons', false],
              ['Alertes stock', b.energie.stock_bas, b.energie.stock_bas ? 'approvisionnement requis' : 'niveaux normaux', b.energie.stock_bas > 0]] as [string, string | number, string, boolean][]).map(([l, v, s, al]) => (
              <div key={l} className="rounded-2xl border border-white/10 p-3" style={al ? { borderColor: `${C.amber}66` } : undefined}><div className="text-xs text-slate-400">{l}</div><div className="mt-0.5 font-display text-xl font-bold text-white">{v}</div><div className="text-xs text-slate-500">{s}</div></div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {b.energie.carburants.map((c) => (
              <span key={c.code} className="rounded-full border border-white/10 px-3 py-1 text-xs text-slate-300" style={c.stock_litres <= c.seuil_alerte ? { borderColor: `${C.amber}66` } : undefined}>
                {c.nom} · <span className="font-semibold text-white">{virgule(c.stock_litres)} L</span> ({fmtFCFA(c.prix_litre)}/L)
              </span>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
