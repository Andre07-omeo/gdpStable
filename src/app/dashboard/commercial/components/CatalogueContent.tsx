'use client';
import { gdpPanelNetworkRead } from '@/lib/gdpPanelNetworkRead';


export const dynamic = 'force-dynamic';

// src/app/dashboard/commercial/components/CatalogueContent.tsximport React, { useState, useEffect, useRef } from 'react';
import NextImage from 'next/image';
import { createPortal } from 'react-dom';
import {
  Search, Grid, List, RefreshCw, Eye,
  Download, Camera, Video, Image, Calendar, Loader2,
  ChevronLeft, ChevronRight, Maximize2, MapPin,
  User, Clock, X, Play, Pause, Volume2, VolumeX
} from 'lucide-react';

// ============================================================
// TYPES
// ============================================================

interface ReservationWithPhoto {
  id_reservation: number;
  numero_commande: string;
  date_debut_campagne: string;
  date_fin_campagne: string;
  statut: string;
  photoCampagneUrl: string;
  photo_metadata?: any;
  photo_latitude?: string;
  photo_longitude?: string;
  date_upload_photo: string;
  notes?: string;
  jours_restants?: number;
  client: {
    id?: number | string;
    nom: string;
    email: string;
    telephone?: string;
  };
  commercial: {
    nom: string;
    prenom: string;
    email: string;
  };
  panneau?: {
    id: number;
    nom: string;
    adresse: string;
    latitude?: string;
    longitude?: string;
  };
  face?: {
    id: number;
    orientation: string;
    type: string;
  };
  lignes?: {
    id_ligne: number;
    id_face: number;
    id_panneau: number;
    orientation: string;
    type_face: string;
    statut_diffusion: string;
    date_debut: string;
    date_fin: string;
    jours_restants: number;
    panneau: {
      id: number;
      nom: string;
      adresse: string;
    };
  }[];
}

interface CatalogueContentProps {
  user?: any;
}

// ============================================================
// HELPERS (au niveau module : stables, hoistés, testables)
// ============================================================

const isVideo = (url?: string | null): boolean => {
  if (!url) return false;
  return /\.(mp4|webm|mov|avi|mkv|ogv)$/i.test(url);
};

const formatDate = (dateStr?: string | null): string => {
  if (!dateStr) return 'N/A';
  try {
    return new Date(dateStr).toLocaleDateString('fr-FR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return dateStr;
  }
};

const getPanneauNom = (lignes?: any[]): string => {
  if (lignes && lignes.length > 0 && lignes[0]?.panneau?.nom) {
    return lignes[0].panneau.nom;
  }
  if (lignes && lignes.length > 0 && lignes[0]?.id_panneau) {
    return `Panneau #${lignes[0].id_panneau}`;
  }
  return 'Panneau non spécifié';
};

const getFaces = (lignes?: any[]): string => {
  if (!lignes || lignes.length === 0) return 'N/A';
  return lignes.map((l: any) => l.orientation || 'N/A').join(', ');
};

const downloadMedia = (url: string, name: string) => {
  const link = document.createElement('a');
  link.href = url;
  const ext = url.split('.').pop() || 'jpg';
  link.download = `campagne_${name}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

// ============================================================
// LIGHTBOX (déclaré au niveau module)
// ============================================================

interface LightboxProps {
  reservation: ReservationWithPhoto;
  onClose: () => void;
}

// GDP_CATALOGUE_LIGHTBOX_V4
function Lightbox({ reservation, onClose }: LightboxProps) {

    const [mediaError, setMediaError] = useState(false);

  const isVideoFile = isVideo(reservation.photoCampagneUrl);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Bloque le scroll du body
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous || 'auto';
    };
  }, []);

  // Fermeture avec Échap
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play().catch(() => {});
    }
    setIsPlaying((p) => !p);
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted((m) => !m);
  };

  return (
    <div
      className="fixed inset-0 z-[99999] bg-black/95 overflow-y-auto flex items-start sm:items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <button
        onClick={onClose}
        aria-label="Fermer"
        className="fixed top-2 right-2 sm:top-4 sm:right-4 text-white hover:text-gray-300 transition z-10 p-2 rounded-full bg-black/50 hover:bg-black/70"
      >
        <X size={32} />
      </button>

      <div className="relative max-w-[1800px] w-full min-w-0 flex flex-col my-auto py-12 sm:py-8">
        <div className="relative bg-black rounded-lg overflow-hidden min-h-[30vh] w-full flex items-center justify-center">
          {mediaError && (

        <div className="absolute inset-0 z-20 bg-black flex flex-col items-center justify-center gap-3 p-4 text-center text-white">

            <Camera size={40} className="text-gray-400" />

            <p className="font-bold text-base sm:text-lg">
                Fichier original indisponible
            </p>

            <p className="text-sm text-gray-400">
                Cette photo ou video est introuvable sur le serveur.
            </p>

            <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white"
            >
                Retour au catalogue
            </button>

        </div>

    )}

    {isVideoFile ? (
            <video
              ref={videoRef}
              src={reservation.photoCampagneUrl}
              onError={() => setMediaError(true)}
              className="max-h-[72vh] max-h-[72dvh] max-w-full w-auto h-auto object-contain mx-auto"
              loop
              playsInline
              muted={isMuted}
              onClick={togglePlay}
            />
          ) : (
            <img decoding="async"
              src={reservation.photoCampagneUrl}
              onError={() => setMediaError(true)}
              alt={reservation.numero_commande}
              className="max-h-[72vh] max-h-[72dvh] max-w-full w-auto h-auto object-contain mx-auto"
              loading="eager"
              fetchPriority="high"
            />
          )}

          <div className="absolute top-4 left-4 flex gap-2 flex-wrap">
            {isVideoFile ? (
              <span className="px-3 py-1 bg-purple-500/80 backdrop-blur-sm text-white rounded-full text-xs font-bold flex items-center gap-1">
                <Video size={14} /> VIDÉO
              </span>
            ) : (
              <span className="px-3 py-1 bg-emerald-500/80 backdrop-blur-sm text-white rounded-full text-xs font-bold flex items-center gap-1">
                <Image size={14} /> PHOTO
              </span>
            )}
            <span className="px-3 py-1 bg-blue-500/80 backdrop-blur-sm text-white rounded-full text-xs font-bold">
              {reservation.statut || 'En attente'}
            </span>
            <span className="px-3 py-1 bg-amber-500/80 backdrop-blur-sm text-white rounded-full text-xs font-bold">
              {reservation.numero_commande}
            </span>
          </div>

          {isVideoFile && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-black/60 backdrop-blur-sm px-4 py-2 rounded-full">
              <button onClick={togglePlay} className="text-white hover:text-gray-300 transition">
                {isPlaying ? <Pause size={24} /> : <Play size={24} />}
              </button>
              <button onClick={toggleMute} className="text-white hover:text-gray-300 transition">
                {isMuted ? <VolumeX size={20} /> : <Volume2 size={20} />}
              </button>
              <span className="text-white text-sm">{reservation.numero_commande}</span>
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-white">
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
            <p className="text-sm text-gray-300">Client</p>
            <p className="font-bold text-lg">{reservation.client?.nom || 'N/A'}</p>
            <p className="text-sm text-gray-300 truncate">{reservation.client?.email}</p>
          </div>
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
            <p className="text-sm text-gray-300">Panneau</p>
            <p className="font-bold text-lg">{getPanneauNom(reservation.lignes)}</p>
            <p className="text-sm text-gray-300">Face: {getFaces(reservation.lignes)}</p>
          </div>
          <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4">
            <p className="text-sm text-gray-300">Période</p>
            <p className="font-bold text-lg">{formatDate(reservation.date_debut_campagne)}</p>
            <p className="text-sm text-gray-300">→ {formatDate(reservation.date_fin_campagne)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// MEDIA CARD (déclaré au niveau module)
// ============================================================


// Apercu HD uniquement : l'URL originale reste utilisee pour agrandir et telecharger.


// GDP_CATALOGUE_PERFORMANCE_V8

function GdpCatalogueVideoPreview({
    src,
    className
}: {
    src: string;
    className?: string;
}) {

    const ref = useRef<HTMLVideoElement>(null);

    const [nearViewport, setNearViewport] =
        useState(false);

    const [failed, setFailed] =
        useState(false);

    useEffect(() => {

        const element = ref.current;

        if (!element) return;

        if (
            typeof IntersectionObserver === 'undefined'
        ) {
            setNearViewport(true);
            return;
        }

        const observer = new IntersectionObserver(
            entries => {

                if (
                    entries.some(
                        entry => entry.isIntersecting
                    )
                ) {
                    setNearViewport(true);
                    observer.disconnect();
                }
            },
            {
                rootMargin: '150px',
                threshold: 0.01
            }
        );

        observer.observe(element);

        return () => observer.disconnect();

    }, []);

    return (

        <div className="relative w-full h-full bg-gray-100 overflow-hidden">

            <video
                ref={ref}
                src={nearViewport && !failed ? src : undefined}
                preload={nearViewport ? 'metadata' : 'none'}
                className={
                    className ||
                    'w-full h-full object-cover'
                }
                muted
                playsInline
                onError={() => setFailed(true)}
            />

            {failed && (

                <div className="absolute inset-0 flex items-center justify-center bg-gray-100 text-gray-500 pointer-events-none">

                    <span className="text-[10px] text-center p-2">
                        Video indisponible
                    </span>

                </div>

            )}

        </div>

    );
}

// END_GDP_CATALOGUE_PERFORMANCE_V8


function GdpCataloguePreview({ src, alt, className, sizes, eager = false }: {
  src: string;
  alt: string;
  className: string;
  sizes: string;
  eager?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  // Optimiser uniquement les fichiers publics locaux connus, jamais les URL externes.
  const local = /^\/(?:uploads\/campagnes|images\/panneaux)\/[A-Za-z0-9_.-]+\.(?:jpe?g|png|webp)$/i.test(src)
    && !src.includes('..');
  if (!local || failedSource === src) {
    return <img src={src} alt={alt} className={className}
      loading={eager ? 'eager' : 'lazy'} decoding="async"
      fetchPriority={eager ? 'high' : 'auto'} />;
  }
  return <NextImage src={src} alt={alt} fill sizes={sizes} quality={75}
    className={className} decoding="async" loading={eager ? 'eager' : 'lazy'}
    fetchPriority={eager ? 'high' : 'auto'}
    onError={() => setFailedSource(src)} />;
}

interface MediaCardProps {
  eager?: boolean;
  reservation: ReservationWithPhoto;
  onOpen: (r: ReservationWithPhoto) => void;
}



// GDP_CATALOGUE_DETAILS_V5
// GDP_CATALOGUE_DETAILS_V6

function CatalogueMediaDetails({
    reservation
}: {
    reservation: ReservationWithPhoto;
}) {

    const agent = [
        reservation.commercial?.prenom,
        reservation.commercial?.nom
    ]
        .filter(value =>
            value &&
            value.trim() &&
            value !== 'N/A'
        )
        .join(' ')
        .trim() || 'Non renseigne';

    const lines = reservation.lignes || [];

    const details = lines.length
        ? lines.map(line => ({
            panneau:
                line.panneau?.nom ||
                reservation.panneau?.nom ||
                'Panneau non renseigne',

            orientation:
                line.orientation &&
                line.orientation !== 'N/A'
                    ? line.orientation
                    : 'Non renseigne',

            typeFace: line.type_face,

            dateDebut:
                line.date_debut ||
                reservation.date_debut_campagne,

            echeance:
                line.date_fin ||
                reservation.date_fin_campagne
        }))
        : [{
            panneau:
                reservation.panneau?.nom ||
                'Panneau non renseigne',

            orientation:
                reservation.face?.orientation &&
                reservation.face.orientation !== 'N/A'
                    ? reservation.face.orientation
                    : 'Non renseigne',

            typeFace: reservation.face?.type || '',

            dateDebut:
                reservation.date_debut_campagne,

            echeance:
                reservation.date_fin_campagne
        }];

    const formatFaceType = (value?: string | null) => {

        const type = String(value || '')
            .trim()
            .toUpperCase();

        if (
            !type ||
            type === 'N/A' ||
            type === 'STANDARD'
        ) {
            return 'TYPE NON RENSEIGNE';
        }

        if (/TRIV|TRI.?VISION/.test(type)) {
            return 'TRIV';
        }

        if (/FIXE|FIXED/.test(type)) {
            return 'FIXE';
        }

        if (/\bLED\b/.test(type)) {
            return 'LED';
        }

        return type;
    };

    const uniqueDetails = Array.from(
        new Map(
            details.map(detail => [
                JSON.stringify([
                    detail.panneau,
                    detail.orientation,
                    detail.typeFace,
                    detail.dateDebut,
                    detail.echeance
                ]),
                detail
            ])
        ).values()
    );

    const dateLabel = (value?: string | null) => {

        if (!value) return 'Non renseignee';

        const iso = String(value).match(
            /^(\d{4})-(\d{2})-(\d{2})/
        );

        if (iso) {
            return iso[3] + '/' + iso[2] + '/' + iso[1];
        }

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? 'Non renseignee'
            : date.toLocaleDateString('fr-FR');
    };

    return (

        <div className="w-full min-w-0 space-y-1.5">

            {uniqueDetails.map((detail, index) => (

                <div
                    key={index}
                    className={
                        'min-w-0 space-y-1 ' +
                        (index > 0
                            ? 'border-t border-gray-100 pt-1.5'
                            : '')
                    }
                >

                    <p
            title={detail.panneau}
            className={
                'font-bold text-gray-900 min-w-0 ' +
                'break-words leading-tight ' +
                (
                    String(detail.panneau).length <= 16
                        ? 'text-xs sm:text-sm'
                        : String(detail.panneau).length <= 26
                            ? 'text-[11px] sm:text-xs'
                            : String(detail.panneau).length <= 40
                                ? 'text-[10px] sm:text-[11px]'
                                : 'text-[10px]'
                )
            }
            style={{
                overflowWrap: 'anywhere',
                hyphens: 'auto'
            }}
        >
            {detail.panneau}
        </p>

                    <div className="flex items-start gap-1.5 text-[10px] sm:text-xs leading-tight min-w-0">

                        <MapPin
                            size={12}
                            className="shrink-0 text-blue-600 mt-0.5"
                        />

                        <span className="min-w-0 break-words">

                            <span className="font-semibold text-gray-500">
                                Sens :
                            </span>{' '}

                            <span className="font-semibold text-gray-800">
                                {detail.orientation}

                                <span className="text-blue-600 font-bold">
                                    {' ('}
                                    {formatFaceType(detail.typeFace)}
                                    {')'}
                                </span>
                            </span>

                        </span>

                    </div>

                    <div className="flex items-start gap-1.5 text-[10px] sm:text-xs leading-tight min-w-0">

                        <User
                            size={12}
                            className="shrink-0 text-blue-600 mt-0.5"
                        />

                        <span className="min-w-0 break-words">

                            <span className="font-semibold text-gray-500">
                                Agent :
                            </span>{' '}

                            <span className="text-gray-800">
                                {agent}
                            </span>

                        </span>

                    </div>

                    <div className="flex items-start gap-1.5 text-[10px] sm:text-xs leading-tight min-w-0">

                        <Calendar
                            size={12}
                            className="shrink-0 text-blue-600 mt-0.5"
                        />

                        <span className="min-w-0 break-words">

                            <span className="font-semibold text-gray-500">
                                Échéance :
                            </span>{' '}

                            <span className="font-bold text-gray-800 tabular-nums">
                                <span className="inline-flex flex-wrap items-center gap-x-1 gap-y-0.5">

                                    <span className="whitespace-nowrap">
                                        {dateLabel(detail.dateDebut)}
                                    </span>

                                    <span className="text-blue-600">
                                        {'\u2192'}
                                    </span>

                                    <span className="whitespace-nowrap">
                                        {dateLabel(detail.echeance)}
                                    </span>

                                </span>
                            </span>

                        </span>

                    </div>

                </div>

            ))}

        </div>

    );
}

// END_GDP_CATALOGUE_DETAILS_V5


// GDP_CATALOGUE_CLEAN_PHOTOS_V7
function MediaCard({ reservation, onOpen, eager = false }: MediaCardProps) {
  const mediaUrl = reservation.photoCampagneUrl || '';
  const isVideoFile = isVideo(mediaUrl);
  const panneauNom = getPanneauNom(reservation.lignes);
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      className="group relative bg-white rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl transition-all duration-300 transform hover:-translate-y-1"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div
        className="relative aspect-[4/3] bg-gray-100 overflow-hidden cursor-zoom-in"
        onClick={(e) => {
            if ((e.target as HTMLElement).closest('button, a')) return;
            if (mediaUrl) onOpen(reservation);
        }}
    >
        {mediaUrl ? (
          isVideoFile ? (
            <GdpCatalogueVideoPreview
            key={mediaUrl}
            src={mediaUrl}
            className="w-full h-full object-cover"
        />
          ) : (
            <GdpCataloguePreview
              src={mediaUrl}
              alt={reservation.numero_commande}
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
              sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, (max-width: 1279px) 25vw, (max-width: 1535px) 20vw, 16.7vw"
              eager={eager}
            />
          )
        ) : (
          <div className="w-full h-full flex items-center justify-center text-gray-300 bg-gray-100">
            <Camera size={48} />
          </div>
        )}

        <div
          className={`absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent transition-opacity duration-300 ${
            isHovered ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between">
            <button
              onClick={() => onOpen(reservation)}
              className="px-4 py-2 bg-white/20 backdrop-blur-sm hover:bg-white/30 text-white rounded-full text-sm font-bold transition flex items-center gap-2"
            >
              <Maximize2 size={16} />
              Agrandir
            </button>
            <div className="flex gap-2">
              <button
                onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onOpen(reservation);
    }}
                className="p-2 bg-white/20 backdrop-blur-sm hover:bg-white/30 text-white rounded-full transition"
                aria-label="Ouvrir"
              >
                <Eye size={18} />
              </button>
              <button
                onClick={() =>
                  downloadMedia(mediaUrl, reservation.numero_commande || String(reservation.id_reservation))
                }
                className="p-2 bg-white/20 backdrop-blur-sm hover:bg-white/30 text-white rounded-full transition"
                aria-label="Télécharger"
              >
                <Download size={18} />
              </button>
            </div>
          </div>
        </div>

        

        

        
      </div>

      <div className="p-1.5 sm:p-2 lg:p-3 space-y-2 min-w-0">

        <CatalogueMediaDetails
            reservation={reservation}
        />

        <div className="flex items-center gap-2 pt-1">
          <button
            onClick={() => onOpen(reservation)}
            className="flex-1 py-2 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2"
          >
            <Eye size={14} />
            Voir en grand
          </button>
          <button
            onClick={() =>
              downloadMedia(mediaUrl, reservation.numero_commande || String(reservation.id_reservation))
            }
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition flex items-center gap-1"
            aria-label="Télécharger"
          >
            <Download size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// PAGINATION (déclaré au niveau module)
// ============================================================

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  totalFiltered: number;
  itemsPerPage: number;
  itemsPerPageOptions: number[];
  onGoToPage: (p: number) => void;
  onItemsPerPageChange: (n: number) => void;
}

function PaginationControls({
  currentPage,
  totalPages,
  startIndex,
  endIndex,
  totalFiltered,
  itemsPerPage,
  itemsPerPageOptions,
  onGoToPage,
  onItemsPerPageChange,
}: PaginationProps) {
  if (totalFiltered === 0) return null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-gray-200 mt-6">
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <span>Affichage de</span>
        <span className="font-bold">{startIndex + 1}</span>
        <span>à</span>
        <span className="font-bold">{endIndex}</span>
        <span>sur</span>
        <span className="font-bold">{totalFiltered}</span>
        <span>éléments</span>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">Afficher</span>
          <select
            value={itemsPerPage}
            onChange={(e) => onItemsPerPageChange(Number(e.target.value) || 12)}
            className="px-2 py-1 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            {itemsPerPageOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => onGoToPage(1)}
            disabled={currentPage === 1}
            className="px-3 py-1 rounded-lg border border-gray-300 text-sm disabled:opacity-50 hover:bg-gray-50 transition"
          >
            ⏮
          </button>
          <button
            onClick={() => onGoToPage(currentPage - 1)}
            disabled={currentPage === 1}
            className="px-3 py-1 rounded-lg border border-gray-300 text-sm disabled:opacity-50 hover:bg-gray-50 transition"
          >
            <ChevronLeft size={16} />
          </button>

          <span className="px-3 py-1 text-sm font-medium min-w-[60px] text-center">
            {currentPage} / {totalPages || 1}
          </span>

          <button
            onClick={() => onGoToPage(currentPage + 1)}
            disabled={currentPage === totalPages || totalPages === 0}
            className="px-3 py-1 rounded-lg border border-gray-300 text-sm disabled:opacity-50 hover:bg-gray-50 transition"
          >
            <ChevronRight size={16} />
          </button>
          <button
            onClick={() => onGoToPage(totalPages)}
            disabled={currentPage === totalPages || totalPages === 0}
            className="px-3 py-1 rounded-lg border border-gray-300 text-sm disabled:opacity-50 hover:bg-gray-50 transition"
          >
            ⏭
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// COMPOSANT PRINCIPAL
// ============================================================



// GDP_CATALOGUE_CLIENTS_V1
// GDP_CATALOGUE_RESPONSIVE_V2

interface CatalogueClientGroup {
  key: string;
  name: string;
  latest: number;
  items: ReservationWithPhoto[];
}

const catalogueUploadTime = (
  item: ReservationWithPhoto
): number => {

  const time = Date.parse(item.date_upload_photo || '');

  return Number.isFinite(time) ? time : 0;
};

const groupCatalogueClients = (
  items: ReservationWithPhoto[]
): CatalogueClientGroup[] => {

  const groups =
    new Map<string, CatalogueClientGroup>();

  for (const item of items) {

    const name =
      item.client?.nom?.trim() || 'Client non renseigne';

    const clientId = item.client?.id;

    const key =
      clientId !== undefined &&
      clientId !== null &&
      String(clientId).trim() !== ''
        ? 'client:' + String(clientId)
        : 'reservation:' + item.id_reservation;

    let group = groups.get(key);

    if (!group) {

      group = {
        key,
        name,
        latest: 0,
        items: []
      };

      groups.set(key, group);
    }

    group.items.push(item);

    group.latest = Math.max(
      group.latest,
      catalogueUploadTime(item)
    );
  }

  for (const group of groups.values()) {

    group.items.sort((a, b) =>

      catalogueUploadTime(b) -
      catalogueUploadTime(a) ||

      Number(b.id_reservation) -
      Number(a.id_reservation)

    );
  }

  return Array.from(groups.values()).sort((a, b) =>

    b.latest - a.latest ||

    a.name.localeCompare(b.name, 'fr') ||

    a.key.localeCompare(b.key)

  );
};

function CatalogueClientHeading({
  group
}: {
  group: CatalogueClientGroup;
}) {

  const videos = group.items.filter(
    item => isVideo(item.photoCampagneUrl)
  ).length;

  const photos = group.items.length - videos;

  return (

    <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 border-b border-gray-200 pb-1.5 sm:pb-2 mb-2 min-w-0">

      <div className="flex items-center gap-2 min-w-0">

        <div className="w-6 h-6 sm:w-8 sm:h-8 shrink-0 rounded-md sm:rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-sm">

          {group.name.charAt(0).toUpperCase()}

        </div>

        <h3 className="font-bold text-gray-900 text-xs sm:text-sm lg:text-base break-words min-w-0">

          {group.name}

        </h3>

      </div>

      <div className="flex flex-wrap items-center gap-2 text-[10px] sm:text-xs text-gray-500">

        {photos > 0 && (
          <span>{photos} photo(s)</span>
        )}

        {videos > 0 && (
          <span>{videos} video(s)</span>
        )}

        {group.latest > 0 && (

          <span className="hidden sm:inline">

            Dernier ajout : {formatDate(
              new Date(group.latest).toISOString()
            )}

          </span>

        )}

      </div>

    </div>
  );
}

// END_GDP_CATALOGUE_CLIENTS_V1


const ITEMS_PER_PAGE_OPTIONS = [12, 24, 48, 96, 192];

export function CatalogueContent({ user }: CatalogueContentProps) {
  const [reservations, setReservations] = useState<ReservationWithPhoto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filterType, setFilterType] = useState<'all' | 'photo' | 'video'>('all');
  const [selectedImage, setSelectedImage] = useState<ReservationWithPhoto | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [itemsPerPage, setItemsPerPage] = useState<number>(12);
  const [totalItems, setTotalItems] = useState<number>(0);

  const fetchReservationsWithPhotos = async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      // ✅ On récupère tout côté serveur (pas de pagination serveur),
      //    la pagination est faite localement.
      const response = await gdpPanelNetworkRead('/api/commercials/catalogue-photos?limit=9999&offset=0', {
        method: 'GET',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });

      const data = await response.json();

      if (data.success) {
        const sortedData: ReservationWithPhoto[] = (data.data as ReservationWithPhoto[]).sort(
          (a, b) => {
            const dateA = new Date(a.date_upload_photo || 0).getTime();
            const dateB = new Date(b.date_upload_photo || 0).getTime();
            return dateB - dateA;
          }
        );

        const formattedData = sortedData.map((item) => ({
          ...item,
          lignes: Array.isArray(item.lignes) ? item.lignes : [],
        }));

        setReservations(formattedData);
        setTotalItems(typeof data.total === 'number' ? data.total : formattedData.length);
        setCurrentPage(1);
      } else {
        setError(data.message || data.error || 'Erreur de chargement');
      }
    } catch (err) {
      console.error('Erreur:', err);
      setError('Erreur de connexion au serveur');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReservationsWithPhotos();
  }, []);

  const handleOpenLightbox = (r: ReservationWithPhoto) => {
    setSelectedImage(r);
    setIsLightboxOpen(true);
  };

  const handleCloseLightbox = () => {
    setIsLightboxOpen(false);
    setSelectedImage(null);
  };

  // ✅ Filtrage (searchLower calculé une fois)
  const searchLower = searchTerm.trim().toLowerCase();
  const filteredReservations = reservations.filter((r) => {
    const matchSearch =
      !searchLower ||
      r.numero_commande?.toLowerCase().includes(searchLower) ||
      r.client?.nom?.toLowerCase().includes(searchLower) ||
      r.lignes?.some((l) => l.panneau?.nom?.toLowerCase().includes(searchLower));

    const matchType =
      filterType === 'all' ||
      (filterType === 'photo' && !isVideo(r.photoCampagneUrl)) ||
      (filterType === 'video' && isVideo(r.photoCampagneUrl));

    return matchSearch && matchType;
  });

  // ✅ Pagination
  const groupedClients =
    groupCatalogueClients(filteredReservations);

  const orderedReservations =
    groupedClients.flatMap(group => group.items);

  const totalFiltered = orderedReservations.length;

  const totalPages = Math.max(
    1,
    Math.ceil(totalFiltered / itemsPerPage)
  );

  const startIndex =
    (currentPage - 1) * itemsPerPage;

  const endIndex = Math.min(
    startIndex + itemsPerPage,
    totalFiltered
  );

  const currentItems = orderedReservations.slice(
    startIndex,
    endIndex
  );

  const visibleIds = new Set(
    currentItems.map(item => item.id_reservation)
  );

  const currentClientGroups = groupedClients
    .map(group => ({
      ...group,
      items: group.items.filter(
        item => visibleIds.has(item.id_reservation)
      )
    }))
    .filter(group => group.items.length > 0);

  const goToPage = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  const handleItemsPerPageChange = (value: number) => {
    setItemsPerPage(value);
    setCurrentPage(1);
  };

  // ✅ Compteurs
  const totalPhotos = reservations.filter((r) => r.photoCampagneUrl && !isVideo(r.photoCampagneUrl)).length;
  const totalVideos = reservations.filter((r) => r.photoCampagneUrl && isVideo(r.photoCampagneUrl)).length;

  return (
    <div className="bg-gray-50 rounded-xl">
      {/* Filtres */}
      <div className="bg-white rounded-t-xl border-b border-gray-200 px-4 sm:px-6 py-4">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <div className="flex-1 min-w-0 sm:min-w-[180px] relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Rechercher..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div className="flex gap-1.5 flex-wrap">
            <button
              onClick={() => {
                setFilterType('all');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                filterType === 'all' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              📋 Tous ({reservations.length})
            </button>
            <button
              onClick={() => {
                setFilterType('photo');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                filterType === 'photo' ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              📷 Photos ({totalPhotos})
            </button>
            <button
              onClick={() => {
                setFilterType('video');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                filterType === 'video' ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              🎬 Vidéos ({totalVideos})
            </button>
          </div>
          <div className="flex gap-1 border border-gray-200 rounded-lg overflow-hidden flex-shrink-0">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 transition ${
                viewMode === 'grid' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
              }`}
              aria-label="Vue grille"
            >
              <Grid size={16} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 transition ${
                viewMode === 'list' ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
              }`}
              aria-label="Vue liste"
            >
              <List size={16} />
            </button>
          </div>
          <button
            onClick={fetchReservationsWithPhotos}
            className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold hover:bg-blue-700 transition flex items-center gap-1.5"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Rafraîchir</span>
          </button>
        </div>
      </div>

      {/* Contenu */}
      <div className="p-4 sm:p-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-64">
            <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
            <p className="mt-4 text-gray-500">Chargement des preuves d'affichage...</p>
          </div>
        ) : error ? (
          <div className="text-center py-12 bg-white rounded-xl border-2 border-red-200">
            <div className="text-4xl mb-4">⚠️</div>
            <p className="text-red-600 font-bold">{error}</p>
            <button
              onClick={fetchReservationsWithPhotos}
              className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition"
            >
              Réessayer
            </button>
          </div>
        ) : currentItems.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border-2 border-gray-200">
            <div className="text-6xl mb-4">📭</div>
            <p className="text-gray-500 font-bold text-lg">Aucune preuve d'affichage</p>
            <p className="text-gray-400 text-sm mt-1">
              {searchTerm
                ? 'Aucun résultat pour votre recherche'
                : "Aucune photo ou vidéo n'a encore été uploadée"}
            </p>
          </div>
        ) : viewMode === 'grid' ? (
          <>
            <div className="space-y-3 sm:space-y-4 lg:space-y-5 w-full min-w-0">
              {currentClientGroups.map((group) => (

                <section
                  key={group.key}
                  className="bg-white rounded-lg sm:rounded-xl border border-gray-200 p-1.5 sm:p-2 lg:p-3 w-full min-w-0"
                >

                  <CatalogueClientHeading group={group} />

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-1.5 sm:gap-2 lg:gap-3 items-start w-full min-w-0 [&>*]:min-w-0 [&>*]:w-full">

                    {group.items.map((reservation) => (

                      <MediaCard
                        key={reservation.id_reservation}
                        eager={currentItems.slice(0, 2).includes(reservation)}
                        reservation={reservation}
                        onOpen={handleOpenLightbox}
                      />

                    ))}

                  </div>

                </section>

              ))}

            </div>
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              startIndex={startIndex}
              endIndex={endIndex}
              totalFiltered={totalFiltered}
              itemsPerPage={itemsPerPage}
              itemsPerPageOptions={ITEMS_PER_PAGE_OPTIONS}
              onGoToPage={goToPage}
              onItemsPerPageChange={handleItemsPerPageChange}
            />
          </>
        ) : (
          <>
            <div className="space-y-3 sm:space-y-4 lg:space-y-5 w-full min-w-0">
              {currentClientGroups.map(group => (

                <section
                  key={group.key}
                  className="bg-white rounded-xl border border-gray-200 p-3 sm:p-4"
                >

                  <CatalogueClientHeading group={group} />

                  <div className="space-y-3">

                    {group.items.map((reservation) => (
                <div
                  key={reservation.id_reservation}
                  className="bg-white rounded-xl border-2 border-gray-200 p-4 flex flex-col sm:flex-row gap-4 hover:border-blue-300 hover:shadow-lg transition"
                >
                  <div
        className="relative rounded-lg overflow-hidden bg-gray-100 w-full sm:w-48 h-32 flex-shrink-0 cursor-zoom-in"
        onClick={() => {
            if (reservation.photoCampagneUrl) {
                handleOpenLightbox(reservation);
            }
        }}
    >
                    {reservation.photoCampagneUrl ? (
                      isVideo(reservation.photoCampagneUrl) ? (
                        <GdpCatalogueVideoPreview
            key={reservation.photoCampagneUrl}
            src={reservation.photoCampagneUrl}
            className="w-full h-full object-cover"
        />
                      ) : (
                        <GdpCataloguePreview
                          src={reservation.photoCampagneUrl}
                          alt="Preuve"
                          className="w-full h-full object-cover"
                          sizes="(max-width: 639px) 100vw, 192px"
                          eager={currentItems.slice(0, 2).includes(reservation)}
                        />
                      )
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-400">
                        <Camera size={30} />
                      </div>
                    )}
                    
                  </div>
                  <div className="flex-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            reservation.statut === 'ACTIVE'
                              ? 'bg-emerald-100 text-emerald-700'
                              : reservation.statut === 'Diffusée'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {reservation.statut || 'En attente'}
                        </span>
                      </div>
                      <CatalogueMediaDetails reservation={reservation} />
                      
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleOpenLightbox(reservation)}
                        className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg text-xs font-bold transition"
                      >
                        <Eye size={14} className="inline mr-1" />
                        Voir
                      </button>
                      <button
                        onClick={() =>
                          downloadMedia(
                            reservation.photoCampagneUrl,
                            reservation.numero_commande || String(reservation.id_reservation)
                          )
                        }
                        className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-lg text-xs font-bold transition"
                      >
                        <Download size={14} className="inline mr-1" />
                        Télécharger
                      </button>
                    </div>
                  </div>
                </div>
              ))}
                  </div>

                </section>

              ))}

            </div>
            <PaginationControls
              currentPage={currentPage}
              totalPages={totalPages}
              startIndex={startIndex}
              endIndex={endIndex}
              totalFiltered={totalFiltered}
              itemsPerPage={itemsPerPage}
              itemsPerPageOptions={ITEMS_PER_PAGE_OPTIONS}
              onGoToPage={goToPage}
              onItemsPerPageChange={handleItemsPerPageChange}
            />
          </>
        )}
      </div>

      {/* Stats */}
      <div className="bg-white rounded-b-xl border-t border-gray-200 px-4 sm:px-6 py-3">
        <div className="flex flex-wrap justify-between items-center gap-2 text-xs sm:text-sm text-gray-500">
          <div className="flex flex-wrap gap-3">
            <span className="font-bold">📊 {filteredReservations.length} réservation(s)</span>
            <span className="font-semibold text-blue-600">{groupedClients.length} client(s)</span>
            <span>📷 {totalPhotos} photo(s)</span>
            <span>🎬 {totalVideos} vidéo(s)</span>
          </div>
          <div className="flex items-center gap-2">
            <span>📅 {new Date().toLocaleDateString()}</span>
            <span className="text-gray-300">|</span>
            <span className="text-xs">
              Page {currentPage} / {totalPages}
            </span>
          </div>
        </div>
      </div>

      {/* Lightbox */}
      {isLightboxOpen && selectedImage && (
        createPortal(
        <Lightbox
            key={selectedImage.id_reservation}
            reservation={selectedImage}
            onClose={handleCloseLightbox}
        />,
        document.body
    )
      )}
    </div>
  );
}