'use client';
import { gdpFastRead } from '@/lib/gdpFastRead';


// src/app/dashboard/superviseur/components/ReservationsManager.tsx
import { useState, useEffect, useMemo } from 'react';
import {
  Search, RefreshCw, Calendar, MapPin, Building,
  User, Image as ImageIcon, X, Upload, Clock, AlertTriangle,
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
    videoCampagneUrl?: string | null;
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

  // Upload photo
  const [photoModal, setPhotoModal] = useState<{ open: boolean; reservation: Reservation | null }>({
    open: false,
    reservation: null,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

    const [uploadingVideo, setUploadingVideo] =
        useState<number | null>(null);

    const [videoProgressMessage, setVideoProgressMessage] =
        useState('');
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

    const [dateAffichage, setDateAffichage] =
        useState('');

    const jourKinshasa = () =>
        new Date().toLocaleDateString('sv-SE', {
            timeZone: 'Africa/Kinshasa'
        });

    const dateOnly = (value: string) =>
        String(value || '').slice(0, 10);

  // ============ CHARGEMENT ============
  const loadReservations = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch('/api/superviseurs/reservations/all', { cache: 'no-store' });
      if (!res.ok) throw new Error('Chargement impossible');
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
      if (!silent) setLoading(false);
    }
  };

  const loadPanneaux = async () => {
    try {
      const res = await gdpFastRead('/api/panneaux');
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
  }, [reservations, searchTerm]);

  // GDP_SUPERVISEUR_CLIENTS_V1

    const groupedReservations = useMemo(() => {

        const groups = new Map<
            string,
            {
                key: string;
                name: string;
                reservations: Reservation[];
            }
        >();

        for (const reservation of filteredReservations) {

            const name =
                reservation.client_nom?.trim() ||
                'Client non spécifié';

            // GDP_GROUP_CLIENTS_V2

            const normalizedName = name
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .toLocaleUpperCase('fr')
                .replace(/\s+/g, ' ')
                .trim();

            const key = reservation.client_nom?.trim()
                ? 'name-' + normalizedName
                : 'client-' + (
                    reservation.id_client ||
                    reservation.id_reservation
                );

            if (!groups.has(key)) {

                groups.set(key, {
                    key,
                    name,
                    reservations: []
                });
            }

            groups.get(key)!.reservations.push(reservation);
        }

        return Array.from(groups.values()).sort(
            (a, b) => a.name.localeCompare(
                b.name,
                'fr',
                {
                    sensitivity: 'base',
                    numeric: true
                }
            )
        );

    }, [filteredReservations]);

    

  // ============ UPLOAD PHOTO ============
  const handlePhotoUpload = async (reservation: Reservation, file: File) => {

        if (
            !dateAffichage ||
            dateAffichage < dateOnly(reservation.dateDebut) ||
            dateAffichage > jourKinshasa()
        ) {
            alert('Veuillez choisir une date affichage valide.');
            return;
        }

        if (
            dateAffichage !== dateOnly(reservation.dateDebut) &&
            !window.confirm(
                'Confirmer le changement de date et le report de la fin de campagne ?'
            )
        ) {
            return;
        }
    try {
      setUploadingPhoto(true);
      const isReplacement = !!reservation.photoCampagneUrl;

      const formData = new FormData();
      formData.append('file', file);
      formData.append('type', 'photo');

        formData.append(
            'date_affichage',
            dateAffichage
        );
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

            // GDP_PHOTO_REFRESH_V82

      // Fermer immediatement la fenetre d'envoi.
      setPhotoModal({
        open: false,
        reservation: null
      });

      setPhotoPreview(null);

      // Mettre a jour la reservation sans recharger la page.
      const updated = uploadJson.data;

      if (updated?.photoCampagneUrl) {

        setReservations(previous =>
          previous.map(r =>
            r.id_reservation === reservation.id_reservation
              ? {
                  ...r,
                  photoCampagneUrl: updated.photoCampagneUrl,

                  dateDebut:
                    updated.date_debut_campagne
                    ? String(updated.date_debut_campagne).slice(0,10)
                    : r.dateDebut,

                  dateFin:
                    updated.date_fin_campagne
                    ? String(updated.date_fin_campagne).slice(0,10)
                    : r.dateFin,

                  statut: updated.statut || r.statut
                }
              : r
          )
        );
      }

      // Confirmation graphique non bloquante.
      window.dispatchEvent(
        new CustomEvent('gdp:visual-notification', {
          detail: {
            id: 'photo-local-' + Date.now(),
            type: 'campaign_photo_uploaded',
            title: 'Photo enregistree',
            message,
            lien: null
          }
        })
      );

      // Synchroniser uniquement les donnees du tableau.
      void loadReservations(true);
    } catch (err) {
      console.error('❌ Erreur upload photo:', err);
      alert('❌ Erreur: ' + (err as Error).message);
    } finally {
      setUploadingPhoto(false);
    }
  };

  

    const handleVideoUpload = async (
        reservation: Reservation,
        file: File
    ) => {

        if (uploadingVideo !== null) return;

        const allowed = [
            'video/mp4',
            'video/webm',
            'video/quicktime'
        ];

        if (!allowed.includes(file.type)) {

            alert('Formats acceptes : MP4, WebM et MOV.');

            return;
        }

        if (
            file.size === 0 ||
            file.size > 50 * 1024 * 1024
        ) {

            alert('La video doit faire entre 1 octet et 50 Mo.');

            return;
        }

        if (
            reservation.videoCampagneUrl &&
            !window.confirm(
                'Confirmer le remplacement de la video ?'
            )
        ) {
            return;
        }

        try {

            setUploadingVideo(
                reservation.id_reservation
            );

            setVideoProgressMessage(
                'Envoi de la video...'
            );

            const formData = new FormData();

            formData.append('file', file);
            formData.append('type', 'video');

            formData.append(
                'reservationId',
                String(reservation.id_reservation)
            );

            const response = await fetch(
                '/api/superviseurs/reservations/' +
                reservation.id_reservation +
                '/upload',
                {
                    method: 'POST',
                    body: formData,
                    credentials: 'same-origin'
                }
            );

            const result = await response.json();

            if (!response.ok || !result.success) {

                throw new Error(
                    result.error ||
                    'Erreur pendant envoi video.'
                );
            }

            setReservations(previous =>
                previous.map(r =>
                    r.id_reservation ===
                    reservation.id_reservation
                        ? {
                            ...r,
                            videoCampagneUrl:
                                result.data.videoCampagneUrl
                        }
                        : r
                )
            );

            setVideoProgressMessage(
                'Video enregistree.'
            );

        } catch (error) {

            alert(
                error instanceof Error
                    ? error.message
                    : 'Erreur video.'
            );

        } finally {

            setUploadingVideo(null);
            setVideoProgressMessage('');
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

        setDateAffichage(
            dateOnly(reservation.dateDebut)
        );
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
    <div className="space-y-2 sm:space-y-3 animate-fadeIn">
      {/* ============ HEADER ============ */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-gray-700 truncate">
            📅 Gestion des affichages
          </h2>
          <p className="text-[10px] text-gray-500">
            {filteredReservations.length} réservation(s) affichée(s) sur {stats.total}
          </p>
        </div>
        <button
          onClick={refreshAll}
          disabled={refreshing}
          title="Actualiser" aria-label="Actualiser" className="h-8 w-8 shrink-0 rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 flex items-center justify-center disabled:opacity-50"
        >
          <RefreshCw size={16} className={`sm:w-5 sm:h-5 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      

      {/* GDP_SUPERVISEUR_MEDIA_V5 */}

      <div className="w-full min-w-0 rounded-lg border border-blue-100 bg-white p-2">

        <div className="flex flex-col lg:flex-row lg:items-center gap-2">

          <div className="grid grid-cols-3 gap-1.5 w-full lg:w-auto lg:shrink-0">

            <div className="min-w-0 flex items-center justify-center gap-1.5 rounded-md border border-blue-100 bg-blue-50 px-2 py-1.5">

              <strong className="text-sm sm:text-base font-bold text-blue-700">
                {stats.total}
              </strong>

              <span className="text-[9px] sm:text-xs text-gray-600">
                Total
              </span>

            </div>

            <div className="min-w-0 flex items-center justify-center gap-1.5 rounded-md border border-amber-100 bg-amber-50 px-2 py-1.5">

              <strong className="text-sm sm:text-base font-bold text-amber-600">
                {stats.activesSansPhoto}
              </strong>

              <span className="text-[9px] sm:text-xs leading-tight text-gray-600">
                À photographier
              </span>

            </div>

            <div className="min-w-0 flex items-center justify-center gap-1.5 rounded-md border border-emerald-100 bg-emerald-50 px-2 py-1.5">

              <strong className="text-sm sm:text-base font-bold text-emerald-600">
                {stats.activesAvecPhoto}
              </strong>

              <span className="text-[9px] sm:text-xs text-gray-600">
                Avec photo
              </span>

            </div>

          </div>

          <div className="relative flex-1 min-w-0 w-full">

            <Search
              size={15}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400"
            />

            <input
              type="search"
              placeholder="Rechercher un client, panneau..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full h-9 rounded-md border border-gray-200 bg-gray-50 pl-8 pr-8 text-xs outline-none focus:border-blue-500"
            />

            {searchTerm && (

              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Effacer la recherche"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500"
              >
                <X size={14} />
              </button>

            )}

          </div>

        </div>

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
        <div className="flex flex-col w-full min-w-0 gap-5 sm:gap-6">

          {groupedReservations.map(group => (

            <section
              key={group.key}
              className="w-full min-w-0 rounded-xl sm:rounded-2xl border border-blue-200 bg-white overflow-hidden shadow-sm"
            >

              <div className="w-full flex items-center justify-between flex-wrap gap-2 px-3 sm:px-5 py-3 bg-blue-700 text-white">

                <div className="flex items-center gap-2 min-w-0">

                  <User
                    size={18}
                    className="text-white shrink-0"
                  />

                  <h3 className="font-bold text-white text-sm sm:text-base uppercase break-words">
                    {group.name}
                  </h3>

                </div>

                <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-800 font-semibold text-xs">

                  {group.reservations.length} face(s)

                  {' / '}

                  {new Set(
                    group.reservations.map(
                      r => r.id_reservation
                    )
                  ).size} reservation(s)

                </span>

              </div>

              <div className="grid w-full min-w-0 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 p-3 sm:p-4">

                {group.reservations.map((r) => {
            const category = getCategory(r);
            const expired = category === 'expiree';
            const needsPhoto = category === 'active_sans_photo';

            return (
              <motion.div
                key={`${r.id_ligne}-${r.id_reservation}`}
                initial={false}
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
                        loading="lazy"
                        decoding="async"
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

                

        <div className="w-full border-t border-gray-100 p-2 bg-gray-50 space-y-2">

          {r.videoCampagneUrl && (

            <video
              key={r.videoCampagneUrl}
              src={r.videoCampagneUrl}
              controls
              playsInline
              preload="none"
              className="w-full aspect-video rounded-md bg-black object-contain"
            />

          )}

          <label
            className={
                'flex w-full min-h-8 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-semibold transition ' +
                (
                    uploadingVideo !== null || expired
                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200 cursor-pointer hover:bg-indigo-100'
                )
            }
          >

            <Upload size={12} />

            {
              uploadingVideo === r.id_reservation
                ? videoProgressMessage
                : r.videoCampagneUrl
                  ? 'Remplacer la vidéo'
                  : 'Ajouter une vidéo'
            }

            <input
              type="file"
              accept="video/mp4,video/webm,video/quicktime"
              className="hidden"
              disabled={
                  uploadingVideo !== null ||
                  expired
              }
              onChange={e => {

                  const file = e.currentTarget.files?.[0];

                  e.currentTarget.value = '';

                  if (file) {
                      void handleVideoUpload(r, file);
                  }
              }}
            />

          </label>

        </div>

        {/* ============ INFOS RÉSERVATION ============ */}
                <div className="p-3 sm:p-4 flex-1 flex flex-col">
                  {/* Client en titre + statut */}
                  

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
            </section>

          ))}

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

              

        <div className="mb-3 p-3 border border-blue-200 bg-blue-50 rounded-lg space-y-2">

          <label className="block text-xs font-bold text-blue-800">
            Date réelle d'affichage
          </label>

          <input
            type="date"
            value={dateAffichage}
            min={dateOnly(photoModal.reservation.dateDebut)}
            max={jourKinshasa()}
            disabled={uploadingPhoto}
            onChange={e => setDateAffichage(e.target.value)}
            className="w-full h-10 px-2 border border-blue-200 rounded-lg bg-white text-sm"
          />

          {(() => {

            const debut = Date.parse(
                dateOnly(photoModal.reservation.dateDebut)
            );

            const fin = Date.parse(
                dateOnly(photoModal.reservation.dateFin)
            );

            const actual = Date.parse(dateAffichage);

            if (
                !Number.isFinite(debut) ||
                !Number.isFinite(fin) ||
                !Number.isFinite(actual) ||
                actual < debut
            ) {
                return null;
            }

            const retard = Math.round(
                (actual - debut) / 86400000
            );

            const duree = Math.round(
                (fin - debut) / 86400000
            ) + 1;

            const nouvelleFin = new Date(
                fin + retard * 86400000
            ).toLocaleDateString('fr-FR', {
                timeZone: 'UTC'
            });

            return (
              <div className="grid grid-cols-2 gap-2 text-xs">

                <div>
                  <span className="text-gray-500">
                    Retard
                  </span>
                  <p className="font-bold text-amber-700">
                    {retard} jour(s)
                  </p>
                </div>

                <div>
                  <span className="text-gray-500">
                    Durée conservée
                  </span>
                  <p className="font-bold text-blue-700">
                    {duree} jours
                  </p>
                </div>

                <div className="col-span-2">
                  <span className="text-gray-500">
                    Nouvelle échéance
                  </span>
                  <p className="font-bold text-emerald-700">
                    {nouvelleFin}
                  </p>
                </div>

              </div>
            );

          })()}

          <p className="text-[10px] text-blue-700">
            Les dates seront modifiées uniquement
            si la nouvelle période ne provoque aucun conflit.
          </p>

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