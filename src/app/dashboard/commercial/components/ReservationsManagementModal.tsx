'use client';

export const dynamic = 'force-dynamic';

// src/app/dashboard/commercial/components/ReservationsManagementModal.tsx
import React, { useState, useEffect } from 'react';
import {
  X,
  Calendar,
  Search,
  Loader2,
  RefreshCw,
  Building2,
  User,
  MapPin,
  Clock,
  CheckCircle,
  XCircle,
  Eye,
  Edit,
  Tv,
  Construction,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useAuth } from '@/context/AuthContext';
import { ProlongationModal } from './ProlongationModal';
import { ModificationModal } from './ModificationModal';

// ============================================
// TYPES
// ============================================
interface Reservation {
  id_reservation: number;
  numero_commande: string;
  date_creation: string;
  date_debut_campagne: string;
  date_fin_campagne: string;
  statut: string;
  notes: string | null;
  date_expiration: string | null;
  est_verrouille: number;
  date_verrouillage: string | null;
  photoCampagneUrl: string | null;
  videoCampagneUrl?: string | null;
  id_client: number;
  client_nom: string;
  client_email: string;
  client_telephone: string;
  client_ville: string;
  commercial_id: number;
  commercial_nom: string;
  commercial_prenom: string;
  commercial_email: string;
  id_ligne: number;
  id_face: number;
  ligne_date_debut: string;
  ligne_date_fin: string;
  prix_vente_net: number;
  statut_diffusion: string;
  face_orientation: string;
  id_panneau: number;
  panneau_nom: string;
  panneau_adresse: string;
  panneau_ville: string;
  panneau_commune: string;
  panneau_province: string;
  panneau_etat: string;
  jours_restants: number;
}

interface ReservationsManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  inline?: boolean;
}

type TabType = 'toutes' | 'desaffichage';

// ============================================
// HELPERS
// ============================================
function formatDate(dateStr: string | null): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
}

function formatDateTime(dateStr: string | null): string {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

function getStatutBadge(statut: string) {
  const styles: Record<string, { color: string; label: string }> = {
    'En attente': {
      color: 'bg-amber-100 text-amber-700 border-amber-300',
      label: '⏳ En attente',
    },
    ACTIVE: {
      color: 'bg-blue-100 text-blue-700 border-blue-300',
      label: '🔵 Active',
    },
    Confirmée: {
      color: 'bg-blue-100 text-blue-700 border-blue-300',
      label: '✅ Confirmée',
    },
    Diffusée: {
      color: 'bg-emerald-100 text-emerald-700 border-emerald-300',
      label: '📢 Diffusée',
    },
    Terminée: {
      color: 'bg-gray-100 text-gray-700 border-gray-300',
      label: '✔️ Terminée',
    },
    Expirée: {
      color: 'bg-red-100 text-red-700 border-red-300',
      label: '⏰ Expirée',
    },
    Annulée: {
      color: 'bg-red-100 text-red-700 border-red-300',
      label: '❌ Annulée',
    },
  };

  const style = styles[statut] || {
    color: 'bg-gray-100 text-gray-700 border-gray-300',
    label: statut,
  };

  return (
    <span
      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${style.color}`}
    >
      {style.label}
    </span>
  );
}

// ============================================
// CONTENU PARTAGÉ
// ============================================
interface ContentProps {
  onClose: () => void;
  inline: boolean;
}

function ReservationsContent({ onClose, inline }: ContentProps) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<TabType>('toutes');

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statutFilter, setStatutFilter] = useState('TOUS');

  // GDP_RESERVATIONS_FILTERS_V1

  const [filterMode, setFilterMode] =
    useState<'toutes' | 'agent' | 'client'>('toutes');

  const [agentFilter, setAgentFilter] =
    useState('TOUS');

  const [clientFilter, setClientFilter] =
    useState('TOUS');

  const [viewMode, setViewMode] =
    useState<'grid' | 'list'>('grid');

  const [detailReservation, setDetailReservation] =
    useState<Reservation | null>(null);

  const [loadError, setLoadError] =
    useState('');

  useEffect(() => {

    if (!detailReservation) return;

    const close = (event: KeyboardEvent) => {

      if (event.key === 'Escape') {
        setDetailReservation(null);
      }
    };

    window.addEventListener('keydown', close);

    return () =>
      window.removeEventListener('keydown', close);

  }, [detailReservation]);

  const [isProlongationOpen, setIsProlongationOpen] = useState(false);
  const [isModificationOpen, setIsModificationOpen] = useState(false);
  const [
    selectedReservationForProlongation,
    setSelectedReservationForProlongation,
  ] = useState<any>(null);
  const [
    selectedReservationForModification,
    setSelectedReservationForModification,
  ] = useState<any>(null);

  // ============================================
  // FETCH onglet 1
  // ============================================
  const fetchReservations = async () => {
    setLoading(true);
    try {
      setLoadError('');
      const params = new URLSearchParams();
      params.set('_ts', String(Date.now()));

      const response = await fetch(
        `/api/commercials/reservations-manage?${params.toString()}`,
        { credentials: 'include', cache: 'no-store' }
      );
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(`Chargement impossible (HTTP ${response.status})`);
      }

      if (!Array.isArray(data.data)) throw new Error('Format de reservations invalide');
      setReservations(data.data);
    } catch (error) {
      console.error('Erreur chargement reservations:', error);
      setLoadError(
        error instanceof Error
          ? error.message
          : 'Impossible de charger les reservations. Actualisez la liste.'
      );
    } finally {
      setLoading(false);
    }
  };

  // ============================================
  // EFFECTS
  // ============================================
  useEffect(() => {
    if (user && activeTab === 'toutes') fetchReservations();
  }, [activeTab, user]);

  // ============================================
  // STATS
  // ============================================
  const normalizeSearch = (value: unknown) =>
    String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const agents = React.useMemo(() => {

    const map = new Map<string, string>();

    for (const resa of reservations) {

      if (!resa.commercial_id) continue;

      const name = [
        resa.commercial_prenom,
        resa.commercial_nom
      ].filter(Boolean).join(' ').trim();

      map.set(
        String(resa.commercial_id),
        name || 'Agent ' + resa.commercial_id
      );
    }

    return Array.from(map.entries()).sort(
      (a, b) => a[1].localeCompare(b[1], 'fr')
    );

  }, [reservations]);

  const clients = React.useMemo(() => {

    const map = new Map<string, string>();

    for (const resa of reservations) {

      if (!resa.id_client) continue;

      map.set(
        String(resa.id_client),
        resa.client_nom || 'Client ' + resa.id_client
      );
    }

    return Array.from(map.entries()).sort(
      (a, b) => a[1].localeCompare(b[1], 'fr')
    );

  }, [reservations]);

  const filteredReservations = React.useMemo(() => {

    const words = normalizeSearch(searchTerm)
      .split(/\s+/)
      .filter(Boolean);

    return reservations.filter(resa => {

      if (
        statutFilter !== 'TOUS' &&
        normalizeSearch(resa.statut) !==
          normalizeSearch(statutFilter)
      ) {
        return false;
      }

      if (
        filterMode === 'agent' &&
        agentFilter !== 'TOUS' &&
        String(resa.commercial_id) !== agentFilter
      ) {
        return false;
      }

      if (
        filterMode === 'client' &&
        clientFilter !== 'TOUS' &&
        String(resa.id_client) !== clientFilter
      ) {
        return false;
      }

      const searchable = normalizeSearch([
        resa.numero_commande,
        resa.client_nom,
        resa.client_email,
        resa.commercial_nom,
        resa.commercial_prenom,
        resa.panneau_nom,
        resa.face_orientation,
        resa.panneau_adresse,
        resa.statut
      ].join(' '));

      return words.every(
        word => searchable.includes(word)
      );

    });

  }, [
    reservations,
    searchTerm,
    statutFilter,
    filterMode,
    agentFilter,
    clientFilter
  ]);

  const stats = {
    total: reservations.length,
    enAttente: reservations.filter((r) => r.statut === 'En attente').length,
    actives: reservations.filter(
      (r) => r.statut === 'ACTIVE' || r.statut === 'Confirmée'
    ).length,
    expirees: reservations.filter((r) => r.statut === 'Expirée').length,
  };

  const canProlonger = (resa: Reservation): boolean => {
    return (
      resa.jours_restants > 14 &&
      (resa.statut === 'ACTIVE' || resa.statut === 'Confirmée')
    );
  };

  const canModifier = (resa: Reservation): boolean => {
    return ['ADMIN', 'SUPER_ADMIN'].includes(user?.profil || '') ||
      resa.est_verrouille !== 1 || resa.statut !== 'ACTIVE';
  };

  return (
    <>
      {/* HEADER */}
      <div className={inline ? "hidden" : "bg-gradient-to-r from-[#00539B] to-[#0077cc] px-3 sm:px-4 md:px-6 py-2.5 sm:py-3 md:py-3.5 flex items-center justify-between flex-shrink-0"}>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 bg-white/20 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0">
            <Calendar className="w-4 h-4 sm:w-4.5 sm:h-4.5 md:w-5 md:h-5 text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-[9px] sm:text-[10px] font-bold text-blue-200 uppercase tracking-wider truncate">
              Gestion des réservations
            </p>
            <h2 className="text-sm sm:text-base md:text-lg font-bold text-white truncate">
              Mes réservations
            </h2>
          </div>
        </div>
        {!inline && (
          <button
            onClick={onClose}
            className="p-1.5 sm:p-2 bg-white/20 hover:bg-red-500 rounded-lg transition flex-shrink-0"
            title="Fermer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
          </button>
        )}
      </div>

      {/* ONGLETS */}
      <div className="flex border-b border-gray-200 bg-white flex-shrink-0">
        <button
          onClick={() => setActiveTab('toutes')}
          className={`
            flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5
            text-[11px] sm:text-xs font-bold transition relative
            ${
              activeTab === 'toutes'
                ? 'text-blue-700 bg-blue-50'
                : 'text-gray-500 hover:bg-gray-50'
            }
          `}
        >
          <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
          <span className="truncate">Réservations</span>
          {reservations.length > 0 && activeTab === 'toutes' && (
            <span className="hidden sm:inline-block ml-1 px-1.5 py-0.5 bg-blue-600 text-white rounded-full text-[9px] font-bold">
              {reservations.length}
            </span>
          )}
          {activeTab === 'toutes' && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600" />
          )}
        </button>
        <button
          onClick={() => setActiveTab('desaffichage')}
          className={`
            flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5
            text-[11px] sm:text-xs font-bold transition relative
            ${
              activeTab === 'desaffichage'
                ? 'text-orange-700 bg-orange-50'
                : 'text-gray-500 hover:bg-gray-50'
            }
          `}
        >
          <Tv className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
          <span className="truncate">À désafficher</span>
          {activeTab === 'desaffichage' && (
            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500" />
          )}
        </button>
      </div>

      {/* ONGLET 1 : TOUTES */}
      {activeTab === 'toutes' && (
        <>
          {/* STATS */}
          

          

          

          {/* GDP_RESERVATIONS_COMPACT_V3 */}

          <div className="bg-white border-b border-gray-200 px-2 sm:px-3 py-1.5 shrink-0">

            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">

              {/* TOUTES */}

              <button
                type="button"
                aria-pressed={filterMode === 'toutes'}
                onClick={() => {
                  setFilterMode('toutes');
                  setAgentFilter('TOUS');
                  setClientFilter('TOUS');
                  setStatutFilter('TOUS');
                }}
                className={
                  'h-8 px-2 sm:px-3 rounded-md text-[11px] sm:text-xs font-bold transition ' +
                  (filterMode === 'toutes'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-blue-50')
                }
              >
                Toutes
              </button>

              {/* SELECTION DIRECTE AGENT */}

              <div className="relative min-w-0">

                <select
                  aria-label="Filtrer par agent"
                  title="Filtrer par agent"
                  value={filterMode === 'agent' ? agentFilter : ''}
                  onChange={e => {
                    setFilterMode('agent');
                    setAgentFilter(e.target.value);
                    setClientFilter('TOUS');
                    setStatutFilter('TOUS');
                  }}
                  className={
                    'h-8 max-w-[145px] sm:max-w-[210px] rounded-md px-2 border text-[11px] sm:text-xs font-semibold cursor-pointer outline-none ' +
                    (filterMode === 'agent'
                      ? 'bg-blue-50 border-blue-400 text-blue-700'
                      : 'bg-gray-50 border-gray-200 text-gray-700')
                  }
                >

                  <option value="" disabled>
                    Par agent
                  </option>

                  <option value="TOUS">
                    Tous les agents
                  </option>

                  {agents.map(([id, name]) => (

                    <option key={id} value={id}>
                      {name}
                    </option>

                  ))}

                </select>

              </div>

              {/* SELECTION DIRECTE CLIENT */}

              <div className="relative min-w-0">

                <select
                  aria-label="Filtrer par client"
                  title="Filtrer par client"
                  value={filterMode === 'client' ? clientFilter : ''}
                  onChange={e => {
                    setFilterMode('client');
                    setClientFilter(e.target.value);
                    setAgentFilter('TOUS');
                    setStatutFilter('TOUS');
                  }}
                  className={
                    'h-8 max-w-[145px] sm:max-w-[210px] rounded-md px-2 border text-[11px] sm:text-xs font-semibold cursor-pointer outline-none ' +
                    (filterMode === 'client'
                      ? 'bg-blue-50 border-blue-400 text-blue-700'
                      : 'bg-gray-50 border-gray-200 text-gray-700')
                  }
                >

                  <option value="" disabled>
                    Par client
                  </option>

                  <option value="TOUS">
                    Tous les clients
                  </option>

                  {clients.map(([id, name]) => (

                    <option key={id} value={id}>
                      {name}
                    </option>

                  ))}

                </select>

              </div>

              {/* RECHERCHE COMPACTE */}

              <div className="relative flex-1 min-w-0 sm:min-w-[100px] max-w-[210px]">

                <Search
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none"
                />

                <input
                  type="search"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Rechercher..."
                  aria-label="Rechercher une reservation"
                  className="w-full h-8 pl-7 pr-2 rounded-md border border-gray-200 bg-gray-50 text-[11px] sm:text-xs outline-none focus:border-blue-500"
                />

              </div>

              {/* NOMBRE DE RESULTATS */}

              <span className="text-[10px] sm:text-xs text-gray-500 whitespace-nowrap tabular-nums">

                {filteredReservations.length}
                {' / '}
                {reservations.length}

              </span>

              {/* COLONNES */}

              <button
                type="button"
                title="Affichage en colonnes"
                aria-label="Affichage en colonnes"
                aria-pressed={viewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                className={
                  'h-8 w-8 flex items-center justify-center rounded-md transition ' +
                  (viewMode === 'grid'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600')
                }
              >

                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <rect x="3" y="3" width="7" height="7" rx="1" />
                  <rect x="14" y="3" width="7" height="7" rx="1" />
                  <rect x="3" y="14" width="7" height="7" rx="1" />
                  <rect x="14" y="14" width="7" height="7" rx="1" />
                </svg>

              </button>

              {/* LIGNES */}

              <button
                type="button"
                title="Affichage en lignes"
                aria-label="Affichage en lignes"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={
                  'h-8 w-8 flex items-center justify-center rounded-md transition ' +
                  (viewMode === 'list'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600')
                }
              >

                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M8 6h13 M8 12h13 M8 18h13" />
                  <path d="M3 6h1 M3 12h1 M3 18h1" />
                </svg>

              </button>

              {/* REINITIALISATION */}

              <button
                type="button"
                title="Reinitialiser les filtres"
                aria-label="Reinitialiser les filtres"
                onClick={() => {
                  setFilterMode('toutes');
                  setAgentFilter('TOUS');
                  setClientFilter('TOUS');
                  setStatutFilter('TOUS');
                  setSearchTerm('');
                }}
                className="h-8 w-8 flex items-center justify-center bg-gray-100 text-gray-600 hover:bg-gray-200 rounded-md"
              >

                <X className="w-4 h-4" />

              </button>

              {/* ACTUALISATION */}

              <button
                type="button"
                title="Actualiser"
                aria-label="Actualiser"
                disabled={loading}
                onClick={fetchReservations}
                className="h-8 w-8 flex items-center justify-center bg-gray-100 text-gray-600 hover:bg-blue-50 rounded-md disabled:opacity-50"
              >

                <RefreshCw
                  className={
                    'w-3.5 h-3.5 ' +
                    (loading ? 'animate-spin' : '')
                  }
                />

              </button>

            </div>

            {loadError && (

              <p className="mt-1 text-[11px] text-red-600">
                {loadError}
              </p>

            )}

          </div>




          {/* FILTRES */}
          <div className="px-2 sm:px-3 md:px-4 py-2 sm:py-3 border-b border-gray-200 flex-shrink-0">
            
          </div>

          {/* LISTE */}
          <div
            className={`${
              'flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain'
            } p-1.5 sm:p-2`}
          >
            {loading ? (
              <div className="flex flex-col items-center justify-center py-12">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                <p className="text-sm text-gray-500 mt-2">
                  Chargement des réservations...
                </p>
              </div>
            ) : filteredReservations.length === 0 ? (
              <div className="text-center py-12">
                <Calendar className="w-14 h-14 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500 font-bold text-sm">
                  Aucune réservation trouvée
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  {searchTerm || statutFilter !== 'TOUS'
                    ? 'Essayez de modifier vos filtres'
                    : 'Aucune réservation pour le moment'}
                </p>
              </div>
            ) : (
              <div className={
                viewMode === 'grid'
                  ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2 sm:gap-3 items-stretch'
                  : 'grid grid-cols-1 gap-2'
              }>
                {filteredReservations.map((resa) => {
                  const peutProlonger = canProlonger(resa);
                  const peutModifier = canModifier(resa);

                  return (
                    <div
                      key={resa.id_ligne}
                      className="border border-gray-200 rounded-xl p-2 sm:p-3 hover:shadow-md hover:border-blue-300 transition bg-white min-w-0 h-full"
                    >
                      <div className={
                        viewMode === 'grid'
                          ? 'grid grid-cols-2 gap-2 sm:gap-3 h-full content-start min-w-0'
                          : 'grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2 items-center min-w-0'
                      }>
                        <div className="min-w-0">
        <p className="font-bold text-xs sm:text-sm text-gray-800 break-words">
            {resa.client_nom || 'Client'}
        </p>
    </div>

    <div className="min-w-0">
        <p className="text-[11px] sm:text-xs font-bold text-blue-700 break-words leading-tight"
           title={[resa.commercial_prenom, resa.commercial_nom].filter(Boolean).join(' ')}
        >
            {[resa.commercial_prenom, resa.commercial_nom]
                .filter(Boolean)
                .join(' ') || 'Agent non renseigne'}
        </p>
    </div>

                        

                        <div className="flex items-center gap-1.5 min-w-0">
                          <MapPin className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-400 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[11px] sm:text-xs font-semibold text-gray-800 break-words">
{gdpReservationPanelName(resa.panneau_nom, resa.face_orientation)}
</p>
                            <p className="text-[9px] sm:text-[10px] text-gray-400 break-words">
{gdpReservationTroncon(resa.panneau_adresse)}
</p>
                          </div>
                        </div>

                        

                        <div className="flex items-center gap-1.5 min-w-0">
                          <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gray-400 flex-shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[11px] sm:text-xs text-gray-700 break-words">
                              {formatDate(resa.date_debut_campagne)} →{' '}
                              {formatDate(resa.date_fin_campagne)}
                            </p>
                            
                          </div>
                        </div>

                        

                        <div className="col-span-full flex items-center flex-wrap gap-2 justify-end pt-2 border-t border-gray-100">
                          <button
                            className="p-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg transition"
                            type="button"
                            onClick={() => setDetailReservation(resa)}
                            title="Voir details"
                            aria-label="Voir details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              setSelectedReservationForProlongation(resa);
                              setIsProlongationOpen(true);
                            }}
                            disabled={!peutProlonger}
                            className={`
                              p-1.5 rounded-lg transition
                              ${
                                peutProlonger
                                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-600'
                                  : 'bg-gray-100 text-gray-300 cursor-not-allowed'
                              }
                            `}
                            title={
                              peutProlonger
                                ? 'Prolonger la réservation'
                                : `Prolongation impossible (${resa.jours_restants}j restants)`
                            }
                          >
                            <Calendar className="w-3.5 h-3.5" />
                          </button>

                          <button
                            onClick={() => {
                              setSelectedReservationForModification(resa);
                              setIsModificationOpen(true);
                            }}
                            disabled={!peutModifier}
                            className={`
                              p-1.5 rounded-lg transition
                              ${
                                peutModifier
                                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-600'
                                  : 'bg-gray-100 text-gray-300 cursor-not-allowed'
                              }
                            `}
                            title={
                              peutModifier
                                ? 'Modifier la réservation'
                                : 'Réservation verrouillée'
                            }
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        

    {!String(resa.photoCampagneUrl || '').trim() && !String(resa.videoCampagneUrl || '').trim() && (

      <button
        type="button"
        title="Supprimer la reservation"
        aria-label="Supprimer la reservation"
        className="p-1.5 sm:p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-50"
        onClick={async event => {

          const button = event.currentTarget;

          if (button.disabled) return;

          if (!window.confirm(
            'Supprimer definitivement cette reservation sans photo ?'
          )) return;

          button.disabled = true;

          try {

            const response = await fetch(
              '/api/commercials/reservations-manage?id_reservation=' +
              encodeURIComponent(String(resa.id_reservation)),
              {
                method: 'DELETE',
                credentials: 'include'
              }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {

              throw new Error(
                data.error || 'Suppression impossible'
              );
            }

            await fetchReservations();

          } catch (error: any) {

            window.alert(
              error.message || 'Erreur de suppression'
            );

          } finally {

            button.disabled = false;
          }

        }}
      >

        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 6h18 M8 6V4h8v2 M19 6l-1 14H6L5 6 M10 10v6 M14 10v6" />
        </svg>

      </button>

    )}

</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* ============================================ */}
      {/* ONGLET 2 : À DÉSAFFICHER — MESSAGE INFO */}
      {/* ============================================ */}
      {activeTab === 'desaffichage' && (
        <div
          className={`${
            'flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain'
          } flex items-center justify-center p-4 sm:p-6 md:p-10`}
        >
          <div className="max-w-lg w-full text-center">
            {/* Icône */}
            <div className="mx-auto w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-orange-100 to-orange-200 flex items-center justify-center mb-4 sm:mb-6 shadow-lg">
              <Construction className="w-10 h-10 sm:w-12 sm:h-12 text-orange-600" />
            </div>

            {/* Titre */}
            <h3 className="text-lg sm:text-xl md:text-2xl font-bold text-gray-900 mb-2">
              Fonctionnalité à venir
            </h3>

            {/* Sous-titre */}
            <p className="text-sm sm:text-base text-gray-600 mb-1">
              La gestion du désaffichement des panneaux sera disponible
            </p>
            <p className="text-sm sm:text-base font-bold text-orange-600 mb-4">
              dans la prochaine version de l'application.
            </p>

            {/* Info */}
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 border border-blue-200 rounded-lg text-xs sm:text-sm text-blue-800">
              <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
              Restez connecté pour les prochaines mises à jour
            </div>

            {/* Bouton retour */}
            <div className="mt-6">
              <button
                onClick={() => setActiveTab('toutes')}
                className="px-5 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg font-bold text-sm transition shadow-md hover:shadow-lg"
              >
                Retour aux réservations
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FOOTER */}
      <div className="px-3 sm:px-4 md:px-6 py-2 sm:py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-between flex-shrink-0">
        <div className="text-[10px] sm:text-xs text-gray-500">
          {activeTab === 'toutes'
            ? `${filteredReservations.length} ligne(s) de reservation`
            : 'Bientôt disponible'}
        </div>
        {!inline && (
          <button
            onClick={onClose}
            className="px-3 sm:px-5 py-1.5 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg font-bold text-xs sm:text-sm transition"
          >
            Fermer
          </button>
        )}
      </div>

      

      {detailReservation && (

        <div
          role="presentation"
          className="fixed inset-0 z-[10000] bg-black/60 flex items-center justify-center p-3"
          onClick={() => setDetailReservation(null)}
        >

          <section
            role="dialog"
            aria-modal="true"
            aria-label="Details de la reservation"
            onClick={e => e.stopPropagation()}
            className="bg-white rounded-xl shadow-2xl w-full max-w-xl max-h-[90dvh] overflow-y-auto"
          >

            <div className="flex items-center justify-between p-3 sm:p-4 border-b">

              <div className="min-w-0">

                

                <p className="text-xs text-gray-500 break-words">
                  {detailReservation.client_nom}
                </p>

              </div>

              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setDetailReservation(null)}
                className="p-2 rounded-lg hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>

            </div>

            <div className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-2">

              {[
                ['Client', detailReservation.client_nom],
                ['Agent', [
                  detailReservation.commercial_prenom,
                  detailReservation.commercial_nom
                ].filter(Boolean).join(' ')],
                ['Panneau', gdpReservationPanelName(
        detailReservation.panneau_nom,
        detailReservation.face_orientation
    )],
                ['Debut', formatDate(
                  detailReservation.ligne_date_debut ||
                  detailReservation.date_debut_campagne
                )],
                ['Fin', formatDate(
                  detailReservation.ligne_date_fin ||
                  detailReservation.date_fin_campagne
                )],
                ['Statut', detailReservation.statut],
                
                ['Tron\u00e7on', gdpReservationTroncon(detailReservation.panneau_adresse)],
                ['Notes', detailReservation.notes]
              ].map(([label, value]) => (

                <div
                  key={label}
                  className="rounded-lg bg-gray-50 border border-gray-100 p-3 min-w-0"
                >

                  <p className="text-[10px] font-semibold text-gray-500 uppercase">
                    {label}
                  </p>

                  <p className="text-sm font-semibold text-gray-800 break-words">
                    {value || '-'}
                  </p>

                </div>

              ))}

            </div>

            <div className="p-3 border-t flex justify-end">

              <button
                type="button"
                onClick={() => setDetailReservation(null)}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold"
              >
                Fermer
              </button>

            </div>

          </section>

        </div>

      )}


      {/* Modals internes */}
      <ProlongationModal
        isOpen={isProlongationOpen}
        onClose={() => {
          setIsProlongationOpen(false);
          setSelectedReservationForProlongation(null);
        }}
        onSuccess={fetchReservations}
        reservation={selectedReservationForProlongation}
      />

      <ModificationModal
        isOpen={isModificationOpen}
        onClose={() => {
          setIsModificationOpen(false);
          setSelectedReservationForModification(null);
        }}
        onSuccess={fetchReservations}
        reservation={selectedReservationForModification}
      />
    </>
  );
}

// ============================================
// WRAPPER : modal OU inline
// ============================================
export function ReservationsManagementModal({
  isOpen,
  onClose,
  inline = false,
}: ReservationsManagementModalProps) {
  if (inline) {
    if (!isOpen) return null;
    return (
      <div className="bg-white rounded-xl shadow-sm ring-1 ring-slate-200 overflow-hidden flex flex-col flex-1 min-h-0 w-full">
        <ReservationsContent onClose={onClose} inline={true} />
      </div>
    );
  }

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-0 sm:p-2 md:p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-white rounded-none sm:rounded-2xl shadow-2xl w-full h-full sm:h-[95dvh] md:h-[90dvh] min-h-0 max-w-full sm:max-w-3xl md:max-w-5xl lg:max-w-7xl flex flex-col overflow-hidden"
      >
        <ReservationsContent onClose={onClose} inline={false} />
      </motion.div>
    </div>
  );
}
// GDP_RESERVATIONS_HIDE_MONEY_V2



// GDP_RESERVATIONS_PANEL_SENS_TRONCON_V5

function gdpReservationPanelName(
    name: unknown,
    orientation: unknown
): string {

    const panneau = String(name ?? '').trim()
        || 'Panneau non renseign\u00e9';

    const sens = String(orientation ?? '').trim();

    if (!sens || /^(N\/A|NULL|UNDEFINED)$/i.test(sens)) {
        return panneau;
    }

    return panneau + ' (' + sens + ')';
}

function gdpReservationTroncon(
    address: unknown
): string {

    const parts = String(address ?? '')
        .split('/')
        .map(part => part.trim())
        .filter(Boolean);

    const troncon = parts.find(
        part => /^tron[c\u00e7]on\b/i.test(part)
    ) || '';

    if (troncon) {
        return troncon;
    }

    const first = parts[0] || '';

    if (
        !first ||
        /^(commune|ville|province|pays|adresse|kinshasa|r\u00e9publique|rdc)\b/i.test(first)
    ) {
        return '';
    }

    if (parts.length < 2) {
        return '';
    }

    return 'Tron\u00e7on ' + first;
}



// GDP_RESERVATIONS_HIDE_CMD_EMAIL_V6

// GDP_RESERVATIONS_CLIENT_AGENT_BLUE_V7
