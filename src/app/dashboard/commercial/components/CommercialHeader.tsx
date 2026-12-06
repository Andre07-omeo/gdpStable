'use client';

export const dynamic = 'force-dynamic';

// src/app/dashboard/commercial/components/CommercialHeader.tsx
import Image from 'next/image';
import GdpNativePush from '@/components/shared/GdpNativePush';
import { useRouter } from 'next/navigation';
import {
  Bell, RefreshCw, User,
  MapPin, BarChart3, Users,
  BookOpen, Download, TrendingUp,
  ClipboardCheck, Crown,
  Menu, X, LogOut, Settings, KeyRound, HelpCircle,
} from 'lucide-react';
import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getFeaturesByProfil } from '../types/commercial.types';
import { LogoutConfirmModal } from './LogoutConfirmModal';
import { ProfileDropdown, DropdownExtraAction } from './ProfileDropdown';

interface CommercialHeaderProps {
  dashboardStatus?: 'all' | 'libre' | 'reserve' | 'affiche' | 'panne';
  onDashboardStatusChange?: (
    status: 'all' | 'libre' | 'reserve' | 'affiche' | 'panne'
  ) => void;
  navigation?: {
    key: string;
    label: string;
    icon: React.ReactNode;
    onClick: () => void;
  }[];
  activeTab?: string;
  user: any;
  onLogout: () => void;
  onRefresh: () => void;
  onNotificationsToggle: () => void;
  onAdminToggle?: () => void;
  onCatalogueToggle?: () => void;
  onMapToggle?: () => void;
  onExportToggle?: () => void;
  onReportsToggle?: () => void;
  onPredictionsToggle?: () => void;
  onTeamManagementToggle?: () => void;
  onReservationsManagementToggle?: () => void;
  onProfileClick?: () => void;
  onChangePasswordClick?: () => void;
  onSettingsClick?: () => void;
  notificationCount: number;
  /** 🎨 Variante visuelle : 'commercial' (bleu) | 'dg' (émeraude/or) */
  variant?: 'commercial' | 'dg' | 'superviseur';
  managementSection?: 'reservations' | 'agents';
  onManagementSectionChange?: (
    section: 'reservations' | 'agents'
  ) => void;

}

// 🎨 Thèmes par variante
const VARIANTS = {
  commercial: {
    headerBg: 'bg-gradient-to-r from-blue-800 via-blue-700 to-blue-800',
    border: 'border-blue-600/50',
    accent: 'text-amber-400',
    subtitle: 'text-blue-300',
    dotBorder: 'border-blue-800',
    divider: 'bg-blue-600/50',
    profileEmail: 'text-blue-200',
    title: 'Commercial',
    shortTitle: 'Com',
    iconBadge: 'bg-amber-500/20 border-amber-500/30 shadow-amber-500/10',
  },
  dg: {
    headerBg: 'bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-900',
    border: 'border-emerald-700/50',
    accent: 'text-amber-400',
    subtitle: 'text-amber-200/80',
    dotBorder: 'border-emerald-900',
    divider: 'bg-emerald-600/50',
    profileEmail: 'text-amber-200/90',
    title: 'Direction Générale',
    shortTitle: 'DG',
    iconBadge: 'bg-amber-400/20 border-amber-400/40 shadow-amber-400/20',
  },
  superviseur: {
    headerBg: 'bg-gradient-to-r from-slate-800 via-slate-700 to-slate-800',
    border: 'border-slate-600/50',
    accent: 'text-cyan-400',
    subtitle: 'text-slate-300',
    dotBorder: 'border-slate-800',
    divider: 'bg-slate-600/50',
    profileEmail: 'text-slate-200',
    title: 'Superviseur',
    shortTitle: 'Sup',
    iconBadge: 'bg-cyan-500/20 border-cyan-500/30 shadow-cyan-500/10',
  },
};

// ✅ Profils autorisés à gérer les réservations
const RESERVATIONS_ALLOWED_PROFILS = ['CHEF_COMMERCIAL', 'DG', 'PDG'];

export function CommercialHeader({
  managementSection,
  onManagementSectionChange,

  user,
  onLogout,
  onRefresh,
  onNotificationsToggle,
  onAdminToggle,
  onCatalogueToggle,
  onMapToggle,
  onExportToggle,
  onReportsToggle,
  onPredictionsToggle,
  onTeamManagementToggle,
  onReservationsManagementToggle,
  onProfileClick,
  onChangePasswordClick,
  onSettingsClick,
  notificationCount,
  navigation = [],
  activeTab,
  variant = 'commercial',
  dashboardStatus,
  onDashboardStatusChange,
}: CommercialHeaderProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { getUserName, getUserEmail } = useAuth();

  useEffect(() => setMounted(true), []);

  // GDP - suivi automatique de presence

  useEffect(() => {

    if (!user) return;

    const controller = new AbortController();

    let sending = false;

    const sendPresence = async () => {

      if (sending || controller.signal.aborted) return;

      sending = true;

      try {

        await fetch('/api/audit/presence', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal
        });

      } catch {

        // Aucun impact sur la navigation.

      } finally {

        sending = false;
      }
    };

    void sendPresence();

    const timer = window.setInterval(
      sendPresence,
      20000
    );

    window.addEventListener('focus', sendPresence);

    document.addEventListener(
      'visibilitychange',
      sendPresence
    );

    return () => {

      controller.abort();

      window.clearInterval(timer);

      window.removeEventListener(
        'focus',
        sendPresence
      );

      document.removeEventListener(
        'visibilitychange',
        sendPresence
      );
    };

  }, [user]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };

    window.addEventListener('keydown', handleEscape);

    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isMobileMenuOpen]);

  // ✅ Détection mobile
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 1024;
      if (!mobile) setIsMobileMenuOpen(false);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // ✅ Bloquer le scroll du body quand le drawer est ouvert
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isMobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileMenuOpen]);

  const displayName = mounted ? getUserName() : '';
  const displayEmail = mounted ? getUserEmail() : '';

  const theme = VARIANTS[variant];

  const orderedNavigation = [
    ...navigation.filter(tab => tab.key !== 'notifications'),
    ...navigation.filter(tab => tab.key === 'notifications')
  ];

  const hasNavigation = navigation.length > 0;

  // GDP_GESTION_HEADER_V3
  const showManagementTabs =
    !!onManagementSectionChange &&
    ['agents', 'reservations'].includes(activeTab || '');

  const showDashboardStatus =
    activeTab === 'dashboard' &&
    dashboardStatus !== undefined &&
    !!onDashboardStatusChange;

  const renderDashboardStatusTabs = () => (
    <div
      role="group"
      aria-label="Disponibilite des panneaux"
      className="grid grid-cols-5 gap-0.5 w-full min-w-0 rounded-lg bg-black/20 p-0.5"
    >
      {([
        { key: 'all', label: 'Tous' },
        { key: 'libre', label: 'Libres' },
        { key: 'reserve', label: 'Réservés' },
        { key: 'affiche', label: 'Occupées' },
        { key: 'panne', label: 'En panne' }
      ] as const).map(item => (
        <button
          type="button"
          key={item.key}
          aria-pressed={dashboardStatus === item.key}
          onClick={() => onDashboardStatusChange?.(item.key)}
          className={
            'h-9 sm:h-10 min-w-0 px-0.5 sm:px-2 rounded-md text-[clamp(8px,2.35vw,11px)] lg:text-[11px] font-bold whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-amber-300 ' +
            (dashboardStatus === item.key
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-white/90 hover:bg-white/15')
          }
        >
          {item.label}
        </button>
      ))}
    </div>
  );



  const isNavigationDuplicate = (id: string) =>
    (id === 'team' && navigation.some(tab => tab.key === 'agents')) ||
    ['catalogue', 'map', 'notifications'].includes(id) &&
    navigation.some(tab => tab.key === id);

  // ✅ Vérification du droit de gérer les réservations
  const canManageReservations = useMemo(() => {
    const profil = user?.profil;
    return RESERVATIONS_ALLOWED_PROFILS.includes(profil);
  }, [user?.profil]);

  // ✅ Bouton logo : va vers le dashboard correspondant au profil
  const handleLogoClick = () => {
    const profil = user?.profil;
    if (profil === 'PDG') router.push('/dashboard/pdg');
    else if (profil === 'DG' || profil === 'SUPER_ADMIN') router.push('/dashboard/dg');
    else if (profil === 'SUPERVISEUR') router.push('/dashboard/superviseur');
    else router.push('/dashboard/commercial');
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setTimeout(() => setIsRefreshing(false), 800);
    }
  };

  // ✅ Ouvre la modale de déconnexion proprement
  const handleLogoutClick = () => {
    setIsLogoutModalOpen(true);
    setIsMobileMenuOpen(false);
  };

  const features = user ? getFeaturesByProfil(user.profil) : null;
  const isAdmin =
    user?.profil === 'SUPER_ADMIN' || user?.profil === 'ADMIN_SYSTEM';

  // ✅ Badge de rôle (visible selon profil)
  const roleBadge = useMemo(() => {
    const profil = user?.profil;
    if (profil === 'PDG') return { label: 'PDG', color: 'bg-amber-400 text-emerald-950' };
    if (profil === 'DG') return { label: 'DG', color: 'bg-amber-500 text-emerald-950' };
    if (profil === 'SUPER_ADMIN') return { label: 'SUPER ADMIN', color: 'bg-red-500 text-white' };
    if (profil === 'ADMIN_SYSTEM') return { label: 'ADMIN', color: 'bg-fuchsia-500 text-white' };
    if (profil === 'CHEF_COMMERCIAL') return { label: 'CHEF COM', color: 'bg-blue-500 text-white' };
    if (profil === 'SUPERVISEUR') return { label: 'SUP', color: 'bg-cyan-500 text-white' };
    return null;
  }, [user?.profil]);

  // ✅ Extra actions mémoïsées pour la perf
  const extraActions: DropdownExtraAction[] = useMemo(
    () => [
      {
        id: 'catalogue',
        label: 'Catalogue',
        icon: <BookOpen size={16} />,
        onClick: () => onCatalogueToggle?.(),
        hidden: !onCatalogueToggle,
      },
      {
        id: 'map',
        label: 'Carte interactive',
        icon: <MapPin size={16} />,
        onClick: () => onMapToggle?.(),
        hidden: !onMapToggle,
      },
      {
        id: 'export',
        label: 'Exporter les données',
        icon: <Download size={16} />,
        onClick: () => onExportToggle?.(),
        hidden: !onExportToggle,
      },
      {
        id: 'team',
        label: "Gestion de l'équipe",
        icon: <Users size={16} />,
        onClick: () => onTeamManagementToggle?.(),
        hidden: !features?.canManageTeam || !onTeamManagementToggle,
      },
      {
        id: 'reservations',
        label: 'Gestion des réservations',
        icon: <ClipboardCheck size={16} />,
        onClick: () => onReservationsManagementToggle?.(),
        // ✅ Réservé au Chef Commercial, DG et PDG
        hidden: !!onManagementSectionChange || !canManageReservations || !onReservationsManagementToggle,
      },
      {
        id: 'reports',
        label: 'Rapports',
        icon: <BarChart3 size={16} />,
        onClick: () => onReportsToggle?.(),
        hidden: !features?.canViewReports || !onReportsToggle,
      },
      {
        id: 'predictions',
        label: 'Prédictions',
        icon: <TrendingUp size={16} />,
        onClick: () => onPredictionsToggle?.(),
        hidden: !features?.canViewPredictions || !onPredictionsToggle,
      },
      {
        id: 'notifications',
        label: 'Notifications',
        icon: <Bell size={16} />,
        onClick: () => onNotificationsToggle?.(),
        badge: notificationCount,
        hidden: !onNotificationsToggle,
      },
      {
        id: 'refresh',
        label: 'Actualiser',
        icon: <RefreshCw size={16} />,
        onClick: handleRefresh,
      },
      {
        id: 'admin',
        label: 'Administration',
        icon: <User size={16} />,
        onClick: () => onAdminToggle?.(),
        hidden: !isAdmin || !onAdminToggle,
      },
    ],
    [
      onCatalogueToggle, onMapToggle, onExportToggle,
      onTeamManagementToggle, onReservationsManagementToggle, onManagementSectionChange, onReportsToggle, onPredictionsToggle, onNotificationsToggle,
      onAdminToggle, isAdmin, features, notificationCount,
      canManageReservations,
    ]
  );

  // ✅ ActionButton
  const ActionButton = ({
    onClick, icon, title, colorClass, glowColor, hidden = '',
  }: {
    onClick?: () => void;
    icon: React.ReactNode;
    title: string;
    colorClass: string;
    glowColor: string;
    hidden?: string;
  }) => {
    if (!onClick) return null;
    return (
      <button
        onClick={onClick}
        className={`
          group relative p-1.5 sm:p-2 rounded-xl
          transition-all duration-300 ease-out
          hover:scale-110 active:scale-95
          ${colorClass}
          shadow-lg hover:shadow-xl
          border border-white/10
          ${hidden}
        `}
        title={title}
      >
        <span
          className={`
            absolute inset-0 rounded-xl
            opacity-0 group-hover:opacity-60
            transition-opacity duration-500
            blur-lg -z-10
            ${glowColor}
          `}
        />
        <span className="relative z-10 block transition-transform duration-300 group-hover:rotate-6">
          {icon}
        </span>
      </button>
    );
  };

  // ✅ Liste des actions pour le drawer mobile (TOUS les onglets possibles)
  const mobileMenuActions = useMemo(() => {
    const actions: Array<{
      id: string;
      label: string;
      icon: React.ReactNode;
      onClick?: () => void;
      badge?: number;
    }> = [];

    if (onCatalogueToggle) {
      actions.push({
        id: 'catalogue',
        label: 'Catalogue',
        icon: <BookOpen size={18} />,
        onClick: onCatalogueToggle,
      });
    }
    if (onMapToggle) {
      actions.push({
        id: 'map',
        label: 'Carte interactive',
        icon: <MapPin size={18} />,
        onClick: onMapToggle,
      });
    }
    if (onExportToggle) {
      actions.push({
        id: 'export',
        label: 'Exporter les données',
        icon: <Download size={18} />,
        onClick: onExportToggle,
      });
    }
    if (features?.canManageTeam && onTeamManagementToggle) {
      actions.push({
        id: 'team',
        label: "Gestion de l'équipe",
        icon: <Users size={18} />,
        onClick: onTeamManagementToggle,
      });
    }
    // ✅ Réservations : uniquement Chef Commercial, DG, PDG
    if (!onManagementSectionChange && canManageReservations && onReservationsManagementToggle) {
      actions.push({
        id: 'reservations',
        label: 'Gestion des réservations',
        icon: <ClipboardCheck size={18} />,
        onClick: onReservationsManagementToggle,
      });
    }
    if (features?.canViewReports && onReportsToggle) {
      actions.push({
        id: 'reports',
        label: 'Rapports',
        icon: <BarChart3 size={18} />,
        onClick: onReportsToggle,
      });
    }
    
    if (onNotificationsToggle) {
      actions.push({
        id: 'notifications',
        label: 'Notifications',
        icon: <Bell size={18} />,
        onClick: onNotificationsToggle,
        badge: notificationCount,
      });
    }

    actions.push({
      id: 'refresh',
      label: 'Actualiser',
      icon: <RefreshCw size={18} />,
      onClick: handleRefresh,
    });

    if (isAdmin && onAdminToggle) {
      actions.push({
        id: 'admin',
        label: 'Administration',
        icon: <User size={18} />,
        onClick: onAdminToggle,
      });
    }

    return actions;
  }, [
    onCatalogueToggle, onMapToggle, onExportToggle,
    onTeamManagementToggle, onReservationsManagementToggle, onManagementSectionChange, onReportsToggle, onPredictionsToggle, onNotificationsToggle,
    onAdminToggle, isAdmin, features, notificationCount,
    canManageReservations,
  ]);

  // ✅ Handler d'action du drawer mobile
  const handleMobileAction = (action?: () => void) => {
    return () => {
      setIsMobileMenuOpen(false);
      action?.();
    };
  };

  // ✅ Navigation vers la page Paramètres (mobile)
  const goToSettings = () => {
    setIsMobileMenuOpen(false);
    router.push('/dashboard/parametres');
  };

  return (
    <>
      <header className={`${theme.headerBg} shadow-2xl sticky top-0 z-50 border-b ${theme.border}`}>
        <div className="px-1 sm:px-2 xl:px-3 py-1.5 sm:py-2">
          <div className="flex flex-nowrap items-center justify-between gap-1 sm:gap-2 min-w-0 w-full">

            {/* 1. LOGO + TITRE */}
            <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 min-w-0">
              <button
                onClick={handleLogoClick}
                className="relative group transition-all duration-500 hover:scale-110 active:scale-95 flex-shrink-0"
                title="Accueil"
              >
                <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl ${theme.iconBadge} flex items-center justify-center border shadow-lg overflow-hidden`}>
                  <Image
                    src="/icons/icon-32x32.png"
                    alt="Logo"
                    width={32}
                    height={32}
                    className="object-contain"
                    priority
                  />
                </div>
                <div className={`absolute -top-1 -right-1 w-3 h-3 bg-emerald-400 rounded-full border-2 ${theme.dotBorder} animate-pulse`} />

                {/* 👑 Couronne dorée pour le DG */}
                {variant === 'dg' && (
                  <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-gradient-to-br from-amber-300 to-amber-500 flex items-center justify-center shadow-md">
                    <Crown className="w-3 h-3 text-emerald-950" />
                  </div>
                )}
              </button>

              {/* Titre desktop */}
              <div className={(showDashboardStatus || showManagementTabs) ? "hidden 2xl:block min-w-0" : "hidden lg:block min-w-0"}>
                <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <span className={theme.accent}>GDP</span>
                  <span className="text-white/60">|</span>
                  <span className="text-white truncate">{theme.title}</span>
                  {roleBadge && (
                    <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold tracking-wider flex-shrink-0 ${roleBadge.color}`}>
                      {roleBadge.label}
                    </span>
                  )}
                </h1>
                <p className={`text-[9px] ${theme.subtitle} uppercase tracking-[0.15em] font-bold truncate`}>
                  {user?.profilLibelle || `Espace ${variant}`}
                </p>
              </div>

              {/* Titre mobile */}
              <div className={(showDashboardStatus ||
    (showManagementTabs))
      ? "hidden"
      : "lg:hidden min-w-0"}>
                <h1 className="text-sm font-bold text-white flex items-center gap-1">
                  <span className={theme.accent}>GDP</span>
                  <span className="text-white/60">|</span>
                  <span className="text-white">{theme.shortTitle}</span>
                </h1>
              </div>
            </div>

            <div className="flex-1 min-w-0">

    {showDashboardStatus && (
      <div className="lg:hidden w-full min-w-0">
        {renderDashboardStatusTabs()}
      </div>
    )}

    {hasNavigation && (
      
<nav
  aria-label="Navigation principale"
  className={
    showManagementTabs
      ? 'flex items-center flex-nowrap gap-1 w-full min-w-0 overflow-x-auto'
      : 'hidden lg:flex items-center flex-nowrap gap-1 w-full min-w-0'
  }
>
  {orderedNavigation.map(tab =>
    
['agents', 'reservations'].includes(tab.key) &&
tab.key === activeTab &&
showManagementTabs ? (

  

<div
  key={tab.key}
  role="tablist"
  aria-label="Gestions"
  className="flex-1 lg:flex-[3] shrink-0 min-w-[140px] h-10 grid grid-cols-2 gap-0.5 rounded-lg bg-black/20 p-0.5"
>

  <button
    type="button"
    role="tab"
    aria-selected={managementSection === 'reservations'}
    onClick={() =>
      onManagementSectionChange?.('reservations')
    }
    className={
      'min-w-0 px-1 rounded-md text-[10px] xl:text-xs font-bold whitespace-nowrap transition-colors ' +
      (managementSection === 'reservations'
        ? 'bg-white text-slate-900 shadow-sm'
        : 'text-white hover:bg-white/15')
    }
  >
    R&eacute;servations
  </button>

  <button
    type="button"
    role="tab"
    aria-selected={managementSection === 'agents'}
    onClick={() =>
      onManagementSectionChange?.('agents')
    }
    className={
      'min-w-0 px-1 rounded-md text-[10px] xl:text-xs font-bold whitespace-nowrap transition-colors ' +
      (managementSection === 'agents'
        ? 'bg-white text-slate-900 shadow-sm'
        : 'text-white hover:bg-white/15')
    }
  >
    Agents
  </button>

</div>



) : tab.key === 'dashboard' && showDashboardStatus ? (
      <div
        key={tab.key}
        className="flex-[4] min-w-[300px] max-w-[500px]"
      >
        {renderDashboardStatusTabs()}
      </div>
    ) : (
      <button
        type="button"
        key={tab.key}
        title={tab.label}
        aria-label={tab.label}
        aria-current={
          activeTab === tab.key ? 'page' : undefined
        }
        onClick={tab.onClick}
        className={
          (showManagementTabs ? 'hidden lg:flex ' : 'flex ') + 'relative flex-1 min-w-0 h-10 items-center justify-center gap-1 px-1 xl:px-2 rounded-lg text-[11px] xl:text-xs font-semibold whitespace-nowrap transition-colors duration-150 ' +
          (activeTab === tab.key
            ? 'bg-white/20 text-amber-300'
            : 'text-white/85 hover:bg-white/10 hover:text-white')
        }
      >
        <span className="shrink-0">
          {tab.icon}
        </span>

        <span
          className={
            showManagementTabs
    ? 'hidden 2xl:inline truncate'
    : showDashboardStatus
      ? 'hidden xl:inline truncate'
      : 'hidden lg:inline truncate'
          }
        >
          {tab.label}
        </span>

        {tab.key === 'notifications' &&
          notificationCount > 0 && (
          <span className="absolute -top-1 right-0 bg-red-500 text-white text-[9px] px-1 rounded-full">
            {notificationCount > 99
              ? '99+'
              : notificationCount}
          </span>
        )}
      </button>
    )

  )}
</nav>

    )}
  </div>

            {/* 2. PROFIL desktop */}
            {mounted && displayName && (
              <div className={(hasNavigation ? (showDashboardStatus ? 'hidden' : 'hidden 2xl:flex') : 'hidden lg:flex') + ' items-center gap-2 flex-shrink-0 mr-2'}>
                <div className="text-right max-w-[200px]">
                  <p className="text-sm font-semibold text-white truncate leading-tight">
                    {displayName}
                  </p>
                  <p className={`text-[10px] ${theme.profileEmail} truncate italic leading-tight`}>
                    {displayEmail}
                  </p>
                </div>
              </div>
            )}

            <div className={`hidden lg:block w-px h-8 ${theme.divider} mx-1`} />

            {/* 3. ICÔNES DESKTOP */}
            <div className={(hasNavigation ? 'hidden' : 'hidden lg:flex') + ' items-center gap-1.5 flex-shrink-0'}>
              <ActionButton
                onClick={onCatalogueToggle}
                icon={<BookOpen className="w-4 h-4 text-white" />}
                title="Catalogue"
                colorClass="bg-blue-600 hover:bg-blue-500"
                glowColor="bg-blue-400"
              />

              <ActionButton
                onClick={onMapToggle}
                icon={<MapPin className="w-4 h-4 text-white" />}
                title="Carte interactive"
                colorClass="bg-emerald-600 hover:bg-emerald-500"
                glowColor="bg-emerald-400"
              />

              <ActionButton
                onClick={onExportToggle}
                icon={<Download className="w-4 h-4 text-white" />}
                title="Exporter"
                colorClass="bg-violet-600 hover:bg-violet-500"
                glowColor="bg-violet-400"
                hidden="hidden md:block"
              />

              <ActionButton
                onClick={features?.canManageTeam ? onTeamManagementToggle : undefined}
                icon={<Users className="w-4 h-4 text-white" />}
                title="Gestion de l'équipe"
                colorClass="bg-orange-600 hover:bg-orange-500"
                glowColor="bg-orange-400"
                hidden="hidden md:block"
              />

              {/* ✅ Réservations : Chef Commercial, DG, PDG uniquement */}
              <ActionButton
                onClick={!onManagementSectionChange && canManageReservations ? onReservationsManagementToggle : undefined}
                icon={<ClipboardCheck className="w-4 h-4 text-white" />}
                title="Gestion des réservations"
                colorClass="bg-amber-600 hover:bg-amber-500"
                glowColor="bg-amber-400"
                hidden="hidden lg:block"
              />

                         

              {onNotificationsToggle && (
                <button
                  onClick={onNotificationsToggle}
                  className="group relative p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white transition-all duration-300 ease-out hover:scale-110 active:scale-95"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4 transition-transform duration-300 group-hover:rotate-12" />
                  {notificationCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-red-500 rounded-full text-[8px] font-bold text-white flex items-center justify-center">
                      {notificationCount > 99 ? '99+' : notificationCount}
                    </span>
                  )}
                </button>
              )}

              <button
                onClick={handleRefresh}
                className="group relative p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white/80 hover:text-white transition-all duration-300 ease-out hover:scale-110 active:scale-95"
                title="Actualiser"
              >
                <RefreshCw
                  className={`w-4 h-4 transition-transform duration-300 group-hover:rotate-180 ${
                    isRefreshing ? 'animate-spin' : ''
                  }`}
                />
              </button>

              <ActionButton
                onClick={isAdmin ? onAdminToggle : undefined}
                icon={<User className="w-4 h-4 text-white" />}
                title="Administration"
                colorClass="bg-fuchsia-600 hover:bg-fuchsia-500"
                glowColor="bg-fuchsia-400"
                hidden="hidden lg:block"
              />
            </div>

            <div className={`hidden sm:block w-px h-8 ${theme.divider} mx-1`} />

            {/* 4. AVATAR + DROPDOWN (desktop) */}
            {mounted && displayName && (
              <div className="hidden lg:block flex-shrink-0">
                <ProfileDropdown
                  userName={displayName}
                  userEmail={displayEmail}
                  userProfil={user?.profil || ''}
                  onLogout={handleLogoutClick}
                  onProfileClick={onProfileClick}
                  onChangePasswordClick={onChangePasswordClick}
                  onSettingsClick={() => router.push('/dashboard/parametres')}
                  onHelpClick={() => router.push('/dashboard/parametres')}
                  extraActions={hasNavigation ? extraActions.filter(action => !isNavigationDuplicate(action.id)) : []}
                />
              </div>
            )}

            {/* 5. BOUTON MENU MOBILE */}
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden flex-shrink-0 relative p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-all duration-300 active:scale-95"
              title="Menu"
              aria-label="Ouvrir le menu"
               aria-expanded={isMobileMenuOpen}
            >
              <Menu className="w-5 h-5" />
              {notificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-red-500 rounded-full text-[8px] font-bold text-white flex items-center justify-center">
                  {notificationCount > 99 ? '99+' : notificationCount}
                </span>
              )}
            </button>
          </div>
        </div>
      
        

      </header>

      {/* ✅ DRAWER MOBILE — Design épuré */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-[100]">
          {/* Overlay */}
          <div
            className="absolute inset-0 bg-black/50 animate-fadeIn"
            onClick={() => setIsMobileMenuOpen(false)}
          />

          {/* Panneau */}
          <div
            className="absolute top-0 right-0 h-full w-[85%] max-w-sm bg-slate-900 shadow-2xl flex flex-col animate-slideInRight"
          >
            {/* En-tête du drawer */}
            <div className="flex items-center justify-between p-4 border-b border-white/10 flex-shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold flex-shrink-0">
                  {displayName?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div className="min-w-0">
                  <p className="text-white font-semibold text-sm truncate">
                    {displayName || 'Utilisateur'}
                  </p>
                  <p className="text-white/50 text-xs truncate">
                    {displayEmail || ''}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsMobileMenuOpen(false)}
                className="p-2 rounded-lg hover:bg-white/10 text-white/70 hover:text-white transition"
                aria-label="Fermer le menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ✅ Contenu scrollable */}
            <div className="flex-1 overflow-y-auto overscroll-contain mobile-menu-scroll p-3">

              {hasNavigation && (
    <nav aria-label="Navigation principale" className="mb-4">
      <p className="text-[10px] uppercase tracking-wider text-white/40 font-bold px-3 mb-2">
        Navigation
      </p>

      <div className="space-y-1">
        {orderedNavigation.map(tab => (
          <button
            type="button"
            key={tab.key}
            aria-current={activeTab === tab.key ? 'page' : undefined}
            onClick={handleMobileAction(tab.onClick)}
            className={
              'w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors duration-150 ' +
              (activeTab === tab.key
                ? 'bg-white/15 text-amber-300'
                : 'text-white/90 hover:bg-white/10')
            }
          >
            <span className="shrink-0">{tab.icon}</span>
            <span className="flex-1 text-left">{tab.label}</span>
            {tab.key === 'notifications' && notificationCount > 0 && (
              <span className="bg-red-500 text-white rounded-full px-2 py-0.5 text-xs">
                {notificationCount > 99 ? '99+' : notificationCount}
              </span>
            )}
          </button>
        ))}
      </div>
    </nav>
  )}

  {/* Section Actions */}
              <p className="text-[10px] uppercase tracking-wider text-white/40 font-bold px-3 mb-1.5 mt-1">
                Actions
              </p>

              <div className="space-y-0.5 mb-4">
                {mobileMenuActions.filter(action => !isNavigationDuplicate(action.id)).map((action) => (
                  <button
                    key={action.id}
                    onClick={handleMobileAction(action.onClick)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-white/90 hover:text-white hover:bg-white/5 text-sm font-medium transition-colors duration-150 active:bg-white/10"
                  >
                    <span className="flex-shrink-0 text-white/60">{action.icon}</span>
                    <span className="flex-1 text-left truncate">{action.label}</span>
                    {action.badge !== undefined && action.badge > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 bg-red-500 text-white rounded-full text-[10px] font-bold flex items-center justify-center">
                        {action.badge > 99 ? '99+' : action.badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* Section Compte */}
              <p className="text-[10px] uppercase tracking-wider text-white/40 font-bold px-3 mb-1.5">
                Mon compte
              </p>

              <div className="space-y-0.5 mb-4">
                {onProfileClick && (
                  <button
                    onClick={handleMobileAction(onProfileClick)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-white/90 hover:text-white hover:bg-white/5 text-sm font-medium transition-colors duration-150 active:bg-white/10"
                  >
                    <User size={18} className="flex-shrink-0 text-white/60" />
                    <span>Mon profil</span>
                  </button>
                )}

                {onChangePasswordClick && (
                  <button
                    onClick={handleMobileAction(onChangePasswordClick)}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-white/90 hover:text-white hover:bg-white/5 text-sm font-medium transition-colors duration-150 active:bg-white/10"
                  >
                    <KeyRound size={18} className="flex-shrink-0 text-white/60" />
                    <span>Changer le mot de passe</span>
                  </button>
                )}

                {/* ✅ Paramètres : redirige vers la page dédiée */}
                <button
                  onClick={goToSettings}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-white/90 hover:text-white hover:bg-white/5 text-sm font-medium transition-colors duration-150 active:bg-white/10"
                >
                  <Settings size={18} className="flex-shrink-0 text-white/60" />
                  <span>Paramètres</span>
                </button>

                <button
                  onClick={goToSettings}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-white/90 hover:text-white hover:bg-white/5 text-sm font-medium transition-colors duration-150 active:bg-white/10"
                >
                  <HelpCircle size={18} className="flex-shrink-0 text-white/60" />
                  <span>Aide & Support</span>
                </button>
              </div>

              {/* Section Déconnexion */}
              <div className="pt-3 mt-2 border-t border-white/10">
                <button
                  onClick={handleLogoutClick}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 text-sm font-medium transition-colors duration-150 active:bg-red-500/20"
                >
                  <LogOut size={18} className="flex-shrink-0" />
                  <span>Se déconnecter</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <GdpNativePush />
      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
        onConfirm={() => {
          setIsLogoutModalOpen(false);
          onLogout();
        }}
        userName={displayName || 'Utilisateur'}
      />

      {/* ✅ Animations + scrollbar fine */}
      <style jsx global>{`
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slideInRight {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
        .animate-fadeIn {
          animation: fadeIn 0.2s ease-out;
        }
        .animate-slideInRight {
          animation: slideInRight 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .mobile-menu-scroll {
          scrollbar-width: thin;
          scrollbar-color: rgba(255, 255, 255, 0.15) transparent;
        }
        .mobile-menu-scroll::-webkit-scrollbar {
          width: 6px;
        }
        .mobile-menu-scroll::-webkit-scrollbar-track {
          background: transparent;
        }
        .mobile-menu-scroll::-webkit-scrollbar-thumb {
          background: rgba(255, 255, 255, 0.15);
          border-radius: 3px;
        }
        .mobile-menu-scroll::-webkit-scrollbar-thumb:hover {
          background: rgba(255, 255, 255, 0.25);
        }
      `}</style>
    </>
  );
}