
'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';

import {
    gdpListPanelSnapshots,
    gdpPanelCacheEnabled,
    gdpClearPanelSnapshots
} from '@/lib/gdpPanelSnapshots';

type Row = Record<
    string,
    string | number | boolean | null
>;

export default function GdpLocalCatalogue() {

    const { user, isAuthenticated, isLoading } = useAuth();

    const [open, setOpen] = useState(false);
    const [trusted, setTrusted] = useState(false);
    const [busy, setBusy] = useState(false);

    const [rows, setRows] = useState<Row[]>([]);
    const [savedAt, setSavedAt] = useState<number | null>(null);
    const [search, setSearch] = useState('');
    const [message, setMessage] = useState('');

    const requestId = useRef(0);

    const account = String(
        user?.id_user ?? user?.id ?? ''
    ) + ':' + String(user?.profil || '');

    useEffect(() => {

        requestId.current++;

        setTrusted(gdpPanelCacheEnabled());
        setRows([]);
        setSavedAt(null);
        setOpen(false);
        setBusy(false);
        setSearch('');

    }, [account, isAuthenticated]);

    useEffect(() => {

        const reset = () => {

            requestId.current++;

            setRows([]);
            setSavedAt(null);
            setOpen(false);
            setBusy(false);
        };

        const onStorage = (event: StorageEvent) => {

            if (
                event.key === null ||
                event.key === 'user' ||
                event.key === 'GDP_TRUSTED_DEVICE_V114'
            ) reset();
        };

        window.addEventListener('storage', onStorage);
        window.addEventListener('pagehide', reset);

        let channel: BroadcastChannel | null = null;

        try {

            channel = new BroadcastChannel(
                'GDP_PANEL_CACHE_V114'
            );

            channel.onmessage = reset;

        } catch {}

        return () => {

            requestId.current++;

            window.removeEventListener(
                'storage',
                onStorage
            );

            window.removeEventListener(
                'pagehide',
                reset
            );

            channel?.close();
        };

    }, []);

    useEffect(() => {

        if (!open) return;

        const timer = window.setTimeout(() => {

            requestId.current++;

            setRows([]);
            setSavedAt(null);

            setMessage(
                'Veuillez verifier de nouveau les donnees.'
            );

            setBusy(false);

        }, 60000);

        return () => window.clearTimeout(timer);

    }, [open, savedAt]);

    async function loadLocal() {

        const ticket = ++requestId.current;

        setBusy(true);
        setMessage('');
        setRows([]);
        setSavedAt(null);

        try {

            const snapshots =
                await gdpListPanelSnapshots();

            if (ticket !== requestId.current) return;

            const unique = new Map<string, Row>();

            const ordered = snapshots
                .sort((a,b) => b.savedAt - a.savedAt);

            for (const snapshot of ordered) {

                for (const row of snapshot.rows) {

                    const id = String(
                        row.id_panneau ?? ''
                    );

                    if (id && !unique.has(id)) {

                        unique.set(id, row);
                    }
                }
            }

            setRows([...unique.values()]);

            const dates = snapshots.map(
                snapshot => snapshot.savedAt
            );

            setSavedAt(
                dates.length
                    ? Math.min(...dates)
                    : null
            );

            if (!unique.size) {

                setMessage(
                    'Aucune copie recente autorisee. ' +
                    'Consultez les panneaux depuis votre tableau de bord.'
                );
            }

        } catch {

            if (ticket === requestId.current) {

                setMessage(
                    'Lecture locale indisponible.'
                );
            }

        } finally {

            if (ticket === requestId.current) {

                setBusy(false);
            }
        }
    }

    function enableCache() {

        try {

            localStorage.setItem(
                'GDP_TRUSTED_DEVICE_V114',
                '1'
            );

            setTrusted(true);

            setMessage(
                'Cache active. Consultez vos panneaux ' +
                'pour enregistrer une copie locale.'
            );

        } catch {

            setMessage(
                'Stockage local indisponible.'
            );
        }
    }

    async function disableCache() {

        requestId.current++;

        setRows([]);
        setSavedAt(null);
        setTrusted(false);
        setBusy(false);

        try {

            localStorage.removeItem(
                'GDP_TRUSTED_DEVICE_V114'
            );

        } catch {}

        await gdpClearPanelSnapshots();

        setMessage('Cache des panneaux desactive.');
    }

    if (
        isLoading ||
        !isAuthenticated ||
        !user
    ) return null;

    const filtered = rows.filter(row =>
        JSON.stringify(row)
            .toLowerCase()
            .includes(search.toLowerCase())
    );

    return (
        <>
            <button
                type="button"
                onClick={() => {

                    setOpen(true);

                    if (trusted) void loadLocal();
                }}
                className="fixed bottom-4 right-4 z-40 rounded-full bg-blue-700 px-4 py-3 text-xs font-semibold text-white shadow-lg hover:bg-blue-800"
            >
                Catalogue local
            </button>

            {open && (
                <div
                    role="dialog"
                    aria-label="Catalogue technique local"
                    className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-2 sm:p-6"
                >
                    <section className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl">

                        <header className="flex items-center justify-between gap-3 border-b p-4">

                            <div>
                                <h2 className="font-bold text-blue-700">
                                    Catalogue technique local
                                </h2>

                                <p className="text-xs text-slate-500">
                                    Consultation uniquement
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => {

                                    requestId.current++;

                                    setOpen(false);
                                    setRows([]);
                                    setSavedAt(null);
                                    setBusy(false);
                                }}
                                className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
                            >
                                Fermer
                            </button>
                        </header>

                        <div className="overflow-y-auto p-4">

                            {!trusted && (
                                <div className="space-y-3">

                                    <p className="text-sm">
                                        Activez ce stockage uniquement
                                        sur un appareil professionnel
                                        de confiance.
                                    </p>

                                    <button
                                        type="button"
                                        onClick={enableCache}
                                        className="rounded-lg bg-blue-700 px-4 py-3 text-sm text-white"
                                    >
                                        Activer le cache local
                                    </button>
                                </div>
                            )}

                            {trusted && (
                                <>

                                    <div className="mb-3 flex flex-wrap gap-2">

                                        <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => void loadLocal()}
                                            className="rounded-lg bg-blue-700 px-3 py-2 text-sm text-white disabled:opacity-50"
                                        >
                                            {busy
                                                ? 'Verification...'
                                                : 'Relire la base locale'}
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => void disableCache()}
                                            className="rounded-lg border px-3 py-2 text-sm"
                                        >
                                            Desactiver le cache
                                        </button>

                                    </div>

                                    <div className="mb-3 rounded-lg bg-slate-50 p-3 text-xs">

                                        <p>
                                            {rows.length} panneau(x)
                                            disponible(s) localement.
                                        </p>

                                        <p>
                                            Copie la plus ancienne :
                                            {' '}
                                            {savedAt
                                                ? new Date(savedAt).toLocaleString()
                                                : 'Non disponible'}
                                        </p>

                                        <p className="mt-1 text-amber-700">
                                            Les disponibilites, prix et
                                            reservations ne sont pas
                                            verifies par ce catalogue.
                                        </p>

                                    </div>

                                    <input
                                        type="search"
                                        value={search}
                                        onChange={event =>
                                            setSearch(event.target.value)
                                        }
                                        placeholder="Rechercher un panneau"
                                        className="mb-4 w-full rounded-lg border p-3 text-base"
                                    />

                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">

                                        {filtered.map(row => (
                                            <article
                                                key={String(row.id_panneau)}
                                                className="rounded-lg border p-3"
                                            >
                                                <p className="break-words text-sm font-semibold">

                                                    {String(
                                                        row.nom_panneau ??
                                                        row.code_panneau ??
                                                        row.reference ??
                                                        ('Panneau ' + row.id_panneau)
                                                    )}

                                                </p>

                                                <p className="mt-1 break-words text-xs text-slate-600">
                                                    {String(
                                                        row.troncon ??
                                                        row.adresse ??
                                                        row.commune ??
                                                        'Adresse non renseignee'
                                                    )}
                                                </p>

                                                <p className="text-xs text-slate-600">

                                                    {String(
                                                        row.dimension ??
                                                        row.dimensions ??
                                                        (
                                                            row.largeur != null &&
                                                            row.hauteur != null
                                                                ? String(row.largeur) +
                                                                  ' x ' +
                                                                  String(row.hauteur)
                                                                : 'Dimensions non renseignees'
                                                        )
                                                    )}

                                                </p>
                                            </article>
                                        ))}

                                    </div>
                                </>
                            )}

                            {message && (
                                <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
                                    {message}
                                </p>
                            )}

                        </div>

                    </section>
                </div>
            )}
        </>
    );
}
