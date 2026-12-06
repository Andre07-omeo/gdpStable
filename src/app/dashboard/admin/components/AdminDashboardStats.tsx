// GDP_ADMIN_COMPACT_TRONCONS_V83
// GDP_ADMIN_COMMERCIAL_PERFORMANCE_V6
// GDP_ADMIN_MEDIA_STORAGE_V5
// GDP_ADMIN_STATS_SIMPLIFIED_V4

'use client';

// GDP_ADMIN_DETAILED_STATS_V2
// GDP_ADMIN_PREMIUM_DESIGN_V3

import React, {
    useState,
    useEffect,
    useCallback,
    useRef
} from 'react';

import {
    Monitor,
    Layers,
    Users,
    Calendar,
    Building2,
    MapPin,
    Camera,
    UserCheck,
    RefreshCw,
    Download,
    Printer,
    AlertTriangle,
    Activity,
    TrendingUp,
    DollarSign
} from 'lucide-react';

type Row = Record<string, any>;

interface Props {

    stats?: any;

    loading?: boolean;
}

const fmt = (value: any) => {

    if (
        value === undefined ||
        value === null ||
        !Number.isFinite(Number(value))
    ) return '\u2014';

    return Number(value).toLocaleString('fr-FR');
};

function localDate(date: Date) {

    return new Intl.DateTimeFormat('en-CA',{
        timeZone:'Africa/Kinshasa',
        year:'numeric',
        month:'2-digit',
        day:'2-digit'
    }).format(date);
}

function getPeriod(period: string) {

    const end = localDate(new Date());

    const date = new Date(end + 'T12:00:00Z');

    if (period === 'week') {

        date.setUTCDate(
            date.getUTCDate() -
            ((date.getUTCDay()+6)%7)
        );

    } else if (period === 'month') {

        date.setUTCDate(1);

    } else if (period === 'quarter') {

        date.setUTCMonth(
            Math.floor(date.getUTCMonth()/3)*3,
            1
        );

    } else if (period === 'year') {

        date.setUTCMonth(0,1);
    }

    return {
        from:localDate(date),
        to:end
    };
}

function Panel({
    title,
    children
}: {
    title:string;
    children:React.ReactNode;
}) {

    return (

        <section className="min-w-0 max-w-full rounded-lg border border-slate-200 bg-white p-1.5 sm:p-2 2xl:p-2.5 shadow-sm hover:shadow-md transition-shadow">

            <h3 className="mb-1 pb-1 border-b border-slate-100 text-xs sm:text-sm 2xl:text-base font-bold text-blue-950">
                {title}
            </h3>

            {children}

        </section>
    );
}

function Bars({data}: {data:Row[]}) {

    const max = Math.max(
        1,
        ...data.map(row => Number(row.value)||0)
    );

    if (!data.length) {

        return (
            <p className="text-sm text-slate-500">
                Aucune donnée pour cette période.
            </p>
        );
    }

    return (

        <div className="space-y-1 max-h-[300px] overflow-y-auto">

            {data.map((row,index) => (

                <div key={index} className="min-w-0">

                    <div className="flex justify-between gap-3 text-xs sm:text-sm">

                        <span className="break-words min-w-0 text-slate-600">
                            {row.label}
                        </span>

                        <b className="shrink-0 text-blue-950">
                            {fmt(row.value)}
                        </b>

                    </div>

                    <div className="mt-1 h-1.5 sm:h-2 rounded-full bg-slate-100 overflow-hidden">

                        <div
                            className={
        'h-full rounded-full transition-all duration-500 '+
        [
            'bg-blue-600',
            'bg-violet-500',
            'bg-cyan-500',
            'bg-emerald-500',
            'bg-amber-500',
            'bg-pink-500',
            'bg-teal-500',
            'bg-indigo-500'
        ][index % 8]
    }
                            style={{
                                width:
                                    (Number(row.value)/max*100)+'%'
                            }}
                        />

                    </div>

                </div>

            ))}

        </div>

    );
}

function Tiles({items}: {
    items:[string,any][];
}) {

    return (

        <div className="grid grid-cols-2 xl:grid-cols-3 gap-1.5">

            {items.map(([label,value]) => (

                <div
                    key={label}
                    className="min-w-0 rounded-md bg-blue-50/70 border border-blue-100 px-2 py-1"
                >

                    <div className="text-lg sm:text-xl 2xl:text-2xl font-black tabular-nums text-blue-800 leading-tight">
                        {fmt(value)}
                    </div>

                    <div className="mt-0.5 text-[10px] sm:text-xs text-slate-600 break-words">
                        {label}
                    </div>

                </div>
            ))}

        </div>

    );
}

function Trend({data}: {data:Row[]}) {

    const max = Math.max(
        1,
        ...data.map(row=>Number(row.value)||0)
    );

    if (!data.length) {

        return (
            <p className="text-sm text-slate-500">
                Aucune réservation sur la période.
            </p>
        );
    }

    return (

        <div className="w-full overflow-x-auto">

            <div
                className="flex items-end gap-1 sm:gap-1.5 h-40 sm:h-48 2xl:h-60"
                style={{
                    minWidth:Math.max(
                        250,
                        data.length*42
                    )
                }}
            >

                {data.map((row,index)=>(

                    <div
                        key={index}
                        className="flex flex-col flex-1 items-center justify-end h-full min-w-0"
                    >

                        <span className="mb-1 text-xs font-bold text-blue-950">
                            {fmt(row.value)}
                        </span>

                        <div
                            title={row.label+' : '+row.value}
                            className="w-full max-w-16 bg-gradient-to-t from-blue-800 to-blue-400 rounded-t-lg"
                            style={{
                                height:
                                    (Number(row.value)/max*75)+'%'
                            }}
                        />

                        <span className="text-[9px] sm:text-xs mt-2 whitespace-nowrap text-slate-500">
                            {row.label}
                        </span>

                    </div>

                ))}

            </div>

        </div>

    );
}

export function AdminDashboardStats(
    _props:Props
) {

    const [period,setPeriod] = useState('year');

    const initial = getPeriod('year');

    const [from,setFrom] = useState(initial.from);

    const [to,setTo] = useState(initial.to);

    const [data,setData] = useState<Row|null>(null);

    const [busy,setBusy] = useState(true);

    const [error,setError] = useState('');

    const [refresh,setRefresh] = useState(0);

    const controller = useRef<AbortController|null>(null);

    const loadStats = useCallback(async()=>{

        controller.current?.abort();

        const abort = new AbortController();

        controller.current = abort;

        setBusy(true);
        setError('');
        setData(null);

        try {

            const res = await fetch(
                '/api/admin/stats?mode=detailed&from='+
                encodeURIComponent(from)+
                '&to='+encodeURIComponent(to),
                {
                    credentials:'same-origin',
                    cache:'no-store',
                    signal:abort.signal
                }
            );

            const result = await res.json();

            if (!res.ok) {

                throw new Error(
                    result.error || 'Erreur HTTP '+res.status
                );
            }

            if (!abort.signal.aborted) {

                setData(result);
            }

        } catch(e) {

            if (!abort.signal.aborted) {

                setError(
                    e instanceof Error
                        ? e.message
                        : 'Statistiques indisponibles'
                );
            }

        } finally {

            if (!abort.signal.aborted) {

                setBusy(false);
            }
        }

    },[from,to,refresh]);

    useEffect(()=>{

        loadStats();

        return ()=>controller.current?.abort();

    },[loadStats]);

    function selectPeriod(value:string) {

        setPeriod(value);

        if (value !== 'custom') {

            const range = getPeriod(value);

            setFrom(range.from);
            setTo(range.to);
        }
    }

    function exportCSV() {

        if (!data) return;

        const output: any[][] = [
            ['Section','Indicateur','Valeur'],
            ['Periode','Debut',data.from],
            ['Periode','Fin',data.to]
        ];

        Object.entries(data.totals).forEach(
            ([key,value])=>output.push([
                'Totaux',key,value
            ])
        );

        for (const key of [
            'panneauStates',
            'reservationStates',
            'diffusionStates',
            'troncons',
            'profils',
            'commerciaux',
            'clients',
            'evolution'
        ]) {

            (data[key]||[]).forEach((row:Row)=>
                output.push([
                    key,row.label,row.value
                ])
            );
        }

        for (const key of [
            'faceStates',
            'media',
            'connexions',
            'alerts',
            'comparison'
        ]) {

            Object.entries(data[key]||{}).forEach(
                ([name,value])=>output.push([
                    key,name,value
                ])
            );
        }

        for (const key of [
            'finances','paiements','soldes'
        ]) {

            (data[key]||[]).forEach((row:Row)=>
                Object.entries(row).forEach(
                    ([name,value])=>{

                        if(name!=='devise'){

                            output.push([
                                key,
                                row.devise+' '+name,
                                value
                            ]);
                        }
                    }
                )
            );
        }

        
            for (const row of data.activities || []) {

                output.push([
                    'Reservations recentes',
                    row.client,
                    row.utilisateur + ' | ' + row.date + ' | Debut : ' + (row.dateDebut ?? '') + ' | Fin : ' + (row.dateFin ?? '')
                ]);
            }

            

        if (data.mediaStorage) {

            const media = data.mediaStorage;

            output.push(

                [
                    'Stockage medias',
                    'Photos',
                    media.photoAvailable
                        ? media.photos.count
                        : ''
                ],

                [
                    'Stockage medias',
                    'Videos',
                    media.videoAvailable
                        ? media.videos.count
                        : ''
                ],

                [
                    'Stockage medias',
                    'Photos Mo',
                    media.photos.bytes/1000000
                ],

                [
                    'Stockage medias',
                    'Videos Mo',
                    media.videos.bytes/1000000
                ],

                [
                    'Stockage medias',
                    'Total local Mo',
                    media.totalBytes/1000000
                ],

                [
                    'Stockage medias',
                    'References manquantes',
                    media.missing
                ]

            );
        }

        

        for (const row of data.commerciaux || []) {

            output.push(

                [
                    'Performance commerciale',
                    row.label + ' - Affichages',
                    row.value ?? ''
                ],

                [
                    'Performance commerciale',
                    row.label + ' - Clients distincts',
                    row.clients ?? ''
                ]
            );
        }

        

        for (const row of data.commerciaux || []) {

            output.push(

                [
                    'Performance commerciale',
                    row.label + ' - Photos',
                    row.photos ?? ''
                ],

                [
                    'Performance commerciale',
                    row.label + ' - Videos',
                    row.videos ?? ''
                ]
            );
        }

        const escapeCell =
        
        
        
             (value:any)=>{

            let text = String(value??'');

            if (/^[=+@-]/.test(text) &&
                !Number.isFinite(Number(text))) {

                text = "'"+text;
            }

            return '"'+text.replace(/"/g,'""')+'"';
        };

        const csv = '\uFEFF'+output.map(
            row=>row.map(escapeCell).join(';')
        ).join('\r\n');

        const url = URL.createObjectURL(
            new Blob([csv],{
                type:'text/csv;charset=utf-8;'
            })
        );

        const a = document.createElement('a');

        a.href=url;

        a.download=
            'GDP-Statistiques-'+from+'-'+to+'.csv';

        a.click();

        setTimeout(
            ()=>URL.revokeObjectURL(url),
            1000
        );
    }

    const t = data?.totals;

    const cards = [

        {
            label:'Panneaux',
            value:t?.panneaux,
            icon:Monitor,
            color:'bg-blue-600 text-white'
        },
        {
            label:'Faces',
            value:t?.faces,
            icon:Layers,
            color:'bg-violet-600 text-white'
        },
        {
            label:'Réservations',
            value:t?.reservations,
            icon:Calendar,
            color:'bg-amber-500 text-white'
        },
        {
            label:'Utilisateurs',
            value:t?.utilisateurs,
            icon:Users,
            color:'bg-emerald-600 text-white'
        },
        {
            label:'Clients',
            value:t?.clients,
            icon:Building2,
            color:'bg-pink-600 text-white'
        },
        {
            label:'Photos',
            value:data?.mediaStorage?.photoAvailable ? data.mediaStorage.photos.count : null,
            icon:Camera,
            color:'bg-cyan-600 text-white'
        },
        {
            label:'Tronçons enregistrés',
            value:

                data?.tronconSource === 'troncon'

                    ? (data.troncons || []).filter(
                        (row:Row) => {

                            const label = String(
                                row.label || ''
                            ).trim()
                            .normalize('NFD')
                            .replace(/[\u0300-\u036f]/g,'')
                            .toLowerCase();

                            return (
                                label !== '' &&
                                !label.startsWith('non renseigne') &&
                                label !== 'inconnu'
                            );
                        }
                    ).length

                    : null
            ,
            icon:MapPin,
            color:'bg-teal-600 text-white'
        },
        {
            label:'Comptes actifs',
            value:t?.actifs,
            icon:UserCheck,
            color:'bg-green-600 text-white'
        }
    ];

    return (

        <div
            id="gdp-admin-statistics"
            className="w-full min-w-0 space-y-1 sm:space-y-1"
        >

    {/* GDP_ADMIN_ULTRA_COMPACT_V86 */}

    <style jsx global>{`

        @media screen {

            #gdp-admin-statistics {

                min-width: 0;
                max-width: 100%;

                row-gap: 4px;
            }

            #gdp-admin-statistics section {

                min-width: 0;
                max-width: 100%;
                margin-bottom: 0;
            }

            #gdp-admin-statistics section > h3 {

                margin-top: 0 !important;
                margin-bottom: 4px !important;
                padding-top: 0 !important;
                padding-bottom: 4px !important;
                line-height: 1.2;
            }

            #gdp-admin-statistics section p {

                line-height: 1.25;
            }

            #gdp-admin-statistics section {

                align-self: start;
            }

            #gdp-admin-statistics
            [data-gdp-commercial-scroll] {

                scrollbar-width: thin;
            }

            #gdp-admin-statistics
            .overflow-y-auto {

                scrollbar-width: thin;

                scrollbar-color:
                    #94a3b8 #f1f5f9;
            }

            #gdp-admin-statistics
            .overflow-auto {

                scrollbar-width: thin;

                scrollbar-color:
                    #94a3b8 #f1f5f9;
            }
        }

        @media screen and (max-width: 639px) {

            #gdp-admin-statistics section {

                padding: 6px !important;

                border-radius: 8px;
            }

            #gdp-admin-statistics section > h3 {

                font-size: 12px;
            }

            #gdp-admin-statistics {

                min-width: 0;
                width: 100%;
                max-width: 100%;
            }
        }

        @media screen and (min-width: 2560px) {

            #gdp-admin-statistics section {

                padding: 10px !important;
            }

            #gdp-admin-statistics section > h3 {

                margin-bottom: 6px !important;
            }
        }

    `}</style>



            <style jsx global>{`
                @media print {

                    body * {
                        visibility:hidden;
                    }

                    #gdp-admin-statistics,
                    #gdp-admin-statistics * {
                        visibility:visible;
                    }

                    #gdp-admin-statistics {
                        position:absolute;
                        top:0;
                        left:0;
                        width:100%;
                    }

                    #gdp-admin-statistics section {
                        break-inside:avoid;
                    }

                    #gdp-admin-statistics .gdp-no-print {
                        display:none !important;
                    }

                    html,body,
                    body:has(#gdp-admin-statistics) div {
                        overflow:visible !important;
                        max-height:none !important;
                    }
                }
            `}</style>

            <div className="flex flex-wrap items-center justify-between gap-0.5">

                <div className="min-w-0">

                    <h2 className="text-sm sm:text-base 2xl:text-lg font-extrabold text-blue-950 tracking-tight">
                        Statistiques générales
                    </h2>

                    

                    {data?.generatedAt && (

                        <p className="text-[10px] leading-tight text-slate-500">

                            Mise à jour :
                            {' '}
                            {new Date(
                                data.generatedAt
                            ).toLocaleString('fr-FR',{
                                timeZone:'Africa/Kinshasa'
                            })}

                        </p>

                    )}

                </div>

                <div className="gdp-no-print flex flex-wrap items-center gap-1">

                    <button
                        type="button"
                        disabled={busy}
                        onClick={()=>setRefresh(v=>v+1)}
                        className="flex items-center gap-1.5 rounded-lg bg-blue-900 text-white px-2 py-1 text-[10px] sm:text-xs font-semibold disabled:opacity-50"
                    >
                        <RefreshCw
                            size={15}
                            className={busy?'animate-spin':''}
                        />
                        Actualiser
                    </button>

                    <button
                        type="button"
                        disabled={!data}
                        onClick={exportCSV}
                        className="flex items-center gap-1.5 rounded-lg bg-emerald-700 text-white px-2 py-1 text-[10px] sm:text-xs font-semibold disabled:opacity-50"
                    >
                        <Download size={15}/>
                        Excel (CSV)
                    </button>

                    <button
                        type="button"
                        disabled={!data}
                        onClick={()=>window.print()}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] sm:text-xs font-semibold disabled:opacity-50"
                    >
                        <Printer size={15}/>
                        PDF
                    </button>

                </div>

            </div>

            <div className="gdp-no-print flex flex-wrap items-center gap-1 rounded-md bg-white border border-slate-200 p-1">

                {[
                    ['today',"Aujourd'hui"],
                    ['week','Cette semaine'],
                    ['month','Ce mois'],
                    ['quarter','Ce trimestre'],
                    ['year','Cette année'],
                    ['custom','Personnalisée']
                ].map(([id,label])=>(

                    <button
                        key={id}
                        type="button"
                        onClick={()=>selectPeriod(id)}
                        className={
                            'px-2 py-1 sm:px-2.5 rounded-md text-[10px] sm:text-xs font-semibold '+
                            (
                                period===id
                                    ? 'bg-blue-900 text-white'
                                    : 'bg-slate-100 text-slate-600 hover:bg-blue-50'
                            )
                        }
                    >
                        {label}
                    </button>

                ))}

                {period==='custom' && (

                    <div className="flex flex-wrap items-center gap-2">

                        <input
                            aria-label="Date de début"
                            type="date"
                            value={from}
                            max={to}
                            onChange={e=>setFrom(e.target.value)}
                            className="min-w-0 border rounded-lg px-2 py-2 text-xs"
                        />

                        <input
                            aria-label="Date de fin"
                            type="date"
                            value={to}
                            min={from}
                            onChange={e=>setTo(e.target.value)}
                            className="min-w-0 border rounded-lg px-2 py-2 text-xs"
                        />

                    </div>

                )}

            </div>

            <p className="text-xs text-slate-500">
                Période : {from} au {to}.
                Les compteurs du parc et des comptes sont globaux.
            </p>

            {error && (

                <div role="alert" className="rounded-xl bg-red-50 border border-red-200 p-4 text-red-700 text-sm">
                    {error}
                </div>

            )}

            

<div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-1 sm:gap-1.5 2xl:gap-2">

    {cards.map((card,index)=>{

        const backgrounds = [

            'bg-blue-50 border-blue-200 text-blue-800',

            'bg-violet-50 border-violet-200 text-violet-800',

            'bg-amber-50 border-amber-200 text-amber-800',

            'bg-emerald-50 border-emerald-200 text-emerald-800',

            'bg-pink-50 border-pink-200 text-pink-800',

            'bg-cyan-50 border-cyan-200 text-cyan-800',

            'bg-teal-50 border-teal-200 text-teal-800',

            'bg-green-50 border-green-200 text-green-800'
        ];

        return (

            <div
                key={card.label}
                className={
                    'relative min-w-0 rounded-lg border px-2 py-1 sm:px-2 sm:py-1.5 2xl:px-3 transition-all hover:shadow-md '+
                    backgrounds[index % backgrounds.length]
                }
            >

                <div className="flex items-center gap-2 min-w-0">

                    <div
                        className={
                            'w-7 h-7 sm:w-8 sm:h-8 2xl:w-10 2xl:h-10 rounded-md shrink-0 flex items-center justify-center shadow-sm '+
                            card.color
                        }
                    >

                        <card.icon
                            size={16}
                            strokeWidth={2.2}
                        />

                    </div>

                    <div className="text-xl sm:text-2xl 2xl:text-3xl font-black tabular-nums tracking-tight leading-none break-all">

                        {fmt(card.value)}

                    </div>

                </div>

                <div className="mt-0.5 text-[10px] sm:text-[11px] 2xl:text-sm font-semibold leading-tight break-words">

                    {card.label}

                </div>

            </div>
        );
    })}

</div>



            {busy && (

                <div className="flex items-center justify-center gap-3 p-12 text-blue-800">

                    <RefreshCw className="animate-spin" size={22}/>

                    Chargement des données MySQL...

                </div>

            )}

            {data && (

                <>

                    

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-1 sm:gap-1.5 items-start">

                        

                        <Panel title="État technique des faces">

                            <Tiles items={[
                                ['Total',data.faceStates.total],
                                ['Opérationnelles',data.faceStates.operationnelles],
                                ['Inactives',data.faceStates.inactives],
                                ['Avec problème',data.faceStates.problemes]
                            ]}/>

                        </Panel>

                        

                        

    

<Panel title="Stockage des médias">

    {/* GDP_MEDIA_COMPACT_V72 */}

    {!data.mediaStorage ? (

        <p className="text-xs text-slate-500">

            Stockage indisponible.

        </p>

    ) : (

        <div className="w-full min-w-0 space-y-1">

            <div className="grid grid-cols-2 gap-1.5">

                {/* PHOTOS */}

                <div className="min-w-0 rounded-md bg-blue-50 border border-blue-200 px-2 py-1.5">

                    <div className="flex items-center justify-center gap-1.5 text-blue-800">

                        <Camera
                            size={14}
                            className="shrink-0"
                        />

                        <span className="text-xs font-bold">

                            Photos

                        </span>

                    </div>

                    <div className="mt-1 border-t border-blue-200 pt-1 flex flex-wrap items-center justify-between gap-0.5">

                        <b className="text-base sm:text-lg 2xl:text-xl font-black text-blue-700 tabular-nums leading-none">

                            {data.mediaStorage.photoAvailable
                                ? fmt(
                                    data.mediaStorage.photos.count
                                )
                                : '—'}

                        </b>

                        <span className="text-[10px] sm:text-xs font-bold text-blue-800 tabular-nums whitespace-nowrap">

                            {data.mediaStorage.photoAvailable

                                ? (

                                    data.mediaStorage.photos.bytes /
                                    1000000

                                ).toLocaleString(
                                    'fr-FR',
                                    {
                                        maximumFractionDigits:3
                                    }
                                ) + ' Mo'

                                : '—'}

                        </span>

                    </div>

                </div>

                {/* VIDEOS */}

                <div className="min-w-0 rounded-md bg-violet-50 border border-violet-200 px-2 py-1.5">

                    <div className="flex items-center justify-center gap-1.5 text-violet-800">

                        <Monitor
                            size={14}
                            className="shrink-0"
                        />

                        <span className="text-xs font-bold">

                            Vidéos

                        </span>

                    </div>

                    <div className="mt-1 border-t border-violet-200 pt-1 flex flex-wrap items-center justify-between gap-0.5">

                        <b className="text-base sm:text-lg 2xl:text-xl font-black text-violet-700 tabular-nums leading-none">

                            {data.mediaStorage.videoAvailable

                                ? fmt(
                                    data.mediaStorage.videos.count
                                )

                                : '—'}

                        </b>

                        <span className="text-[10px] sm:text-xs font-bold text-violet-800 tabular-nums whitespace-nowrap">

                            {data.mediaStorage.videoAvailable

                                ? (

                                    data.mediaStorage.videos.bytes /
                                    1000000

                                ).toLocaleString(
                                    'fr-FR',
                                    {
                                        maximumFractionDigits:3
                                    }
                                ) + ' Mo'

                                : '—'}

                        </span>

                    </div>

                </div>

            </div>

            {/* TOTAL GENERAL */}

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-md bg-gradient-to-r from-blue-950 to-blue-800 text-white px-2 py-1.5">

                <span className="text-[10px] sm:text-xs font-semibold">

                    Total général

                </span>

                <b className="text-sm sm:text-base 2xl:text-lg font-black tabular-nums whitespace-nowrap">

                    {(

                        data.mediaStorage.totalBytes /
                        1000000

                    ).toLocaleString(

                        'fr-FR',

                        {
                            maximumFractionDigits:3
                        }

                    )} Mo

                </b>

            </div>

            {/* AVERTISSEMENT COMPACT */}

            {(

                data.mediaStorage.missing > 0 ||

                data.mediaStorage.external > 0 ||

                data.mediaStorage.inaccessible > 0

            ) && (

                <div className="flex flex-wrap items-center justify-center gap-x-2 text-[9px] leading-tight text-amber-700">

                    {data.mediaStorage.missing > 0 && (

                        <span>

                            {fmt(data.mediaStorage.missing)}
                            {' références manquantes'}

                        </span>

                    )}

                    {data.mediaStorage.external > 0 && (

                        <span>

                            {fmt(data.mediaStorage.external)}
                            {' externes'}

                        </span>

                    )}

                    {data.mediaStorage.inaccessible > 0 && (

                        <span>

                            {fmt(data.mediaStorage.inaccessible)}
                            {' non accessibles'}

                        </span>

                    )}

                </div>

            )}

        </div>

    )}

</Panel>





                        <Panel title="Utilisateurs et comptes">

                            <Tiles items={[
                                ['Total',t.utilisateurs],
                                ['Actifs',t.actifs],
                                ['Désactivés',t.desactives],
                                ['Connexion dans les 24 h',data.connexions.recentes24h],
                                ['Connexion dans les 7 j',data.connexions.recentes7j],
                                ['Jamais connectés',data.connexions.jamais]
                            ]}/>

                        </Panel>

                        

                        

    <Panel title="Panneaux par tronçon">

        <div className="mb-1 flex items-center justify-between gap-1">

            <span className="text-xs text-slate-500">

                {data.tronconSource === 'adresse'
                    ? 'Par adresse'
                    : 'Par tronçon'}

            </span>

            <span className="shrink-0 rounded-md bg-blue-100 text-blue-800 px-2 py-1 text-xs font-bold">

                {fmt(data.totals.panneaux)} panneaux

            </span>

        </div>

        {data.tronconSource === 'indisponible' ? (

            <p className="text-xs text-slate-500">

                Aucun champ tronçon disponible.

            </p>

        ) : (

            <div className="max-h-[184px] overflow-y-auto overflow-x-hidden overscroll-contain space-y-1 pr-0.5">

                {(data.troncons || []).map(
                    (row:Row,index:number) => (

                        <div
                            key={index}
                            className="min-w-0 rounded-md border border-slate-100 bg-slate-50 px-2 py-1 h-[43px] flex flex-col justify-center"
                        >

                            <div className="flex items-center gap-2 min-w-0">

                                <span className="w-5 h-5 shrink-0 rounded-md bg-blue-100 text-blue-700 flex items-center justify-center text-[10px] font-bold">

                                    {index+1}

                                </span>

                                <span title={String(row.label)} className="flex-1 min-w-0 text-[11px] sm:text-xs font-medium text-slate-700 truncate">

                                    {row.label}

                                </span>

                                <span className="shrink-0 rounded-md bg-blue-700 text-white px-1.5 py-0.5 text-[10px] font-bold tabular-nums">

                                    {fmt(row.value)}

                                </span>

                            </div>

                            <div className="mt-1 h-1 shrink-0 rounded-full bg-slate-200 overflow-hidden">

                                <div
                                    className={
                                        'h-full rounded-full ' +
                                        [
                                            'bg-blue-600',
                                            'bg-violet-500',
                                            'bg-emerald-500',
                                            'bg-cyan-500',
                                            'bg-amber-500',
                                            'bg-pink-500'
                                        ][index%6]
                                    }
                                    style={{

                                        width:
                                            (
                                                Number(row.value) /
                                                Math.max(
                                                    1,
                                                    Number(data.totals.panneaux)
                                                ) * 100
                                            ) + '%'
                                    }}
                                />

                            </div>

                        </div>
                    )
                )}

            </div>

        )}

    </Panel>



                        

                        







<Panel title="Performance des commerciaux">

    {/* GDP_COMMERCIAL_REAL_MEDIA_V8 */}
    {/* GDP_COMMERCIAL_AFFICHAGES_V81 */}

    <div className="w-full min-w-0 space-y-1">

        <div className="grid grid-cols-[minmax(0,1fr)_65px_48px] items-center gap-1 rounded-md bg-blue-950 text-white px-2 py-1 text-[10px] sm:text-xs font-semibold">

            <span>Commercial</span>

            <span className="text-center">
                Affichages
            </span>

            <span className="text-center">
                Clients
            </span>

        </div>

        <div className="space-y-0.5">

            

<div
    data-gdp-commercial-scroll="v84"
    tabIndex={0}
    aria-label="Liste des commerciaux"
    className="max-h-[150px] overflow-y-auto overflow-x-hidden overscroll-contain space-y-0.5"
>

    {/* GDP_COMMERCIAL_SCROLL_V84 */}

    {data.commerciaux.map(
                (row:Row,index:number)=>{

                    const name = String(
                        row.label || 'Sans nom'
                    );

                    const initials = name
                        .trim()
                        .split(/\s+/)
                        .slice(0,2)
                        .map(word=>word.charAt(0))
                        .join('')
                        .toUpperCase();

                    return (

                        <div
                            key={row.id}
                            className="grid grid-cols-[minmax(0,1fr)_65px_48px] items-center gap-1 rounded border border-slate-100 px-2 py-1 odd:bg-white even:bg-slate-50 hover:bg-blue-50 transition-colors h-[36px] overflow-hidden"
                        >

                            <div className="flex items-center gap-1.5 min-w-0">

                                <span className={

                                    'hidden sm:flex w-5 h-5 shrink-0 rounded-md items-center justify-center text-[9px] font-bold ' +

                                    [
                                        'bg-blue-100 text-blue-700',
                                        'bg-violet-100 text-violet-700',
                                        'bg-cyan-100 text-cyan-700',
                                        'bg-amber-100 text-amber-700',
                                        'bg-pink-100 text-pink-700'
                                    ][index%5]
                                }>

                                    {initials}

                                </span>

                                <span title={name} className="min-w-0 text-[10px] sm:text-xs font-semibold text-slate-700 leading-tight truncate">

                                    {name}

                                </span>

                            </div>

                            <span className="rounded-md bg-blue-50 text-blue-700 text-center font-bold text-xs sm:text-sm tabular-nums py-1">

                                {fmt(row.value)}

                            </span>

                            <span className="rounded-md bg-emerald-50 text-emerald-700 text-center font-bold text-xs sm:text-sm tabular-nums py-1">

                                {fmt(row.clients)}

                            </span>

                        </div>

                    );
                }
            )}

</div>



        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_65px_48px] items-center gap-1 rounded-md bg-slate-100 px-2 py-1.5 text-xs font-black">

            <span className="text-blue-950">
                Total
            </span>

            <span className="text-center text-blue-700 tabular-nums">

                {data.commerciaux.every(
                    (row:Row)=>row.value!=null
                )
                    ? fmt(
                        data.commerciaux.reduce(
                            (sum:number,row:Row)=>
                                sum+Number(row.value),
                            0
                        )
                    )
                    : '—'}

            </span>

            <span className="text-center text-emerald-700 tabular-nums">

                {data.commerciaux.every(
                    (row:Row)=>row.clients!=null
                )
                    ? fmt(
                        data.commerciaux.reduce(
                            (sum:number,row:Row)=>
                                sum+Number(row.clients),
                            0
                        )
                    )
                    : '—'}

            </span>

        </div>

        <p className="text-[10px] leading-tight text-slate-500">

            {data.commerciaux.length} commerciaux

        </p>

    </div>

</Panel>









                        

                        <Panel title="Alertes opérationnelles">

                            {[
['Panneaux sans GPS valide',data.alerts.sansGps],
['Panneaux avec problème signalé',data.alerts.panneauxProblemes],
['Faces avec problème',data.alerts.facesProblemes],
['Campagnes se terminant dans 7 jours',data.alerts.finsCampagnes7j]
].map(([label,value],i)=>(

                                <div
                                    key={i}
                                    className="flex items-center gap-1.5 border-b last:border-0 border-slate-100 py-1"
                                >

                                    <AlertTriangle
                                        className="text-amber-600 shrink-0"
                                        size={15}
                                    />

                                    <span className="flex-1 text-xs sm:text-sm text-slate-600">
                                        {label}
                                    </span>

                                    <b className="rounded-md bg-amber-50 text-amber-800 px-2 py-1 text-xs">
                                        {fmt(value)}
                                    </b>

                                </div>

                            ))}

                        </Panel>

                        

                    </div>

                    

    

<Panel title="Dernières réservations enregistrées">

    {/* GDP_ADMIN_RESERVATIONS_SCROLL_V85 */}

    <div className="w-full min-w-0 max-w-full space-y-0.5">

        <div className="flex flex-wrap items-center justify-between gap-0.5">

            

            <span className="ml-auto rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-800">

                {fmt(data.activities.length)} réservations

            </span>

        </div>

        {data.activities.length === 0 ? (

            <p className="py-3 text-xs text-slate-500">

                Aucune réservation enregistrée.

            </p>

        ) : (

            <div
                tabIndex={0}
                aria-label="Toutes les reservations"
                className="w-full max-w-full min-w-0 max-h-[232px] overflow-auto overscroll-contain rounded-lg border border-slate-200"
                style={{scrollbarGutter:'stable'}}
            >

                <div className="min-w-[620px] w-full">

                    {/* TITRES FIXES */}

                    <div className="sticky top-0 z-10 grid grid-cols-[minmax(140px,1.4fr)_minmax(120px,1fr)_minmax(100px,0.7fr)_minmax(90px,0.65fr)_minmax(90px,0.65fr)] items-center gap-2 h-8 bg-blue-950 text-white px-2 text-[10px] sm:text-xs font-semibold">

                        <span>Client</span>

                        <span>Commercial</span>

                        <span className="text-center">
                            Date de réservation
                        </span>

                        <span className="text-center">
                            Date de début
                        </span>

                        <span className="text-center">
                            Date de fin
                        </span>

                    </div>

                    {/* TOUTES LES RESERVATIONS */}

                    {data.activities.map(
                        (row:Row,index:number)=>{

                            const client = String(
                                row.client || 'Non renseigné'
                            );

                            const commercial = String(
                                row.utilisateur ||
                                'Non renseigné'
                            );

                            const initials = client
                                .trim()
                                .split(/\s+/)
                                .slice(0,2)
                                .map(word=>word.charAt(0))
                                .join('')
                                .toUpperCase();

                            const displayDate = (
                                value:any
                            ) => {

                                if (!value) return '—';

                                const text = String(value);

                                if (
                                    /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(text)
                                ) {

                                    if (
                                        text==='0000-00-00'
                                    ) return '—';

                                    return text
                                        .split('-')
                                        .reverse()
                                        .join('/');
                                }

                                const date = new Date(value);

                                return Number.isFinite(
                                    date.getTime()
                                )

                                    ? date.toLocaleDateString(
                                        'fr-FR',
                                        {
                                            timeZone:
                                                'Africa/Kinshasa'
                                        }
                                    )

                                    : '—';
                            };

                            return (

                                <div
                                    key={row.id ?? index}
                                    className="grid grid-cols-[minmax(140px,1.4fr)_minmax(120px,1fr)_minmax(100px,0.7fr)_minmax(90px,0.65fr)_minmax(90px,0.65fr)] items-center gap-2 h-10 px-2 border-b border-slate-100 odd:bg-white even:bg-slate-50 hover:bg-blue-50 transition-colors"
                                >

                                    {/* CLIENT */}

                                    <div className="flex items-center gap-1.5 min-w-0">

                                        <span className={

                                            'w-6 h-6 shrink-0 rounded-md flex items-center justify-center text-[9px] font-black ' +

                                            [

                                                'bg-blue-100 text-blue-700',

                                                'bg-violet-100 text-violet-700',

                                                'bg-emerald-100 text-emerald-700',

                                                'bg-amber-100 text-amber-700',

                                                'bg-cyan-100 text-cyan-700',

                                                'bg-pink-100 text-pink-700'

                                            ][index%6]
                                        }>

                                            {initials}

                                        </span>

                                        <span
                                            title={client}
                                            className="min-w-0 truncate text-[11px] sm:text-xs font-bold text-blue-950"
                                        >

                                            {client}

                                        </span>

                                    </div>

                                    {/* COMMERCIAL */}

                                    <span
                                        title={commercial}
                                        className="min-w-0 truncate text-[11px] sm:text-xs font-medium text-slate-700"
                                    >

                                        {commercial}

                                    </span>

                                    {/* DATE DE RESERVATION */}

                                    <span className="justify-self-center rounded-md bg-blue-50 px-1.5 py-1 text-[10px] sm:text-xs text-blue-800 font-semibold tabular-nums whitespace-nowrap">

                                        {displayDate(row.date)}

                                    </span>

                                    {/* DATE DE DEBUT */}

                                    <span className="justify-self-center rounded-md bg-emerald-50 px-1.5 py-1 text-[10px] sm:text-xs text-emerald-800 font-semibold tabular-nums whitespace-nowrap">

                                        {displayDate(row.dateDebut)}

                                    </span>

                                    {/* DATE DE FIN */}

                                    <span className="justify-self-center rounded-md bg-amber-50 px-1.5 py-1 text-[10px] sm:text-xs text-amber-800 font-semibold tabular-nums whitespace-nowrap">

                                        {displayDate(row.dateFin)}

                                    </span>

                                </div>

                            );
                        }
                    )}

                </div>

            </div>

        )}

        

    </div>

</Panel>





                    {data.warnings?.length>0 && (

                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">

                            {data.warnings.map((warning:string,i:number)=>(

                                <p key={i}>{warning}</p>

                            ))}

                        </div>

                    )}

                </>

            )}

        </div>

    );
}
