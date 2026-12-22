import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import { Loader } from './components/ui';
import { useAuth } from './lib/auth';
import Absences from './pages/Absences';
import Dashboard from './pages/Dashboard';
import Documents from './pages/Documents';
import Dossier from './pages/Dossier';
import Echeances from './pages/Echeances';
import Login from './pages/Login';
import Personnel from './pages/Personnel';
import Pointage from './pages/Pointage';
import Bilan from './pages/Bilan';
import Formations from './pages/Formations';
import Entretiens from './pages/Entretiens';
import Discipline from './pages/Discipline';
import Demandes from './pages/Demandes';
import DemandesClients from './pages/DemandesClients';
import Publications from './pages/Publications';
import Prets from './pages/Prets';
import Messages from './pages/Messages';
import Branches from './pages/Branches';
import Logistique from './pages/Logistique';
import Energie from './pages/Energie';
import Rapports from './pages/Rapports';
import SiteContenu from './pages/SiteContenu';
import Comptes from './pages/Comptes';
import MotDePasseProvisoire from './pages/MotDePasseProvisoire';
import EspacePersonnel from './pages/EspacePersonnel';
import Carrieres from './pages/Carrieres';
import PlanRecrutement from './pages/PlanRecrutement';
import Site from './client/Site';
import { MODE } from './lib/mode';
import Profil from './pages/Profil';
import Recrutement from './pages/Recrutement';
import Stage from './pages/Stage';

export default function App() {
  const { user, loading } = useAuth();
  const loc = useLocation();
  // Site client : public. Service « client » : uniquement le site ; service « gestion » : jamais le site.
  const surSite = loc.pathname === '/client' || loc.pathname.startsWith('/client/');
  if (MODE === 'client') return surSite ? <Routes><Route path="/client/*" element={<Site />} /></Routes> : <Navigate to="/client" replace />;
  if (surSite && MODE === 'complet') return <Routes><Route path="/client/*" element={<Site />} /></Routes>;
  if (loading) return <Loader />;
  if (!user)
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  // Mot de passe provisoire : à remplacer avant tout accès
  if (user.doitChanger) return <MotDePasseProvisoire />;
  // Personnel STYFER : uniquement son propre espace
  if (user.role === 'EMPLOYE')
    return (
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<EspacePersonnel vue="accueil" />} />
          <Route path="presences" element={<EspacePersonnel vue="presences" />} />
          <Route path="rapports" element={<EspacePersonnel vue="rapports" />} />
          <Route path="conges" element={<EspacePersonnel vue="conges" />} />
          <Route path="demandes" element={<EspacePersonnel vue="demandes" />} />
          <Route path="parcours" element={<EspacePersonnel vue="parcours" />} />
          <Route path="fiche" element={<EspacePersonnel vue="fiche" />} />
          <Route path="profil" element={<Profil />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    );
  // Service informatique : uniquement les publications, le contenu du site et les comptes
  if (user.role === 'INFORMATIQUE')
    return (
      <Routes>
        <Route element={<Layout />}>
          <Route path="publications" element={<Publications />} />
          <Route path="site" element={<SiteContenu />} />
          <Route path="comptes" element={<Comptes />} />
          <Route path="profil" element={<Profil />} />
          <Route path="*" element={<Navigate to="/publications" replace />} />
        </Route>
      </Routes>
    );
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="personnel" element={<Personnel />} />
        <Route path="personnel/:id" element={<Dossier />} />
        <Route path="pointage" element={<Pointage />} />
        <Route path="rapports" element={<Rapports />} />
        <Route path="absences" element={<Absences />} />
        <Route path="stage" element={<Stage />} />
        <Route path="recrutement" element={<Recrutement />} />
        <Route path="recrutement/plan" element={<PlanRecrutement />} />
        <Route path="formations" element={<Formations />} />
        <Route path="entretiens" element={<Entretiens />} />
        <Route path="discipline" element={<Discipline />} />
        <Route path="demandes" element={<Demandes />} />
        <Route path="clients" element={<DemandesClients />} />
        <Route path="energie" element={<Energie />} />
        <Route path="publications" element={<Publications />} />
        <Route path="prets" element={<Prets />} />
        <Route path="messages" element={<Messages />} />
        <Route path="branches" element={<Branches />} />
        <Route path="logistique" element={<Logistique />} />
        <Route path="carrieres" element={<Carrieres />} />
        <Route path="profil" element={<Profil />} />
        <Route path="echeances" element={<Echeances />} />
        <Route path="documents" element={<Documents />} />
        <Route path="bilan" element={<Bilan />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
