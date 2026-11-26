'use client';

// src/app/dashboard/superviseur/components/ReservationsManager.tsx
import { useState, useEffect, useMemo } from 'react';
import {
  Search, RefreshCw, Calendar, MapPin, Building,
  User, Image as ImageIcon, ChevronDown, X, Upload, Clock, AlertTriangle,
  RefreshCcw, Compass
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface Reservation {
  id_reservation: number;
  numero_commande: string;
  dateDebut: string;
  dateFin: string;
  statut: string;
  notes: string | null;
  dateCreation: string;
  date_expiration: string | null;
  photoCampagneUrl: string | null;
  validation_chef_commercial: number | null;
  validation_superviseur: number | null;
  client_nom: string;
  id_client: number;
  client_telephone: string | null;
  commercial_nom: string | null;
  commercial_id: number | null;
  commercial_email: string | null;
  id_ligne: number;
  id_face: number;
  prix_vente_net: number;
  statut_diffusion: string;
  orientation: string;
  panneau_nom: string;
  id_panneau: number;
  panneau_adresse: string;
  statut_display?: string;
  isExpired?: boolean;
  dateCreationFormatted?: string;
  dateExpirationFormatted?: string;
}

interface Panneau {
  id_panneau: number;
  nom: string;
  adresse: string;
  faces?: any[];
}

type ReservationCategory = 'active_sans_photo' | 'active_avec_photo' | 'expiree';

export default function ReservationsManager({ user }: { user: any }) {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [panneaux, setPanneaux] = useState<Panneau[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filtres
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPanneauId, setSelectedPanneauId] = useState<number | null>(null);
  const [showPanneauDropdown, setShowPanneauDropdown] = useState(false);
  const [statutFilter, setStatutFilter] = useState<string>('tous');
  const [onlyWithoutPhoto, setOnlyWithoutPhoto] = useState(false);

  // Upload photo
  const [photoModal, setPhotoModal] = useState<{ open: boolean; reservation: Reservation | null }>({
    open: false,
    reservation: null,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  // ============ CHARGEMENT ============
  const loadReservations = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/superviseurs/reservations/all');
      const json = await res.json();

      let data: Reservation[] = [];
      if (json.success && Array.isArray(json.data)) {
        data = json.data;
      } else if (json.success && Array.isArray(json.reservations)) {
        data = json.reservations;
      } else if (Array.isArray(json)) {
        data = json;
      }

      setReservations(data);
    } catch (err) {
      console.error('❌ Erreur chargement réservations:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadPanneaux = async () => {
    try {
      const res = await fetch('/api/panneaux');
      const json = await res.json();
      if (Array.isArray(json)) {
        setPanneaux(json);
      } else if (json.success && Array.isArray(json.data)) {
        setPanneaux(json.data);
      }
    } catch (err) {
      console.error('❌ Erreur chargement panneaux:', err);
    }
  };

  const refreshAll = async () => {
    setRefreshing(true);
    await Promise.all([loadReservations(), loadPanneaux()]);
    setRefreshing(false);
  };

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ============ CATÉGORISATION ============
  const isReservationExpired = (r: Reservation): boolean => {
    const now = new Date();
    const dateFin = new Date(r.dateFin);
    const statutExpire = ['Terminée', 'Expirée', 'Annulée'].includes(r.statut || '');
    return dateFin < now || statutExpire;
  };

  const getCategory = (r: Reservation): ReservationCategory => {
    const expired = isReservationExpired(r);
    const hasPhoto = !!r.photoCampagneUrl;
    if (expired) return 'expiree';
    if (!hasPhoto) return 'active_sans_photo';
    return 'active_avec_photo';
  };

  // ============ FILTRAGE + TRI ============
  const filteredReservations = useMemo(() => {
    const filtered = reservations.filter((r) => {
      if (selectedPanneauId && r.id_panneau !== selectedPanneauId) return false;
      if (statutFilter !== 'tous' && r.statut_display !== statutFilter && r.statut !== statutFilter) return false;
      if (onlyWithoutPhoto && r.photoCampagneUrl) return false;

      if (searchTerm.trim()) {
        const term = searchTerm.toLowerCase();
        const match =
          r.numero_commande?.toLowerCase().includes(term) ||
          r.client_nom?.toLowerCase().includes(term) ||
          r.panneau_nom?.toLowerCase().includes(term) ||
          r.orientation?.toLowerCase().includes(term) ||
          r.commercial_nom?.toLowerCase().includes(term);
        if (!match) return false;
      }
      return true;
    });

    const categoryOrder: Record<ReservationCategory, number> = {
      active_sans_photo: 0,
      active_avec_photo: 1,
      expiree: 2,
    };

    return filtered.sort((a, b) => {
      const catA = categoryOrder[getCategory(a)];
      const catB = categoryOrder[getCategory(b)];
      if (catA !== catB) return catA - catB;
      return new Date(a.dateFin).getTime() - new Date(b.dateFin).getTime();
    });
  }, [reservations, selectedPanneauId, statutFilter, searchTerm, onlyWithoutPhoto]);

  const filteredPanneauxForSearch = useMemo(() => {
    if (!searchTerm.trim()) return panneaux;
    const term = searchTerm.toLowerCase();
    return panneaux.filter(
      (p) =>
        p.nom?.toLowerCase().includes(term) ||
        p.adresse?.toLowerCase().includes(term)
    );
  }, [panneaux, searchTerm]);

  // ============ UPLOAD PHOTO ============
  const handlePhotoUpload = async (reservation: Reservation, file: File) => {
    try {
      setUploadingPhoto(true);
      const isReplacement = !!reservation.photoCampagneUrl;

      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'photo');
      formData.append('reservationId', String(reservation.id_reservation));

      const uploadRes = await fetch(
        `/api/superviseurs/reservations/${reservation.id_reservation}/upload`,
        { method: 'POST', body: formData }
      );

      const uploadJson = await uploadRes.json();
      if (!uploadRes.ok || !uploadJson.success) {
        throw new Error(uploadJson.error || 'Erreur upload');
      }

      let message = isReplacement
        ? '✅ Photo remplacée avec succès !'
        : '✅ Photo ajoutée avec succès';

      if (uploadJson.datesModifiees) {
        message += `\n\n⚠️ Les dates ont été décalées de ${uploadJson.retardJours} jour(s) en raison du retard.`;
      }

      alert(message);

      await loadReservations();
      setPhotoModal({ open: false, reservation: null });
      setPhotoPreview(null);
    } catch (err) {
      console.error('❌ Erreur upload photo:', err);
      alert('❌ Erreur: ' + (err as Error).message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => setPhotoPreview(ev.target?.result as string);
    reader.readAsDataURL(file);

    if (photoModal.reservation) {
      handlePhotoUpload(photoModal.reservation, file);
    }
  };

  const openPhotoModal = (reservation: Reservation) => {
    setPhotoPreview(null);
    setPhotoModal({ open: true, reservation });
  };

  // ============ STATS ============
  const stats = useMemo(() => {
    const activesSansPhoto = reservations.filter((r) => {
      const expired = isReservationExpired(r);
      return !expired && !r.photoCampagneUrl;
    }).length;

    const activesAvecPhoto = reservations.filter((r) => {
      const expired = isReservationExpired(r);
      return !expired && !!r.photoCampagneUrl;
    }).length;

    const expirees = reservations.filter(isReservationExpired).length;

    return {
      total: reservations.length,
      activesSansPhoto,
      activesAvecPhoto,
      expirees,
    };
  }, [reservations]);

  // ============ RENDER ============
  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="w-14 h-14 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600 font-bold">Chargement des réservations...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 animate-fadeIn">
      {/* ============ HEADER ============ */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap justify-between sm:items-center gap-3 sm:gap-4">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg md:text-xl lg:text-2xl font-bold text-gray-800 truncate">
            📅 Gestion des réservations
          </h2>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            {filteredReservations.length} réservation(s) affichée(s) sur {stats.total}
          </p>
        </div>
        <button
          onClick={refreshAll}
          disabled={refreshing}
          className="px-4 sm:px-5 py-2.5 sm:py-3 bg-gray-200 text-gray-700 rounded-xl font-bold hover:bg-gray-300 transition flex items-center justify-center gap-2 disabled:opacity-50 text-sm sm:text-base shrink-0"
        >
          <RefreshCw size={16} className={`sm:w-5 sm:h-5 ${refreshing ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {/* ============ STATS ============ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3 lg:gap-4">
        <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg border border-blue-100 p-3 sm:p-4 lg:p-5">
          <p className="text-[9px] sm:text-[10px] lg:text-xs text-gray-500 font-bold uppercase">Total</p>
          <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-blue-800">{stats.total}</p>
        </div>
        <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg border border-amber-100 p-3 sm:p-4 lg:p-5">
          <p className="text-[9px] sm:text-[10px] lg:text-xs text-gray-500 font-bold uppercase flex items-center gap-1">
            <AlertTriangle size={9} className="sm:w-3 sm:h-3 text-amber-500" />
            <span className="truncate">À photographier</span>
          </p>
          <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-amber-600">{stats.activesSansPhoto}</p>
        </div>
        <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg border border-emerald-100 p-3 sm:p-4 lg:p-5">
          <p className="text-[9px] sm:text-[10px] lg:text-xs text-gray-500 font-bold uppercase">Avec photo</p>
          <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-emerald-600">{stats.activesAvecPhoto}</p>
        </div>
        <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg border border-gray-100 p-3 sm:p-4 lg:p-5">
          <p className="text-[9px] sm:text-[10px] lg:text-xs text-gray-500 font-bold uppercase">Expirées</p>
          <p className="text-xl sm:text-2xl lg:text-3xl font-bold text-gray-600">{stats.expirees}</p>
        </div>
      </div>

      {/* ============ FILTRES ============ */}
      <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg border border-blue-100 p-3 sm:p-4 lg:p-5 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-3">
          {/* Recherche */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Rechercher..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 sm:pl-10 pr-9 sm:pr-10 py-2.5 sm:py-3 border-2 border-gray-200 rounded-xl focus:border-blue-400 focus:ring-4 focus:ring-blue-100 outline-none text-xs sm:text-sm"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Filtre panneau */}
          <div className="relative">
            <button
              onClick={() => setShowPanneauDropdown(!showPanneauDropdown)}
              className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border-2 border-gray-200 rounded-xl focus:border-blue-400 outline-none text-xs sm:text-sm flex items-center justify-between bg-white"
            >
              <span className="flex items-center gap-2 truncate">
                <Building size={14} className="text-gray-400 shrink-0" />
                <span className="truncate">
                  {selectedPanneauId
                    ? panneaux.find((p) => p.id_panneau === selectedPanneauId)?.nom || 'Panneau'
                    : 'Tous les panneaux'}
                </span>
              </span>
              <ChevronDown size={14} className="text-gray-400 shrink-0" />
            </button>

            {showPanneauDropdown && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setShowPanneauDropdown(false)}
                />
                <div className="absolute z-50 mt-2 w-full bg-white rounded-xl shadow-2xl border border-gray-200 max-h-72 overflow-y-auto">
                  <button
                    onClick={() => {
                      setSelectedPanneauId(null);
                      setShowPanneauDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm hover:bg-blue-50 border-b border-gray-100 font-bold text-blue-700"
                  >
                    ✓ Tous les panneaux
                  </button>
                  {filteredPanneauxForSearch.length === 0 ? (
                    <p className="px-4 py-3 text-sm text-gray-400">Aucun panneau trouvé</p>
                  ) : (
                    filteredPanneauxForSearch.map((p) => (
                      <button
                        key={p.id_panneau}
                        onClick={() => {
                          setSelectedPanneauId(p.id_panneau);
                          setShowPanneauDropdown(false);
                        }}
                        className={`w-full px-4 py-2.5 text-left text-sm hover:bg-blue-50 border-b border-gray-50 last:border-0 ${
                          selectedPanneauId === p.id_panneau
                            ? 'bg-blue-50 font-bold text-blue-700'
                            : 'text-gray-700'
                        }`}
                      >
                        <p className="truncate">{p.nom}</p>
                        {p.adresse && <p className="text-xs text-gray-400 truncate">{p.adresse}</p>}
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          {/* Filtre statut */}
          <div>
            <select
              value={statutFilter}
              onChange={(e) => setStatutFilter(e.target.value)}
              className="w-full px-3 sm:px-4 py-2.5 sm:py-3 border-2 border-gray-200 rounded-xl focus:border-blue-400 outline-none text-xs sm:text-sm bg-white"
            >
              <option value="tous">Tous les statuts</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="En attente">En attente</option>
              <option value="Confirmée">Confirmée</option>
              <option value="En cours">En cours</option>
              <option value="Terminée">Terminée</option>
              <option value="Expirée">Expirée</option>
            </select>
          </div>
        </div>

        {/* Toggle "Sans photo uniquement" */}
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyWithoutPhoto}
              onChange={(e) => setOnlyWithoutPhoto(e.target.checked)}
              className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-xs sm:text-sm text-gray-700 font-medium">
              Afficher uniquement les réservations sans photo
            </span>
          </label>
        </div>

        {/* Filtres actifs */}
        {(selectedPanneauId || statutFilter !== 'tous' || searchTerm || onlyWithoutPhoto) && (
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] sm:text-xs text-gray-500 font-bold">Filtres actifs :</span>
            {selectedPanneauId && (
              <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-lg text-[10px] sm:text-xs font-bold flex items-center gap-1">
                Panneau : {panneaux.find((p) => p.id_panneau === selectedPanneauId)?.nom}
                <button onClick={() => setSelectedPanneauId(null)}>
                  <X size={12} />
                </button>
              </span>
            )}
            {statutFilter !== 'tous' && (
              <span className="px-2 py-1 bg-amber-100 text-amber-700 rounded-lg text-[10px] sm:text-xs font-bold flex items-center gap-1">
                Statut : {statutFilter}
                <button onClick={() => setStatutFilter('tous')}>
                  <X size={12} />
                </button>
              </span>
            )}
            {searchTerm && (
              <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded-lg text-[10px] sm:text-xs font-bold flex items-center gap-1">
                Recherche : {searchTerm}
                <button onClick={() => setSearchTerm('')}>
                  <X size={12} />
                </button>
              </span>
            )}
            {onlyWithoutPhoto && (
              <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-lg text-[10px] sm:text-xs font-bold flex items-center gap-1">
                Sans photo uniquement
                <button onClick={() => setOnlyWithoutPhoto(false)}>
                  <X size={12} />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {/* ============ LISTE ============ */}
      {filteredReservations.length === 0 ? (
        <div className="bg-white rounded-xl sm:rounded-2xl shadow-lg border border-blue-100 p-8 sm:p-12 text-center">
          <div className="w-16 h-16 sm:w-20 sm:h-20 mx-auto bg-blue-50 rounded-full flex items-center justify-center mb-4">
            <Calendar size={32} className="sm:w-10 sm:h-10 text-blue-300" />
          </div>
          <p className="font-bold text-gray-700 text-sm sm:text-base">Aucune réservation trouvée</p>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">Essayez de modifier vos filtres</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-4">
          {filteredReservations.map((r) => {
            const category = getCategory(r);
            const expired = category === 'expiree';
            const needsPhoto = category === 'active_sans_photo';

            return (
              <motion.div
                key={`${r.id_ligne}-${r.id_reservation}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={`rounded-xl sm:rounded-2xl shadow-lg border overflow-hidden flex flex-col transition ${
                  expired
                    ? 'bg-gray-50 border-gray-200 opacity-70'
                    : needsPhoto
                    ? 'bg-amber-50/50 border-amber-300 ring-2 ring-amber-200'
                    : 'bg-white border-blue-100 hover:shadow-xl'
                }`}
              >
                {/* ============ ZONE PHOTO ============ */}
                <div className="relative w-full h-48 sm:h-52 md:h-56 lg:h-60 xl:h-64 bg-gray-100 shrink-0">
                  {r.photoCampagneUrl ? (
                    <>
                      <img
                        src={r.photoCampagneUrl}
                        alt={`Campagne ${r.client_nom}`}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-black/60 opacity-0 hover:opacity-100 transition flex flex-col items-center justify-center gap-2 p-3">
                        <button
                          onClick={() => openPhotoModal(r)}
                          className="w-full max-w-[200px] px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition"
                        >
                          <RefreshCcw size={14} /> Remplacer la photo
                        </button>
                        <a
                          href={r.photoCampagneUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full max-w-[200px] px-3 py-2 bg-white/20 hover:bg-white/30 text-white rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition"
                        >
                          <ImageIcon size={14} /> Voir en grand
                        </a>
                      </div>
                      <div className="absolute top-2 right-2 px-2 py-0.5 bg-emerald-500 text-white rounded-lg text-[9px] font-bold shadow">
                        Photo OK
                      </div>
                    </>
                  ) : (
                    <button
                      onClick={() => openPhotoModal(r)}
                      disabled={expired}
                      className={`w-full h-full flex flex-col items-center justify-center gap-2 transition ${
                        expired
                          ? 'cursor-not-allowed text-gray-400 bg-gray-100'
                          : needsPhoto
                          ? 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                          : 'text-gray-500 bg-gray-50 hover:bg-gray-100'
                      }`}
                    >
                      <Upload size={28} className="sm:w-8 sm:h-8" />
                      <span className="text-xs sm:text-sm font-bold px-2 text-center">
                        {expired ? 'Expirée (photo non requise)' : 'Ajouter une photo'}
                      </span>
                    </button>
                  )}

                  {/* Badges d'urgence */}
                  <div className="absolute top-2 left-2 flex flex-col gap-1">
                    {needsPhoto && (
                      <div className="px-2 py-1 bg-amber-500 text-white rounded-lg text-[9px] sm:text-[10px] font-bold inline-flex items-center gap-1 shadow">
                        <AlertTriangle size={9} /> Photo requise
                      </div>
                    )}
                    {expired && (
                      <div className="px-2 py-1 bg-gray-500 text-white rounded-lg text-[9px] sm:text-[10px] font-bold inline-flex items-center gap-1 shadow">
                        <Clock size={9} /> Expirée
                      </div>
                    )}
                  </div>
                </div>

                {/* ============ INFOS RÉSERVATION ============ */}
                <div className="p-3 sm:p-4 flex-1 flex flex-col">
                  {/* Client en titre + statut */}
                  <div className="flex items-start justify-between gap-2 mb-2 sm:mb-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-blue-800 text-xs sm:text-sm truncate">
                        {r.client_nom || 'Client non spécifié'}
                      </p>
                      <p className="text-[9px] sm:text-[10px] text-gray-400 truncate mt-0.5">
                        {r.numero_commande}
                      </p>
                    </div>
                    <span
                      className={`px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg text-[9px] sm:text-[10px] font-bold shrink-0 ${
                        expired
                          ? 'bg-gray-200 text-gray-600'
                          : r.statut === 'ACTIVE' || r.statut === 'Confirmée'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {r.statut_display || r.statut}
                    </span>
                  </div>

                  {/* Détails */}
                  <div className="space-y-1 sm:space-y-1.5 text-[10px] sm:text-xs text-gray-600">
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <Building size={12} className="sm:w-3.5 sm:h-3.5 text-blue-500 shrink-0" />
                      <span className="truncate font-medium">{r.panneau_nom}</span>
                    </div>
                    {r.orientation && (
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <Compass size={12} className="sm:w-3.5 sm:h-3.5 text-indigo-500 shrink-0" />
                        <span className="truncate">
                          Sens : <strong>{r.orientation}</strong>
                        </span>
                      </div>
                    )}
                    {r.panneau_adresse && (
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <MapPin size={12} className="sm:w-3.5 sm:h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate text-gray-500">{r.panneau_adresse}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      <Calendar size={12} className="sm:w-3.5 sm:h-3.5 text-emerald-500 shrink-0" />
                      <span className="truncate">
                        {new Date(r.dateDebut).toLocaleDateString('fr-FR')} →{' '}
                        {new Date(r.dateFin).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                    {r.commercial_nom && (
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <User size={12} className="sm:w-3.5 sm:h-3.5 text-purple-500 shrink-0" />
                        <span className="truncate">{r.commercial_nom}</span>
                      </div>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* ============ MODAL PHOTO ============ */}
      <AnimatePresence>
        {photoModal.open && photoModal.reservation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setPhotoModal({ open: false, reservation: null });
              setPhotoPreview(null);
            }}
            className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-xl sm:rounded-2xl shadow-2xl p-4 sm:p-6 w-full max-w-[95vw] sm:max-w-md md:max-w-lg max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <h3 className="font-bold text-gray-800 text-sm sm:text-base">
                  {photoModal.reservation.photoCampagneUrl ? 'Remplacer la photo' : 'Ajouter une photo'}
                </h3>
                <button
                  onClick={() => {
                    setPhotoModal({ open: false, reservation: null });
                    setPhotoPreview(null);
                  }}
                  className="p-2 hover:bg-gray-100 rounded-lg"
                >
                  <X size={16} className="sm:w-[18px] sm:h-[18px]" />
                </button>
              </div>

              {/* Infos détaillées */}
              <div className="bg-gray-50 rounded-lg sm:rounded-xl p-2.5 sm:p-3 mb-3 sm:mb-4 space-y-1.5 text-xs sm:text-sm">
                <p className="text-gray-600">
                  <span className="text-gray-400 text-[9px] sm:text-xs uppercase font-bold">Client</span>
                  <br />
                  <strong className="text-gray-800">{photoModal.reservation.client_nom}</strong>
                </p>
                <p className="text-gray-600">
                  <span className="text-gray-400 text-[9px] sm:text-xs uppercase font-bold">Panneau</span>
                  <br />
                  <strong className="text-gray-800">{photoModal.reservation.panneau_nom}</strong>
                </p>
                {photoModal.reservation.orientation && (
                  <p className="text-gray-600">
                    <span className="text-gray-400 text-[9px] sm:text-xs uppercase font-bold">Sens (orientation)</span>
                    <br />
                    <strong className="text-indigo-700">{photoModal.reservation.orientation}</strong>
                  </p>
                )}
                {photoModal.reservation.panneau_adresse && (
                  <p className="text-gray-600">
                    <span className="text-gray-400 text-[9px] sm:text-xs uppercase font-bold">Adresse</span>
                    <br />
                    <strong className="text-gray-800 text-[11px] sm:text-xs">{photoModal.reservation.panneau_adresse}</strong>
                  </p>
                )}
              </div>

              {/* Photo actuelle */}
              {photoModal.reservation.photoCampagneUrl && !photoPreview && (
                <div className="mb-3 sm:mb-4">
                  <p className="text-[10px] sm:text-xs font-bold text-gray-500 uppercase mb-2">
                    Photo actuelle
                  </p>
                  <div className="relative">
                    <img
                      src={photoModal.reservation.photoCampagneUrl}
                      alt="Photo actuelle"
                      className="w-full h-40 sm:h-48 object-cover rounded-lg sm:rounded-xl border-2 border-gray-200"
                    />
                    <div className="absolute top-2 right-2 px-2 py-0.5 bg-red-500 text-white rounded-lg text-[9px] font-bold">
                      Sera remplacée
                    </div>
                  </div>
                </div>
              )}

              {/* Preview */}
              {photoPreview && (
                <div className="mb-3 sm:mb-4">
                  <p className="text-[10px] sm:text-xs font-bold text-emerald-600 uppercase mb-2">
                    Nouvelle photo (aperçu)
                  </p>
                  <img
                    src={photoPreview}
                    alt="Preview"
                    className="w-full h-40 sm:h-48 object-cover rounded-lg sm:rounded-xl border-2 border-emerald-400"
                  />
                </div>
              )}

              {photoModal.reservation.photoCampagneUrl && !uploadingPhoto && (
                <div className="mb-3 p-2.5 sm:p-3 bg-amber-50 border border-amber-200 rounded-lg sm:rounded-xl">
                  <p className="text-[10px] sm:text-xs text-amber-800">
                    ⚠️ La photo actuelle sera <strong>définitivement supprimée</strong> du serveur et remplacée par la nouvelle.
                  </p>
                </div>
              )}

              <label
                className={`block w-full py-2.5 sm:py-3 rounded-lg sm:rounded-xl font-bold text-center cursor-pointer transition text-xs sm:text-sm ${
                  uploadingPhoto
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    : photoModal.reservation.photoCampagneUrl
                    ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-white hover:shadow-lg'
                    : 'bg-gradient-to-r from-blue-600 to-blue-700 text-white hover:shadow-lg'
                }`}
              >
                {uploadingPhoto
                  ? 'Upload en cours...'
                  : photoModal.reservation.photoCampagneUrl
                  ? 'Choisir une nouvelle photo'
                  : 'Choisir une photo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileSelect}
                  disabled={uploadingPhoto}
                  className="hidden"
                />
              </label>

              {uploadingPhoto && (
                <div className="mt-3 flex items-center justify-center gap-2 text-xs sm:text-sm text-gray-600">
                  <div className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  Traitement en cours...
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}