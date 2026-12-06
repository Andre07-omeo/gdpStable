'use client';
import { gdpPanelNetworkRead } from '@/lib/gdpPanelNetworkRead';


// GDP_OSM_STABLE_V1
// GDP_LEAFLET_PUBLIC_CSS_V2

export const dynamic = 'force-dynamic';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { PanneauDetailModal } from './map/PanneauDetailModal';
import { PanneauMap, FaceMap } from './map/types';
import { useCart } from '@/context/CartContext';

import { FilterButton } from './filters/FilterButton';
import { filterPanneaux } from './filters/filterLogic';
import { PanneauFiltersState } from './filters/types';
import {
  loadReservationsByFace,
  ReservationsMap,
} from './filters/reservationsLoader';

const DEFAULT_CENTER: [number, number] = [-4.325, 15.322];
const DEFAULT_ZOOM = 14;

type MapMode = 'plan' | 'nuit' | 'satellite' | 'osm';

const TILE_URLS: Record<
  MapMode,
  { url: string; attribution: string; maxZoom: number; filter?: string }
> = {
  plan: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, USGS, NOAA',
    maxZoom: 19,
    filter: 'saturate(0.55) brightness(1.04)',
  },
  nuit: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, USGS, NOAA',
    maxZoom: 19,
    filter: 'invert(100%) hue-rotate(180deg) brightness(90%) contrast(105%)',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
    maxZoom: 19,
    filter: 'none',
  },
  osm: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
    filter: 'none',
  },
};

interface MapComponentProps {
  panneaux?: PanneauMap[];
  reservationsMap?: ReservationsMap;
  userLocation: { lat: number; lng: number } | null;
  locationError?: string | null;
  onMarkerClick?: (panneau: PanneauMap) => void;
  onReserveClick?: (panneau: PanneauMap, face?: any) => void;
  onAddToCart?: (panneau: PanneauMap, face?: any) => void;
}

const normalizeFaceId = (id: number | string): number => {
  if (typeof id === 'number') return id;
  const parsed = parseInt(String(id), 10);
  return isNaN(parsed) ? 0 : parsed;
};

const DEFAULT_FILTERS: PanneauFiltersState = {
  search: '',
  situation: 'tous',
  faceSituation: 'tous',
  echeanceActive: false,
  echeanceDebut: '',
  echeanceFin: '',
};

function MapModeSwitcher({
  mode,
  onChange,
}: {
  mode: MapMode;
  onChange: (m: MapMode) => void;
}) {
  const options: { id: MapMode; label: string; icon: string }[] = [
    { id: 'plan', label: 'Clair', icon: '☀️' },
    { id: 'nuit', label: 'Nuit', icon: '🌙' },
    { id: 'satellite', label: 'Satellite', icon: '🛰️' },
    { id: 'osm', label: 'OSM', icon: '🗺️' },
  ];

  return (
    <div className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 2xl:top-6 2xl:right-6 z-[500] max-w-[calc(100vw-6.5rem)] sm:max-w-none overflow-x-auto flex gap-1 2xl:gap-1.5 bg-white/95 backdrop-blur-md rounded-full shadow-lg border border-gray-200 p-1 2xl:p-1.5">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => onChange(opt.id)}
          className={`shrink-0 flex items-center gap-1 2xl:gap-1.5 px-2 py-1.5 sm:px-3 sm:py-2 2xl:px-4 2xl:py-2.5 min-[2200px]:px-5 min-[2200px]:py-3 rounded-full text-[10px] sm:text-xs 2xl:text-sm min-[2200px]:text-base font-bold transition-all active:scale-95 ${
            mode === opt.id
              ? 'bg-blue-600 text-white shadow-md'
              : 'text-gray-600 hover:bg-gray-100'
          }`}
          title={opt.label}
        >
          <span className="text-xs sm:text-sm 2xl:text-base min-[2200px]:text-lg leading-none">
            {opt.icon}
          </span>
          <span className="hidden sm:inline">{opt.label}</span>
        </button>
      ))}
    </div>
  );
}

export default function MapComponent({
  panneaux: panneauxProps = [],
  reservationsMap: reservationsMapProp,
  userLocation,
  locationError = null,
  onMarkerClick,
  onReserveClick,
  onAddToCart,
}: MapComponentProps) {
  const [center, setCenter] = useState<[number, number]>(DEFAULT_CENTER);
  const [zoom] = useState(DEFAULT_ZOOM);
  const [isMounted, setIsMounted] = useState(false);
  const [mapMode, setMapMode] = useState<MapMode>('osm');

  const [panneaux, setPanneaux] = useState<PanneauMap[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPanneau, setSelectedPanneau] = useState<PanneauMap | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [filters, setFilters] = useState<PanneauFiltersState>(DEFAULT_FILTERS);

  const [reservationsMap, setReservationsMap] = useState<ReservationsMap>(
    reservationsMapProp || (new globalThis.Map() as ReservationsMap)
  );

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<any>(null);
  const mapInstanceRef = useRef<any>(null);
  const tileLayerRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const hasCenteredOnUser = useRef(false);

  const cart = useCart() as any;
  const addItem: ((item: any) => void) | undefined = cart?.addItem;
  const removeItem: ((id: number) => void) | undefined = cart?.removeItem;
  const isInCartFn: ((id: number) => boolean) | undefined = cart?.isInCart;
  const cartItems: any[] = Array.isArray(cart?.items) ? cart.items : [];

  const isInCart = useCallback(
    (faceId: number | string): boolean => {
      const normalized = normalizeFaceId(faceId);
      if (typeof isInCartFn === 'function') return !!isInCartFn(normalized);
      return cartItems.some((it) => normalizeFaceId(it?.id_face) === normalized);
    },
    [isInCartFn, cartItems]
  );

  const handleToggleCart = useCallback(
    (panneau: PanneauMap, face?: FaceMap | any) => {
      if (!face) return;
      const faceId = normalizeFaceId(face.id_face);
      if (!faceId) return;
      if (face.a_probleme === 1) return;

      if (isInCart(faceId)) {
        if (typeof removeItem === 'function') removeItem(faceId);
        return;
      }

      const cartItem = {
        id_face: faceId,
        id_panneau:
          typeof panneau.id_panneau === 'number'
            ? panneau.id_panneau
            : parseInt(String(panneau.id_panneau), 10),
        panneau_nom: panneau.nom || 'Panneau sans nom',
        panneau_adresse: panneau.adresse || 'Adresse non définie',
        panneau_ville: (panneau as any).ville || 'Non spécifié',
        panneau_quartier: (panneau as any).quartier || 'Non spécifié',
        orientation: face.orientation || 'N/A',
        type_face: face.type_face || 'Standard',
        dimension_m2: 'N/A',
        statut: face.status || 'Libre',
        date_debut: face.date_debut || undefined,
        date_fin: face.date_fin || undefined,
        prix_saisi: (face as any).prix_saisi || 0,
        hauteur_cm: (face as any).hauteur_cm || 0,
        largeur_cm: (face as any).largeur_cm || 0,
        id_face_original: faceId,
        currency: 'USD' as const,
      };

      if (typeof addItem === 'function') addItem(cartItem);
      if (onAddToCart) onAddToCart(panneau, face);
    },
    [isInCart, addItem, removeItem, onAddToCart]
  );

  const fetchPanneaux = useCallback(async () => {
    setLoading(true);
    try {
      const response = await gdpPanelNetworkRead('/api/panneaux', {
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error(`Erreur ${response.status}`);
      const data = await response.json();
      setPanneaux(data);
    } catch (error) {
      console.error('❌ Erreur chargement panneaux:', error);
      if (panneauxProps.length > 0) setPanneaux(panneauxProps);
    } finally {
      setLoading(false);
    }
  }, [panneauxProps]);

  useEffect(() => {
    if (reservationsMapProp) {
      setReservationsMap(reservationsMapProp);
    } else {
      loadReservationsByFace().then(setReservationsMap);
    }
  }, [reservationsMapProp]);

  useEffect(() => {
    fetchPanneaux();
  }, [fetchPanneaux]);

  useEffect(() => {
    setIsMounted(true);
    // GDP Leaflet local stylesheet.

    let leafletStylesheet =
      document.getElementById('leaflet-css') as HTMLLinkElement | null;

    if (!leafletStylesheet) {

      leafletStylesheet = document.createElement('link');
      leafletStylesheet.id = 'leaflet-css';
      leafletStylesheet.rel = 'stylesheet';

      document.head.appendChild(leafletStylesheet);
    }

    leafletStylesheet.href = '/vendor/leaflet/leaflet.css';
  }, []);

  useEffect(() => {
    if (userLocation && !hasCenteredOnUser.current) {
      hasCenteredOnUser.current = true;
      setCenter([userLocation.lat, userLocation.lng]);
    }
  }, [userLocation]);

  const panneauxFiltres = useMemo(() => {
    return filterPanneaux(panneaux, filters, reservationsMap);
  }, [panneaux, filters, reservationsMap]);

  const panneauxAvecCoordonnees = useMemo(() => {
    return panneauxFiltres.filter((p) => {
      if (
        p.latitude === null ||
        p.latitude === undefined ||
        p.longitude === null ||
        p.longitude === undefined ||
        String(p.latitude).trim() === '' ||
        String(p.longitude).trim() === ''
      ) return false;

      const lat = Number(p.latitude);
      const lng = Number(p.longitude);

      return (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180 &&
        !(lat === 0 && lng === 0)
      );
    });
  }, [panneauxFiltres]);

  const applyTileLayer = useCallback(
    (L: any, map: any, mode: MapMode) => {
      if (!L || !map) return;

      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
      }

      const config = TILE_URLS[mode];
      tileLayerRef.current = L.tileLayer(config.url, {
        attribution: config.attribution,
        maxZoom: config.maxZoom,
      }).addTo(map);

      const tilePane = mapContainerRef.current?.querySelector(
        '.leaflet-tile-pane'
      ) as HTMLElement | null;
      if (tilePane) {
        tilePane.style.filter = config.filter || 'none';
      }
    },
    []
  );

  const renderMarkers = useCallback(
    (L: any, markersLayer: any) => {
      if (!L || !markersLayer) return;
      markersLayer.clearLayers();

      const isLargeScreen =
        typeof window !== 'undefined' && window.innerWidth >= 2000;
      const panneauRadius = isLargeScreen ? 13 : 9;
      const userRadius = isLargeScreen ? 11 : 7;

      panneauxAvecCoordonnees.forEach((panneau) => {
        const lat = Number(panneau.latitude);
        const lng = Number(panneau.longitude);

        const marker = L.circleMarker([lat, lng], {
          radius: panneauRadius,
          fillColor: '#2563eb',
          color: '#ffffff',
          weight: isLargeScreen ? 3 : 2,
          opacity: 1,
          fillOpacity: 0.95,
        });

        marker.bindTooltip(panneau.nom || 'Panneau', {
          direction: 'top',
        });

        marker.on('click', () => {
          setSelectedPanneau(panneau);
          setIsModalOpen(true);
          if (onMarkerClick) onMarkerClick(panneau);
        });

        marker.addTo(markersLayer);
      });

      if (userLocation) {
        L.circleMarker([userLocation.lat, userLocation.lng], {
          radius: userRadius,
          fillColor: '#16a34a',
          color: '#ffffff',
          weight: isLargeScreen ? 3 : 2,
          opacity: 1,
          fillOpacity: 1,
        })
          .bindTooltip('Ma position')
          .addTo(markersLayer);
      }
    },
    [panneauxAvecCoordonnees, userLocation, onMarkerClick]
  );

  // Initialisation dynamique de Leaflet + ResizeObserver (phone -> 4K)
  useEffect(() => {
    if (!isMounted || loading || panneauxAvecCoordonnees.length === 0) return;
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    (async () => {
      const leafletModule = await import('leaflet');
      const L = leafletModule.default || leafletModule;
      if (cancelled || !mapContainerRef.current) return;

      leafletRef.current = L;

      const map = L.map(mapContainerRef.current, {
        center,
        zoom,
        zoomControl: false,
      });

      const markersLayer = L.layerGroup().addTo(map);

      mapInstanceRef.current = map;
      markersLayerRef.current = markersLayer;

      applyTileLayer(L, map, mapMode);
      renderMarkers(L, markersLayer);

      if (typeof ResizeObserver !== 'undefined') {

        resizeObserver = new ResizeObserver(() => {

          if (mapInstanceRef.current === map) {
            map.invalidateSize({ animate: false });
          }

        });

        resizeObserver.observe(mapContainerRef.current);
      }

      setTimeout(() => {

        if (
          !cancelled &&
          mapInstanceRef.current === map
        ) {
          map.invalidateSize({ animate: false });
        }

      }, 150);

    })().catch(error => {

      if (cancelled) return;

      console.error(
        '[GDP MAP] Initialisation Leaflet impossible',
        error
      );

      resizeObserver?.disconnect();

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
      }

    });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
        markersLayerRef.current = null;
      }
    };
  }, [isMounted, loading, panneauxAvecCoordonnees.length]);

  // Changement de mode (Clair / Nuit / Satellite / OSM)
  useEffect(() => {
    applyTileLayer(leafletRef.current, mapInstanceRef.current, mapMode);
  }, [mapMode, applyTileLayer]);

  // Rafraîchir les marqueurs quand les filtres ou panneaux changent
  useEffect(() => {
    renderMarkers(leafletRef.current, markersLayerRef.current);
  }, [renderMarkers]);

  const handleRecenterOnUser = () => {
    if (userLocation && mapInstanceRef.current) {
      mapInstanceRef.current.setView([userLocation.lat, userLocation.lng], 16);
    }
  };

  const containerClassName =
    'gdp-commercial-responsive-map relative w-full h-[70dvh] min-h-[280px] sm:h-[75dvh] sm:min-h-[400px] lg:h-[80dvh] lg:min-h-[500px] xl:h-[82dvh] min-[2000px]:min-h-[600px] overflow-hidden rounded-xl';

  if (!isMounted || loading) {
    return (
      <div
        className={`${containerClassName} flex items-center justify-center bg-gradient-to-br from-blue-900 to-blue-950`}
      >
        <div className="text-center px-4">
          <div className="w-12 h-12 sm:w-16 sm:h-16 2xl:w-20 2xl:h-20 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-white/80 text-xs sm:text-base 2xl:text-xl font-bold uppercase tracking-wider">
            {loading ? 'Chargement des panneaux...' : 'Chargement de la carte...'}
          </p>
        </div>
      </div>
    );
  }

  if (panneauxAvecCoordonnees.length === 0) {
    return (
      <div className={containerClassName}>
        <div className="h-full w-full flex items-center justify-center bg-gray-100 rounded-xl">
          <div className="text-center p-4 sm:p-8 max-w-lg 2xl:max-w-2xl">
            <div className="text-4xl sm:text-6xl 2xl:text-7xl mb-4">🗺️</div>
            <p className="text-gray-500 font-bold text-sm sm:text-lg 2xl:text-2xl">
              {panneaux.length === 0
                ? 'Aucun panneau trouvé'
                : 'Aucun panneau ne correspond aux filtres'}
            </p>
            <p className="text-gray-400 text-xs sm:text-sm 2xl:text-base mt-1">
              {panneaux.length === 0
                ? 'La base de données ne contient aucun panneau'
                : `${panneauxFiltres.length} / ${panneaux.length} panneau(x) affiché(s)`}
            </p>
            <button
              type="button"
              onClick={fetchPanneaux}
              className="mt-4 px-4 py-2 2xl:px-6 2xl:py-3 bg-blue-600 text-white rounded-lg text-xs sm:text-sm 2xl:text-base font-bold hover:bg-blue-700 transition active:scale-95"
            >
              🔄 Recharger
            </button>
          </div>
        </div>
        <FilterButton
          filters={filters}
          onFiltersChange={setFilters}
          totalResults={panneauxFiltres.length}
          totalPanneaux={panneaux.length}
        />
      </div>
    );
  }

  return (
    <div className={containerClassName}>
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      <MapModeSwitcher mode={mapMode} onChange={setMapMode} />

      <div className="absolute top-2.5 left-2.5 sm:top-4 sm:left-4 2xl:top-6 2xl:left-6 z-[500]">
        <FilterButton
          filters={filters}
          onFiltersChange={setFilters}
          totalResults={panneauxFiltres.length}
          totalPanneaux={panneaux.length}
        />
      </div>

      {userLocation && (
        <button
          type="button"
          onClick={handleRecenterOnUser}
          className="absolute bottom-5 right-2.5 sm:bottom-8 sm:right-4 2xl:bottom-10 2xl:right-6 z-[500] w-10 h-10 sm:w-11 sm:h-11 2xl:w-14 2xl:h-14 min-[2200px]:w-16 min-[2200px]:h-16 bg-white hover:bg-blue-50 text-blue-600 rounded-full shadow-lg border border-gray-200 flex items-center justify-center text-base sm:text-lg 2xl:text-2xl transition active:scale-95"
          title="Recentrer sur ma position"
        >
          📍
        </button>
      )}

      {locationError && (
        <div className="absolute bottom-3 left-3 2xl:bottom-6 2xl:left-6 z-[500] bg-amber-50 border border-amber-200 text-amber-800 text-xs 2xl:text-sm px-3 py-1.5 2xl:px-4 2xl:py-2 rounded-lg shadow">
          {locationError}
        </div>
      )}

      {isModalOpen && selectedPanneau && (
        <PanneauDetailModal
          panneau={selectedPanneau}
          onClose={() => {
            setIsModalOpen(false);
            setSelectedPanneau(null);
          }}
          onReserveClick={onReserveClick}
          onAddToCart={handleToggleCart}
          isInCart={isInCart}
        />
      )}
    </div>
  );
}