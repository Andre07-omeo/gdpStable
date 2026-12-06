'use client';
import { gdpFastRead } from '@/lib/gdpFastRead';


// src/app/dashboard/admin/page.tsx
export const dynamic = 'force-dynamic';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import {
  MapPin, Calendar, Users, BarChart3,
  HelpCircle, Loader2, Server, Shield, UserCog, Building2,
  Construction, ArrowLeft, Activity, Map as MapIcon,
} from 'lucide-react';
import LayoutWrapper from '@/components/layout/LayoutWrapper';
import { AdminHeader } from './components/AdminHeader';
import GdpSecurityCenter from './components/GdpSecurityCenter';
import { AdminDashboardStats } from './components/AdminDashboardStats';
import { AdminPanneauxList } from './components/AdminPanneauxList';
import { AdminReservationsList } from './components/AdminReservationsList';
import { AdminSupport } from './components/AdminSupport';
import UsersManagementPage from './users/page';
import AdminSystemPage from './system/page';

import AdminCarteView from './components/AdminCarteView'; // ✅ AJOUT

// ✅ MODALES
import { ProfileModal } from './components/profile/ProfileModal';
import { ChangePasswordModal } from './components/profile/ChangePasswordModal';
import { InfoModal } from './components/profile/InfoModal';
import { StatsModal } from './components/profile/StatsModal';

// ✅ IMPORT DU FORMULAIRE SUPERVISEUR
import PanneauForm from '@/app/dashboard/superviseur/components/PanneauForm';

import type { DashboardStats, Panneau, Reservation } from './types';

// ============================================
// ✅ CONSTANTES DE HAUTEUR (pour compenser le header fixe)
// ============================================
// Doit correspondre à la hauteur réelle du <AdminHeader />
// Header : py-2 (mobile) / py-2.5 (sm) / py-3 (md) + contenu h-8/9/10

// ============================================
// ✅ TABS VALIDES
// ============================================
const VALID_TABS = [
  'notifications',
  'security',
  'dashboard',
  'statistiques',
  'panneaux',
  'reservations',
  'users',
  'carte',
  'superviseurs',
  'localisation',
  'admin-system',
  'support',
] as const;

type TabId = typeof VALID_TABS[number];

const DEFAULT_TAB: TabId = 'statistiques';

function isValidTab(value: string | null): value is TabId {
  return !!value && (VALID_TABS as readonly string[]).includes(value);
}

// ============================================
// PLACEHOLDER
// ============================================
function ModulePlaceholder({
  title, description, icon, onBack,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  onBack: () => void;
}) {
  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4">
      <div className="text-center max-w-md">
        <div className="w-20 h-20 mx-auto mb-5 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-xl shadow-blue-500/30">
          {icon}
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-700 text-[11px] font-bold mb-3">
          <Construction size={12} />
          Module en construction
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-gray-800 mb-2">{title}</h2>
        <p className="text-sm text-gray-500 mb-6 leading-relaxed">{description}</p>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-semibold transition shadow-lg shadow-blue-500/30 active:scale-95"
        >
          <ArrowLeft size={16} />
          Retour au tableau de bord
        </button>
      </div>
    </div>
  );
}

// ============================================
// CONTENU
// ============================================
function AdminDashboardContent() {
  const { user, logout } = useAuth();

  // GDP_ADMIN_HEARTBEAT_V91

  

  // GDP V12.3 : presence assuree par GdpActivityTracker.


  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeModule: TabId = isValidTab(tabParam) ? tabParam : DEFAULT_TAB;

  const setActiveModule = useCallback((tab: string) => {
    if (!isValidTab(tab)) return;
    const params = new URLSearchParams(searchParams.toString());
    if (tab === DEFAULT_TAB) {
      params.delete('tab');
    } else {
      params.set('tab', tab);
    }
    const query = params.toString();
    const url = query ? `${pathname}?${query}` : pathname;
    router.replace(url, { scroll: false });
  }, [pathname, router, searchParams]);

  const [isLoading, setIsLoading] = useState(true);
  const [notificationCount] = useState(0);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [panneaux, setPanneaux] = useState<Panneau[]>([]);
  const [reservations, setReservations] = useState<Reservation[]>([]);

  // ✅ State pour piloter le formulaire de modification panneau
  // GDP_SHARED_PANNEAU_FORM_V2

  const [editingPanneau, setEditingPanneau] =
      useState<any>(null);

  // GDP_SHARED_CREATE_PANEL_V1

  const [gdpCreateOpen, setGdpCreateOpen] =
      useState(false);

  const handleCreatePanneau = () => {

      if (gdpEditLoading) return;

      setEditingPanneau(null);

      setGdpCreateOpen(true);
  };

  const handleCloseSharedPanneau = () => {

      setGdpCreateOpen(false);

      setEditingPanneau(null);
  };

  const [gdpEditLoading, setGdpEditLoading] =
      useState(false);

  // ✅ Modales profil / settings
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

  // ✅ Vérif droits
  useEffect(() => {
    if (user && !['SUPER_ADMIN', 'ADMIN_SYSTEM', 'ADMIN'].includes(user.profil)) {
      router.push('/dashboard');
    }
    setIsLoading(false);
  }, [user, router]);

  // ✅ Chargement données
  useEffect(() => {
    const loadAll = async () => {
      setStatsLoading(true);
      try {
        const [statsRes, panneauxRes, reservationsRes] = await Promise.all([
          gdpFastRead('/api/admin/stats'),
          gdpFastRead('/api/panneaux'),
          fetch('/api/admin/reservations'),
        ]);
        if (statsRes.ok) setStats(await statsRes.json());
        if (panneauxRes.ok) setPanneaux(await panneauxRes.json());
        if (reservationsRes.ok) setReservations(await reservationsRes.json());
      } catch (error) {
        console.error('❌ Erreur chargement:', error);
      } finally {
        setStatsLoading(false);
      }
    };
    loadAll();
  }, []);

  const handleRefresh = async () => {
    try {
      const [statsRes, panneauxRes, reservationsRes] = await Promise.all([
        gdpFastRead('/api/admin/stats'),
        gdpFastRead('/api/panneaux'),
        fetch('/api/admin/reservations'),
      ]);
      if (statsRes.ok) setStats(await statsRes.json());
      if (panneauxRes.ok) setPanneaux(await panneauxRes.json());
      if (reservationsRes.ok) setReservations(await reservationsRes.json());
    } catch (error) {
      console.error('❌ Erreur refresh:', error);
    }
  };

  const handleSharedPanneauEdit = async (
      panneau: { id_panneau: number }
  ) => {

      if (gdpEditLoading) return;

      const id = Number(panneau.id_panneau);

      if (!Number.isSafeInteger(id) || id <= 0) {

          alert('Identifiant du panneau invalide.');

          return;
      }

      setGdpEditLoading(true);

      try {

          const response = await fetch(
              '/api/panneaux/' + id,
              {
                  credentials: 'include',
                  cache: 'no-store'
              }
          );

          const json = await response.json();

          if (!response.ok || !json.success) {

              throw new Error(
                  json.error ||
                  'Impossible de charger le panneau.'
              );
          }

          const data = json.data || json;

          const returnedId = Number(
              data.id_panneau ?? json.id_panneau
          );

          if (returnedId !== id) {

              throw new Error(
                  'Identifiant du panneau incoherent.'
              );
          }

          if (!Array.isArray(data.faces)) {

              throw new Error(
                  'Informations des faces indisponibles.'
              );
          }

          // Conserver le contrat du formulaire superviseur.
          // Le formulaire lit .data pour les champs,
          // et id_panneau a la racine pour la mise a jour.

          setEditingPanneau({

              ...json,

              id_panneau: id,

              data: data

          });

      } catch (error) {

          console.error(
              'Erreur chargement panneau :',
              error
          );

          alert(
              error instanceof Error
                  ? error.message
                  : 'Erreur de chargement.'
          );

      } finally {

          setGdpEditLoading(false);
      }
  };

  const handlePanneauSaved = async () => {

    handleCloseSharedPanneau();
    await handleRefresh();
  };

  if (isLoading) {
    return (
      <LayoutWrapper>
        <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
          <Loader2 className="w-12 h-12 text-blue-600 animate-spin mx-auto" />
        </div>
      </LayoutWrapper>
    );
  }

  if (!user) return null;

  const isSuperAdmin = user.profil === 'SUPER_ADMIN';

  const menuItems: { id: TabId; label: string; icon: any }[] = [
    { id: 'statistiques', label: 'Statistiques', icon: BarChart3 },
    { id: 'dashboard', label: 'Monitoring', icon: Activity },
    { id: 'panneaux', label: 'Panneaux', icon: MapPin },
    { id: 'carte', label: 'Carte', icon: MapIcon }, // ✅ AJOUT

    { id: 'reservations', label: 'Réservations', icon: Calendar },
    { id: 'users', label: 'Utilisateurs', icon: Users },
    { id: 'support', label: 'Support', icon: HelpCircle },
    { id: 'notifications', label: 'Notifications', icon: Activity },
    { id: 'security', label: 'Securite', icon: Shield },
  ];

  const renderContent = () => {
    switch (activeModule) {
      case 'notifications': return <GdpSecurityCenter key='notifications' notifications />;
      case 'security': return <GdpSecurityCenter key='security' />;
      case 'dashboard':
        return <AdminSystemPage />;
      case 'statistiques':
        return <AdminDashboardStats stats={stats || undefined} loading={statsLoading} />;
      case 'admin-system':
        return <AdminSystemPage />;
      case 'panneaux':
        return (
          <AdminPanneauxList
            panneaux={panneaux}
            onRefresh={handleRefresh}
            onEdit={handleSharedPanneauEdit}
            onCreate={handleCreatePanneau}
          />
        );
      case 'carte': // ✅ AJOUT
        return (
          <AdminCarteView
            panneaux={panneaux}
            loading={statsLoading}
            onRefresh={handleRefresh}
          />
        );
      case 'reservations':
        return <AdminReservationsList panneaux={panneaux} />;
      case 'users':
        return <UsersManagementPage />;
      case 'support':
        return <AdminSupport />;
      case 'localisation':
        return (
          <ModulePlaceholder
            title="Gestion de la Localisation"
            description="Ce module permettra de gérer la hiérarchie géographique."
            icon={<MapPin size={36} />}
            onBack={() => setActiveModule('dashboard')}
          />
        );
      default:
        return <AdminSystemPage />;
    }
  };

  return (
    <LayoutWrapper>
      <div data-gdp-admin-viewport="true"
        className="flex flex-col bg-gray-50 w-full min-w-0 min-h-0 overflow-hidden"
        style={{ height: '100dvh', maxHeight: '100dvh' }}>

        {/* ============================================ */}
        {/* ✅ HEADER FIXE */}
        {/* ============================================ */}
                {/* GDP_ADMIN_SCROLL_V5 */}
        <style>{`
          html:has([data-gdp-admin-viewport="true"]),
          body:has([data-gdp-admin-viewport="true"]) {
            overflow: hidden !important;
            overscroll-behavior: none;
          }

          [data-gdp-admin-viewport="true"] {
            height: 100dvh !important;
            max-height: 100dvh !important;
            min-height: 0 !important;
            overflow: hidden !important;
          }

          [data-gdp-admin-viewport="true"] > main:has(
            [data-gdp-reservations-root="true"]
          ) {
            flex: 1 1 0% !important;
            min-height: 0 !important;
            overflow: hidden !important;
            display: flex !important;
            flex-direction: column !important;
          }

          [data-gdp-reservations-root="true"] {
            flex: 1 1 0% !important;
            height: 0 !important;
            min-height: 0 !important;
            min-width: 0 !important;
            overflow: hidden !important;
            display: flex !important;
            flex-direction: column !important;
          }

          [data-gdp-reservations-scroll="true"] {
            flex: 1 1 0% !important;
            min-height: 0 !important;
            min-width: 0 !important;
            overflow-y: auto !important;
            overflow-x: hidden !important;
            overscroll-behavior: contain;
            scrollbar-width: thin;
            scrollbar-gutter: stable;
            -webkit-overflow-scrolling: touch;
          }
        `}</style>

<div className="relative shrink-0 z-50 w-full">
          <AdminHeader
             activeModule={activeModule}
             navigationItems={menuItems.map(item => ({
                 ...item,
                 onClick: () => setActiveModule(item.id)
             }))}
    
            user={user}
            variant={isSuperAdmin ? 'super-admin' : 'admin'}
            onLogout={logout}
            onRefresh={handleRefresh}
            onNotificationsToggle={() => setActiveModule('notifications')}
            notificationCount={notificationCount}
            onDashboardToggle={() => setActiveModule('statistiques')}
            onPanneauxToggle={() => setActiveModule('panneaux')}
            onReservationsToggle={() => setActiveModule('reservations')}
            onUsersToggle={() => setActiveModule('users')}
            onStatsToggle={() => setActiveModule('statistiques')}
            onSupportToggle={() => setActiveModule('support')}
            onAdminSystemToggle={() => setActiveModule('admin-system')}
            onFacesToggle={() => setActiveModule('faces')}
            onSuperviseursToggle={isSuperAdmin ? () => setActiveModule('superviseurs') : undefined}
            onLocalisationToggle={() => setActiveModule('localisation')}
            onProfilsToggle={isSuperAdmin ? () => setActiveModule('profils') : undefined}
            onProfileClick={() => setIsProfileOpen(true)}
            onChangePasswordClick={() => setIsChangePasswordOpen(true)}
            onSettingsClick={() => setIsSettingsOpen(true)}
            onNotificationsClick={() => setActiveModule('notifications')}
            onHelpClick={() => setIsHelpOpen(true)}
          />
        </div>

        {/* ============================================ */}
        {/* ✅ SPACER : compense la hauteur du header fixe */}
        {/* ============================================ */}
        

        {/* ============================================ */}
        {/* CONTENU PRINCIPAL */}
        {/* ============================================ */}
        <main className={
        'flex-1 min-h-0 min-w-0 w-full overflow-x-hidden overscroll-contain px-2 sm:px-3 lg:px-4 py-2 ' +
        (
            (['panneaux','reservations','notifications','security'].includes(activeModule))
                ? 'flex flex-col overflow-hidden'
                : 'overflow-y-auto'
        )
    }>
          {renderContent()}
        </main>

        {/* ============================================ */}
        {/* MODALES PROFIL / SETTINGS */}
        {/* ============================================ */}
        <ProfileModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          user={user}
        />
        <ChangePasswordModal
          isOpen={isChangePasswordOpen}
          onClose={() => setIsChangePasswordOpen(false)}
          userEmail={user.email}
          userName={`${user.prenom || ''} ${user.nom || ''}`.trim()}
        />
        <InfoModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          title="Paramètres"
        />
        <InfoModal
          isOpen={isHelpOpen}
          onClose={() => setIsHelpOpen(false)}
          title="Aide & Support"
        />
        <StatsModal
          isOpen={isNotificationsOpen}
          onClose={() => setIsNotificationsOpen(false)}
        />

        {/* ✅ FORMULAIRE DE MODIFICATION PANNEAU */}
        {(gdpCreateOpen || editingPanneau) && (

          <PanneauForm

            key={
                gdpCreateOpen
                    ? 'nouveau-panneau'
                    : 'modifier-' + editingPanneau.id_panneau
            }

            isOpen={true}

            onClose={handleCloseSharedPanneau}

            onSave={handlePanneauSaved}

            user={user}

            panneauToEdit={
                gdpCreateOpen
                    ? null
                    : editingPanneau
            }

          />

        )}

        {gdpEditLoading && (

          <div
            role="status"
            className="fixed inset-0 z-[9999] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          >

            <div className="bg-white rounded-xl shadow-xl p-5 flex items-center gap-3">

              <Loader2
                size={24}
                className="animate-spin text-blue-600"
              />

              <span className="text-sm font-semibold text-gray-700">

                Chargement du panneau...

              </span>

            </div>

          </div>

        )}

      </div>

      {/* ✅ Styles globaux */}
      <style jsx global>{`
        .scrollbar-hide {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .scrollbar-hide::-webkit-scrollbar {
          display: none;
        }

        /* ✅ Compense le header fixe lors d'un scroll vers un ancrage (#id) */
        html {
          scroll-padding-top: 120px;
        }
      `}</style>
    </LayoutWrapper>
  );
}

// ============================================
// EXPORT
// ============================================
export default function AdminDashboard() {
  return (
    <Suspense
      fallback={
        <LayoutWrapper>
          <div className="min-h-screen flex items-center justify-center bg-gray-50">
            <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
          </div>
        </LayoutWrapper>
      }
    >
      <AdminDashboardContent />
    </Suspense>
  );
}