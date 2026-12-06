'use client';

export const dynamic = 'force-dynamic';

// src/app/dashboard/superviseur/components/SupervisorHeader.tsx
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  Shield, Bell, User, LogOut, Settings,
  Menu, X, ChevronDown, MapPin, Calendar,
  LayoutDashboard, HelpCircle, ChevronRight,
  Users, BarChart3, Eye, CheckCircle, Clock, AlertCircle,
  Building, List, Plus, Globe, ImageIcon
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

// GDP_SUPERVISEUR_NOTIFICATIONS_V1
export type SupervisorView =
  | 'notifications'
  | 'dashboard'
  | 'map'
  | 'panneaux'
  | 'localisation'
  | 'reservations';   // ✅ AJOUT


interface SupervisorHeaderProps {
  user: any;
  activeView: SupervisorView;
  onViewChange: (view: SupervisorView) => void;
  panneaux?: any[];
}

// ─────────────────────────────────────────────
// Configuration centralisée des onglets
// → évite la duplication PC / mobile
// ─────────────────────────────────────────────
const NAV_ITEMS: {
  key: SupervisorView;
  label: string;
  shortLabel: string;
  icon: any;
}[] = [
    { key: 'dashboard', label: 'Tableau de bord', shortLabel: 'Tableau', icon: LayoutDashboard },
    { key: 'panneaux', label: 'Panneaux', shortLabel: 'Panneaux', icon: Building },
      { key: 'reservations', label: 'Affichage', shortLabel: 'Affich.', icon: ImageIcon },  // ✅ AJOUT

    { key: 'localisation', label: 'Enregistrement', shortLabel: 'Enreg.', icon: Globe },
    { key: 'map', label: 'Carte', shortLabel: 'Carte', icon: MapPin },
    { key: 'notifications', label: 'Notifications', shortLabel: 'Notif.', icon: Bell },
  ];

export default function SupervisorHeader({
  user,
  activeView,
  onViewChange,
  panneaux = [],
}: SupervisorHeaderProps) {
  const { logout } = useAuth();
  const router = useRouter();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  

  const getInitials = () => {
    const nom = user?.nom || '';
    const prenom = user?.prenom || '';
    if (nom && prenom) return `${nom.charAt(0)}${prenom.charAt(0)}`.toUpperCase();
    return nom?.charAt(0)?.toUpperCase() || 'U';
  };

  const getFullName = () => {
    const nom = user?.nom || '';
    const prenom = user?.prenom || '';
    if (nom && prenom) return `${nom} ${prenom}`;
    return nom || user?.email?.split('@')[0] || 'Utilisateur';
  };

  return (
    <>
      <header className="bg-gradient-to-r shrink-0 from-blue-900 via-blue-800 to-blue-900 shadow-2xl border-b border-blue-700/50 relative z-50">
        <div className="px-3 sm:px-4 md:px-6 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            {/* ───── Logo + Nom ───── */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink-0">
              <div className="relative shrink-0">
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white flex items-center justify-center border-2 border-amber-500/40 shadow-lg shadow-amber-500/20 overflow-hidden">
                  <Image
                    src="/icons/icon-192x192.png"
                    alt="GDP Logo"
                    width={44}
                    height={44}
                    className="object-contain w-full h-full"
                    priority
                  />
                </div>
                <div className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-400 rounded-full border-2 border-blue-900 animate-pulse" />
              </div>

              <div className="hidden sm:block min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight flex items-center gap-1.5">
                  <span className="text-amber-400">GDP</span>
                  <span className="text-white/60">|</span>
                  <span className="text-blue-100">Superviseur</span>
                </h1>
                <p className="text-[9px] text-blue-300 uppercase tracking-[0.15em] font-bold truncate">
                  {user?.profilLibelle || 'Gestion des panneaux'}
                </p>
              </div>

              <div className="sm:hidden">
                <h1 className="text-base font-bold text-white">
                  <span className="text-amber-400">GDP</span>
                </h1>
              </div>
            </div>

            {/* ───── Navigation centrale (md+) ───── */}
            <nav className="hidden md:flex items-center gap-1 bg-white/5 rounded-2xl p-1 border border-white/10">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => onViewChange(item.key)}
                    className={`flex items-center gap-2 px-3 lg:px-4 py-2 rounded-xl text-sm font-bold transition-all ${isActive
                        ? 'bg-white/20 text-white shadow-lg shadow-white/10'
                        : 'text-blue-200 hover:text-white hover:bg-white/10'
                      }`}
                    title={item.label}
                  >
                    <Icon size={16} />
                    {/* Tablette (md) : label court — PC (lg) : label complet */}
                    <span className="hidden lg:inline"><span className="inline-flex items-center justify-center gap-0.5">{item.label}{item.key === 'notifications' && <SupervisorUnreadBadge />}</span></span>
                    <span className="lg:hidden"><span className="inline-flex items-center justify-center gap-0.5">{item.shortLabel}{item.key === 'notifications' && <SupervisorUnreadBadge />}</span></span>
                  </button>
                );
              })}
            </nav>

            {/* ───── Actions droite ───── */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Notifications */}
              

              {/* Profil */}
              <div className="relative">
                <button
                  onClick={() => setIsProfileOpen(!isProfileOpen)}
                  className="flex items-center gap-2 px-2 sm:px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition group"
                >
                  <div className="w-8 h-8 rounded-full bg-amber-500/30 flex items-center justify-center border border-amber-400 shadow-lg shadow-amber-500/20 shrink-0">
                    <span className="text-sm font-bold text-amber-400">{getInitials()}</span>
                  </div>
                  <div className="hidden lg:block text-left min-w-0">
                    <p className="text-sm font-medium text-white leading-tight truncate max-w-[120px]">
                      {getFullName()}
                    </p>
                    <p className="text-[8px] text-blue-300 uppercase tracking-wider">
                      {user?.profilLibelle || 'Superviseur'}
                    </p>
                  </div>
                  <ChevronDown
                    size={14}
                    className="text-blue-300 group-hover:text-white transition hidden sm:block"
                  />
                </button>

                {isProfileOpen && (
                  <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden z-50">
                    <div className="p-4 border-b border-gray-100 bg-gradient-to-r from-blue-50 to-blue-100/50">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full bg-amber-500/20 flex items-center justify-center border-2 border-amber-400 shrink-0">
                          <span className="text-lg font-bold text-amber-600">{getInitials()}</span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-gray-800 truncate">{getFullName()}</p>
                          <p className="text-xs text-gray-500 truncate">{user?.email}</p>
                          <span className="text-[8px] bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-bold uppercase">
                            {user?.profilLibelle || 'Superviseur'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="p-2">
                      <button className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-gray-100 text-gray-700 transition text-sm">
                        <User size={16} className="text-gray-400" /> Mon profil
                      </button>
                      <button className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-gray-100 text-gray-700 transition text-sm">
                        <Settings size={16} className="text-gray-400" /> Paramètres
                      </button>
                      <button className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-gray-100 text-gray-700 transition text-sm">
                        <BarChart3 size={16} className="text-gray-400" /> Statistiques
                      </button>
                      <button className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-gray-100 text-gray-700 transition text-sm">
                        <HelpCircle size={16} className="text-gray-400" /> Aide & Support
                      </button>
                      <hr className="my-2 border-gray-200" />
                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-red-50 text-red-600 transition text-sm font-bold"
                      >
                        <LogOut size={16} /> Déconnexion
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Bouton burger (mobile) */}
              <button
                onClick={() => setIsMenuOpen(!isMenuOpen)}
                className="md:hidden p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition"
              >
                {isMenuOpen ? (
                  <X size={20} className="text-white" />
                ) : (
                  <Menu size={20} className="text-white" />
                )}
              </button>
            </div>
          </div>

          {/* ───── Barre de statut ───── */}
          
        </div>

        {/* ───── Menu Mobile (md-) ───── */}
        {isMenuOpen && (
          <div className="md:hidden bg-blue-900/95 backdrop-blur-sm border-t border-blue-700/30 p-4 space-y-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    onViewChange(item.key);
                    setIsMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition ${isActive
                      ? 'bg-white/20 text-white'
                      : 'text-blue-200 hover:text-white hover:bg-white/10'
                    }`}
                >
                  <Icon size={18} />
                  <span className="font-bold"><span className="inline-flex items-center justify-center gap-0.5">{item.label}{item.key === 'notifications' && <SupervisorUnreadBadge />}</span></span>
                </button>
              );
            })}

            <hr className="border-blue-700/30 my-2" />

            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-red-400 hover:text-red-300 hover:bg-red-500/10 transition"
            >
              <LogOut size={18} />
              <span className="font-bold">Déconnexion</span>
            </button>
          </div>
        )}
      </header>
    </>
  );
}

// GDP_SUPERVISOR_UNREAD_BADGE_V1

function SupervisorUnreadBadge() {

    const [count, setCount] = useState(0);

    useEffect(() => {

        let active = true;
        let busy = false;

        const controller = new AbortController();

        async function refresh() {

            if (!active || busy) return;

            busy = true;

            try {

                const response = await fetch(
                    '/api/commercials/notifications',
                    {
                        credentials: 'include',
                        cache: 'no-store',
                        signal: controller.signal
                    }
                );

                if (!response.ok) return;

                const result = await response.json();

                const candidates = [
                    result,
                    result.notifications,
                    result.data,
                    result.data?.notifications,
                    result.items
                ];

                const rows = candidates.find(
                    value => Array.isArray(value)
                );

                const total =
                    result.unreadCount ??
                    result.unread_count ??
                    result.data?.unreadCount;

                if (active) {

                    if (
                        total !== undefined &&
                        total !== null &&
                        Number.isFinite(Number(total))
                    ) {

                        setCount(Math.max(0, Number(total)));

                    } else if (rows) {

                        const unread = rows.filter(n => {

                            const value =
                                n.est_lu ??
                                n.is_read ??
                                n.isRead ??
                                n.read ??
                                n.lue;

                            return value === false ||
                                value === 0 ||
                                value === '0' ||
                                value === 'false';
                        });

                        setCount(unread.length);
                    }
                }

            } catch (error) {

                if (
                    active &&
                    !controller.signal.aborted
                ) {
                    console.warn(
                        '[GDP BADGE] Actualisation impossible'
                    );
                }

            } finally {
                busy = false;
            }
        }

        void refresh();

        const timer = window.setInterval(
            refresh,
            5000
        );

        window.addEventListener('focus', refresh);

        return () => {

            active = false;

            controller.abort();

            window.clearInterval(timer);

            window.removeEventListener(
                'focus',
                refresh
            );
        };

    }, []);

    if (count <= 0) return null;

    return (
        <span
            title={count + ' notifications non lues'}
            aria-label={count + ' notifications non lues'}
            className="inline-flex shrink-0 items-center justify-center min-w-[19px] h-[19px] px-1.5 ml-1 rounded-full bg-red-600 text-white text-[10px] font-bold leading-none shadow-sm"
        >
            {count > 99 ? '99+' : count}
        </span>
    );
}

