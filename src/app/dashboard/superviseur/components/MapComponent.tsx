
'use client';

// GDP_SUPERVISEUR_MAP_V3

import {
    useEffect,
    useMemo,
    useRef,
    useState
} from 'react';

import type * as Leaflet from 'leaflet';

import './leaflet-local.css';

import {
    Search,
    MapPin,
    LocateFixed,
    Maximize,
    Minimize,
    Sun,
    Moon,
    Layers,
    X
} from 'lucide-react';

import {
    getMarkerColorAndStatus,
    MARKER_COLORS
} from '../../commercial/components/map/markerLogic';

import type {
    PanneauMap
} from '../../commercial/components/map/types';

interface MapComponentProps {

    panneaux: any[];

    userLocation: {
        lat: number;
        lng: number;
    } | null;

    onMarkerClick: (panneau: any) => void;

    hideInfoWindow?: boolean;

    locationError?: string | null;
}

type Status =
    'all' |
    'red' |
    'yellow' |
    'blue' |
    'green' |
    'gray';

const COLORS = [
    {
        id: 'red',
        label: 'En panne'
    },
    {
        id: 'yellow',
        label: 'Occupé sans photo'
    },
    {
        id: 'blue',
        label: 'En affichage'
    },
    {
        id: 'green',
        label: 'Faces disponibles'
    },
    {
        id: 'gray',
        label: 'Aucune face'
    }
] as const;

const CENTER: [number, number] = [
    -4.325,
    15.322
];

function normalize(value: unknown) {

    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function getCoordinates(
    latitude: unknown,
    longitude: unknown
): [number, number] | null {

    if (
        latitude === null ||
        latitude === undefined ||
        latitude === '' ||
        longitude === null ||
        longitude === undefined ||
        longitude === ''
    ) return null;

    const lat = Number(latitude);
    const lng = Number(longitude);

    if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        Math.abs(lat) > 90 ||
        Math.abs(lng) > 180 ||
        (lat === 0 && lng === 0)
    ) return null;

    return [lat,lng];
}

export default function MapComponent({

    panneaux,
    userLocation,
    onMarkerClick,
    locationError

}: MapComponentProps) {

    // GDP_SUPERVISOR_MAP_RESPONSIVE_V4
    // GDP_MAP_FULL_VIEWPORT_V5
    // GDP_MAP_FLEX_RESPONSIVE_V6

    

    

    const containerRef =
        useRef<HTMLDivElement | null>(null);

    const mapRef =
        useRef<Leaflet.Map | null>(null);

    const libraryRef =
        useRef<typeof Leaflet | null>(null);

    const layerRef =
        useRef<Leaflet.LayerGroup | null>(null);

    const gpsRef =
        useRef<Leaflet.CircleMarker | null>(null);

    const callbackRef =
        useRef(onMarkerClick);

    const fittedRef = useRef(false);

    const [ready,setReady] = useState(false);

    const [error,setError] =
        useState<string | null>(null);

    const [search,setSearch] = useState('');

    const [status,setStatus] =
        useState<Status>('all');

    const [night,setNight] = useState(false);

    const [fullscreen,setFullscreen] =
        useState(false);

    const [legend,setLegend] =
        useState(false);

    useEffect(() => {

        callbackRef.current = onMarkerClick;

    },[onMarkerClick]);

    // ======================================
    // PREPARATION DES PANNEAUX
    // ======================================

    const items = useMemo(() => {

        return (panneaux || []).flatMap(panneau => {

            const position = getCoordinates(
                panneau.latitude,
                panneau.longitude
            );

            if (!position) return [];

            const result =
                getMarkerColorAndStatus(
                    panneau as PanneauMap
                );

            return [{
                panneau,
                position,
                color: result.color
            }];

        });

    },[panneaux]);

    const counts = useMemo(() => {

        return {
            all: items.length,
            red: items.filter(x => x.color === 'red').length,
            yellow: items.filter(x => x.color === 'yellow').length,
            blue: items.filter(x => x.color === 'blue').length,
            green: items.filter(x => x.color === 'green').length,
            gray: items.filter(x => x.color === 'gray').length
        };

    },[items]);

    const filtered = useMemo(() => {

        const query = normalize(search);

        return items.filter(item => {

            if (
                status !== 'all' &&
                item.color !== status
            ) return false;

            if (!query) return true;

            const panneau = item.panneau;

            const text = normalize([

                panneau.id_panneau,
                panneau.idPan,
                panneau.nom,
                panneau.adresse,
                panneau.commune,
                panneau.ville,
                panneau.dimension

            ].join(' '));

            return query.split(/\s+/)
                .every(word => text.includes(word));

        });

    },[items,search,status]);

    // ======================================
    // INITIALISATION UNIQUE DE LA CARTE
    // ======================================

    useEffect(() => {

        let active = true;

        let instance: Leaflet.Map | null = null;

        let observer: ResizeObserver | null = null;

        async function init() {

            try {

                const module = await import('leaflet');

                if (
                    !active ||
                    !containerRef.current
                ) return;

                const L = module.default ?? module;

                libraryRef.current = L;

                instance = L.map(
                    containerRef.current,
                    {
                        center: CENTER,
                        zoom: 13,
                        minZoom: 3,
                        maxZoom: 19,
                        zoomControl: false,
                        scrollWheelZoom: true,
                        doubleClickZoom: true,
                        touchZoom: true,
                        preferCanvas: true
                    }
                );

                mapRef.current = instance;
                fittedRef.current = false;

                L.tileLayer(
                    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                    {
                        maxZoom: 19,
                        keepBuffer: 2,
                        updateWhenIdle: true,
                        attribution:
                            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    }
                )
                .on('tileerror', () => {

                    if (active) {

                        setError(
                            'Certaines tuiles de la carte sont indisponibles.'
                        );
                    }
                })
                .on('tileload', () => {

                    if (active) setError(null);
                })
                .addTo(instance);

                L.control.zoom({
                    position: 'bottomleft'
                }).addTo(instance);

                L.control.scale({
                    position: 'bottomleft',
                    imperial: false
                }).addTo(instance);

                layerRef.current =
                    L.layerGroup().addTo(instance);

                if (
                    typeof ResizeObserver !== 'undefined'
                ) {

                    observer = new ResizeObserver(() => {

                        instance?.invalidateSize({
                            pan: false
                        });

                    });

                    observer.observe(
                        containerRef.current
                    );
                }

                setReady(true);

            } catch (error) {

                console.error(
                    '[GDP SUPERVISOR MAP]',
                    error
                );

                if (active) {

                    setError(
                        'Impossible de charger OpenStreetMap.'
                    );
                }
            }
        }

        void init();

        return () => {

            active = false;

            observer?.disconnect();

            instance?.remove();

            mapRef.current = null;

            layerRef.current = null;

            gpsRef.current = null;

            libraryRef.current = null;

        };

    },[]);

    // ======================================
    // MARQUEURS DES PANNEAUX
    // ======================================

    useEffect(() => {

        const L = libraryRef.current;

        const map = mapRef.current;

        const layer = layerRef.current;

        if (!ready || !L || !map || !layer) return;

        layer.clearLayers();

        for (const item of filtered) {

            const panneau = item.panneau;

            const color =
                MARKER_COLORS[item.color].main;

            const pin =
                document.createElement('div');

            pin.className =
                'gdp-supervisor-pin' +
                (
                    item.color === 'red'
                    ? ' gdp-supervisor-pin-alert'
                    : ''
                );

            pin.style.backgroundColor = color;

            const number =
                document.createElement('span');

            number.textContent = String(
                panneau.faces?.length || 0
            );

            pin.appendChild(number);

            const icon = L.divIcon({

                className: 'gdp-supervisor-marker',

                html: pin,

                iconSize: [30,34],

                iconAnchor: [15,34],

                tooltipAnchor: [0,-30]
            });

            const marker = L.marker(
                item.position,
                {
                    icon,
                    title: String(
                        panneau.nom ||
                        panneau.idPan ||
                        panneau.id_panneau
                    ),
                    zIndexOffset:
                        item.color === 'red' ? 500 : 0
                }
            );

            const tooltip =
                document.createElement('div');

            const name =
                document.createElement('strong');

            name.textContent = String(
                panneau.nom ||
                panneau.idPan ||
                'Panneau'
            );

            tooltip.appendChild(name);

            if (panneau.adresse) {

                const address =
                    document.createElement('div');

                address.textContent =
                    String(panneau.adresse);

                tooltip.appendChild(address);
            }

            marker.bindTooltip(
                tooltip,
                {
                    direction: 'top',
                    opacity: 1
                }
            );

            // Le superviseur peut ouvrir aussi
            // les panneaux qui sont en panne.

            marker.on('click', () => {

                callbackRef.current(panneau);
            });

            marker.addTo(layer);
        }

        if (
            items.length &&
            !fittedRef.current
        ) {

            map.fitBounds(
                L.latLngBounds(
                    items.map(item => item.position)
                ),
                {
                    padding: [35,35],
                    maxZoom: 15
                }
            );

            fittedRef.current = true;
        }

    },[ready,items,filtered]);

    // ======================================
    // POSITION DU SUPERVISEUR
    // ======================================

    useEffect(() => {

        const L = libraryRef.current;

        const map = mapRef.current;

        if (!ready || !L || !map) return;

        const position = userLocation
            ? getCoordinates(
                userLocation.lat,
                userLocation.lng
            )
            : null;

        if (!position) {

            gpsRef.current?.remove();

            gpsRef.current = null;

            return;
        }

        if (gpsRef.current) {

            gpsRef.current.setLatLng(position);

        } else {

            gpsRef.current = L.circleMarker(
                position,
                {
                    radius: 9,
                    color: '#ffffff',
                    weight: 3,
                    fillColor: '#2563eb',
                    fillOpacity: 1
                }
            ).addTo(map);

            gpsRef.current.bindTooltip(
                'Votre position'
            );
        }

    },[ready,userLocation]);

    // ======================================
    // COMMANDES DE NAVIGATION
    // ======================================

    function locateUser() {

        if (!userLocation) return;

        const position = getCoordinates(
            userLocation.lat,
            userLocation.lng
        );

        if (position) {

            mapRef.current?.flyTo(
                position,
                16
            );
        }
    }

    function fitResults() {

        const L = libraryRef.current;

        const map = mapRef.current;

        if (!L || !map || !filtered.length) {
            return;
        }

        map.fitBounds(
            L.latLngBounds(
                filtered.map(item => item.position)
            ),
            {
                padding: [40,40],
                maxZoom: 17
            }
        );
    }

    useEffect(() => {

        const onKey = (event: KeyboardEvent) => {

            if (event.key === 'Escape') {

                setFullscreen(false);
            }
        };

        window.addEventListener(
            'keydown',
            onKey
        );

        return () => {

            window.removeEventListener(
                'keydown',
                onKey
            );
        };

    },[]);

    // ======================================
    // INTERFACE DU SUPERVISEUR
    // ======================================

    

    useEffect(() => {

                    const frame =
                        window.requestAnimationFrame(() => {

                            mapRef.current?.invalidateSize({
                                pan: false,
                                animate: false
                            });

                        });

                    return () =>
                        window.cancelAnimationFrame(frame);

                }, [fullscreen, ready]);

    

    

    const buttonClass =
        'inline-flex items-center justify-center gap-1 h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-blue-50 disabled:opacity-40 shrink-0';

    return (

        <section
            
            data-gdp-supervisor-map="true"
            
            className={
                fullscreen
                ? 'fixed inset-0 z-[9999] flex flex-col bg-white'
                : 'relative isolate flex flex-col flex-1 w-full min-w-0 min-h-0 overflow-hidden bg-white'
            }
        >

            <div className="shrink-0 border-b border-slate-200 p-1 sm:p-2 space-y-1 sm:space-y-2">

                <div className="flex items-center gap-2">

                    <div className="flex items-center gap-1.5 shrink-0">

                        <MapPin
                            size={16}
                            className="text-blue-600"
                        />

                        <span className="hidden sm:inline text-xs font-bold text-slate-800">
                            Carte des panneaux
                        </span>

                    </div>

                    <span className="text-[10px] sm:text-xs text-slate-500">
                        {filtered.length}/{items.length}
                    </span>

                    <div className="flex-1" />

                    <button
                        type="button"
                        onClick={() => setNight(v => !v)}
                        title="Changer le mode de carte"
                        className={buttonClass}
                    >

                        {night
                            ? <Sun size={15} />
                            : <Moon size={15} />
                        }

                        <span className="hidden lg:inline">
                            {night ? 'Clair' : 'Nuit'}
                        </span>

                    </button>

                    <button
                        type="button"
                        onClick={locateUser}
                        disabled={!userLocation}
                        title={
                            locationError ||
                            'Ma position GPS'
                        }
                        className={buttonClass}
                    >

                        <LocateFixed size={16} />

                        <span className="hidden lg:inline">
                            Ma position
                        </span>

                    </button>

                    <button
                        type="button"
                        onClick={() => setFullscreen(v => !v)}
                        title="Plein ecran"
                        className={buttonClass}
                    >

                        {fullscreen
                            ? <Minimize size={16} />
                            : <Maximize size={16} />
                        }

                    </button>

                </div>

                <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-1 sm:gap-2">

                    <div className="relative flex-1 min-w-0">

                        <Search
                            size={15}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />

                        <input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            onKeyDown={e => {

                                if (e.key === 'Enter') {

                                    fitResults();
                                }
                            }}
                            placeholder="Nom, adresse, commune..."
                            className="w-full h-8 sm:h-9 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 text-xs outline-none focus:border-blue-500"
                        />

                        {search && (

                            <button
                                type="button"
                                onClick={() => setSearch('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2"
                                aria-label="Effacer la recherche"
                            >
                                <X size={15} />
                            </button>

                        )}

                    </div>

                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">

                        <button
                            type="button"
                            onClick={() => setStatus('all')}
                            className={
                                buttonClass +
                                (status === 'all'
                                    ? ' !bg-blue-600 !text-white'
                                    : '')
                            }
                        >
                            Tous ({counts.all})
                        </button>

                        {COLORS.map(item => (

                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setStatus(
                                    status === item.id
                                    ? 'all'
                                    : item.id
                                )}
                                title={item.label}
                                aria-pressed={status === item.id}
                                className={
                                    buttonClass +
                                    (status === item.id
                                        ? ' ring-2 ring-blue-500'
                                        : '')
                                }
                            >

                                <span
                                    className="w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{
                                        backgroundColor:
                                            MARKER_COLORS[item.id].main
                                    }}
                                />

                                {counts[item.id]}

                            </button>

                        ))}

                        <button
                            type="button"
                            onClick={fitResults}
                            className={buttonClass}
                            disabled={!filtered.length}
                        >
                            Recentrer
                        </button>

                    </div>

                </div>

            </div>

            <div
                className={
                    fullscreen
                    ? 'relative flex-1 min-h-0'
                    : 'relative flex-1 w-full min-h-0 min-w-0 overflow-hidden'
                }
            >

                <div
                    ref={containerRef}
                    className={
                        'absolute inset-0 z-0 ' +
                        (night
                            ? 'gdp-supervisor-night'
                            : '')
                    }
                />

                {!ready && !error && (

                    <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-100">

                        <div className="text-center">

                            <div className="h-8 w-8 mx-auto border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-3" />

                            <p className="text-xs text-slate-600">
                                Chargement de la carte...
                            </p>

                        </div>

                    </div>

                )}

                {error && (

                    <div className="absolute top-2 left-2 right-2 z-20 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-2 text-xs">
                        {error}
                    </div>

                )}

                {ready && filtered.length === 0 && (

                    <div className="absolute top-2 left-2 z-20 bg-white shadow rounded-lg p-3 text-xs text-slate-600">
                        Aucun panneau correspondant.
                    </div>

                )}

                <div className="absolute top-2 right-2 z-20 bg-white shadow-lg rounded-lg overflow-hidden">

                    <button
                        type="button"
                        onClick={() => setLegend(v => !v)}
                        className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700"
                    >

                        <Layers size={15} />

                        Légende

                        {legend ? '-' : '+'}

                    </button>

                    {legend && (

                        <div className="p-3 border-t border-slate-100 space-y-2">

                            {COLORS.map(item => (

                                <div
                                    key={item.id}
                                    className="flex items-center gap-2 text-[11px]"
                                >

                                    <span
                                        className="w-3 h-3 rounded-full"
                                        style={{
                                            backgroundColor:
                                                MARKER_COLORS[item.id].main
                                        }}
                                    />

                                    {item.label}

                                </div>

                            ))}

                            <p className="pt-2 border-t text-[10px] text-slate-500">
                                Chiffre = nombre de faces
                            </p>

                        </div>

                    )}

                </div>

            </div>

            <style>{`

                [data-gdp-map-wrapper="true"] {
        width: 100% !important;
        min-width: 0 !important;
        min-height: 0 !important;
        max-height: none !important;
        margin: 0 !important;
        padding: 0 !important;
    }

    [data-gdp-supervisor-map="true"] {
        box-sizing: border-box;
        margin: 0 !important;
        max-width: none !important;
    }

    [data-gdp-supervisor-map="true"] .leaflet-container {
        width: 100% !important;
        height: 100% !important;
        touch-action: none;
    }

    [data-gdp-supervisor-map="true"] .leaflet-container {
        overscroll-behavior: contain;
    }

    .gdp-supervisor-night .leaflet-tile-pane {
                    filter: invert(1)
                        hue-rotate(180deg)
                        brightness(.85)
                        contrast(.9);
                }

                .gdp-supervisor-marker {
                    border: none;
                    background: transparent;
                }

                .gdp-supervisor-pin {

                    position: relative;

                    width: 28px;
                    height: 28px;

                    border-radius: 50% 50% 50% 0;

                    transform: rotate(-45deg);

                    border: 2px solid white;

                    box-shadow: 0 2px 5px
                        rgba(0,0,0,.35);

                    display: flex;

                    align-items: center;

                    justify-content: center;
                }

                .gdp-supervisor-pin span {

                    transform: rotate(45deg);

                    color: white;

                    font-size: 11px;

                    font-weight: 800;
                }

                .gdp-supervisor-pin-alert {

                    animation:
                        gdp-supervisor-alert
                        1.7s infinite;
                }

                @keyframes gdp-supervisor-alert {

                    0%,100% {
                        box-shadow:
                            0 0 0 0 rgba(239,68,68,.5);
                    }

                    50% {
                        box-shadow:
                            0 0 0 9px rgba(239,68,68,.05);
                    }
                }

                @media (prefers-reduced-motion: reduce) {

                    .gdp-supervisor-pin-alert {

                        animation: none;
                    }
                }

            `}</style>

        </section>

    );
}
