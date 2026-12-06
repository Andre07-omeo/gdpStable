'use client';

export const dynamic = 'force-dynamic';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Calendar,
  Clock,
  CheckCircle2,
  Users,
  MapPin,
  FileText,
  RefreshCw,
  Trash2,
  DollarSign,
  AlertCircle,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { createPortal } from 'react-dom';
import { ModificationModal } from '../../commercial/components/ModificationModal';
import { ProlongationModal } from '../../commercial/components/ProlongationModal';
import { AdminCreateReservation } from './AdminCreateReservation';

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */
interface Reservation {
  id: string;
  clientId?: number; commercialId?: number;
  photoCampagneUrl?: string | null; videoCampagneUrl?: string | null;
  idLigne: string | null;
  numeroCommande?: string;
  societeLocatrice: string;

  panneau: string;
  panneauAdresse?: string;
  panneauCommune?: string;
  panneauVille?: string;
  panneauDimension?: string;
  panneauId: string;

  faceId: string;
  faceOrientation?: string;
  faceActive?: boolean;

  dateDebut: string;
  dateFin: string;
  prix: number;
  statut: string;
  statutPaiement: string;
  validationComptable: boolean;
  agentNom?: string;
  createdAt: string;
}

interface Facture {
  id: string;
  numeroFacture: string;
  clientNom: string;
  commercialNom?: string;
  dateFacture: string;
  dateEcheance: string;
  statut: string;
  typeDocument: string;
  modePaiement: string;
  totalHt: number;
  totalTtc: number;
  devise: string;
  totalTtcCdf: number;
  totalTtcUsd: number;
  devisesUtilisees: string;
  createdAt: string;
}

interface AdminReservationsListProps {
  panneaux?: any[];
}

/* ------------------------------------------------------------------ */
/*  Utilitaires SÛRS (jamais de crash)                                */
/* ------------------------------------------------------------------ */
function parseLocalDate(str: string | null | undefined): Date | null {
  if (!str) return null;
  const s = String(str).slice(0, 10);
  const parts = s.split('-');
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (isNaN(date.getTime())) return null;
  return date;
}

function formatDateFR(str: string | null | undefined): string {
  const d = parseLocalDate(str);
  if (!d) return 'N/A';
  return d.toLocaleDateString('fr-FR');
}

function formatMoney(v: number, devise: string): string {
  return `${(Number(v) || 0).toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ${devise}`;
}

function factureStatusClass(statut: string): string {
  const s = (statut || '').toLowerCase();
  if (['payee', 'payée', 'paid', 'reglee', 'réglée'].includes(s))
    return 'bg-green-100 text-green-700 border-green-200';
  if (['validee', 'validée', 'valide', 'validé'].includes(s))
    return 'bg-blue-100 text-blue-700 border-blue-200';
  if (['brouillon', 'draft'].includes(s))
    return 'bg-gray-100 text-gray-600 border-gray-200';
  if (['rejetee', 'rejetée', 'annulee', 'annulée'].includes(s))
    return 'bg-red-100 text-red-700 border-red-200';
  if (['envoyee', 'envoyée', 'en_attente', 'attente'].includes(s))
    return 'bg-amber-100 text-amber-700 border-amber-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

function factureStatusLabel(statut: string): string {
  const s = (statut || '').toLowerCase();
  const map: Record<string, string> = {
    payee: 'Payée', payée: 'Payée', paid: 'Payée',
    reglee: 'Réglée', réglée: 'Réglée',
    validee: 'Validée', validée: 'Validée', valide: 'Validée', validé: 'Validée',
    brouillon: 'Brouillon', draft: 'Brouillon',
    rejetee: 'Rejetée', rejetée: 'Rejetée',
    annulee: 'Annulée', annulée: 'Annulée',
    envoyee: 'Envoyée', envoyée: 'Envoyée',
    en_attente: 'En attente', attente: 'En attente',
  };
  return map[s] || statut || 'Inconnu';
}

/* ------------------------------------------------------------------ */
/*  Composant                                                         */
/* ------------------------------------------------------------------ */
export function AdminReservationsList(_props: AdminReservationsListProps) {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [factures, setFactures] = useState<Facture[]>([]);
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'toutes' | 'enCours' | 'futures' | 'passees'>('toutes');
  const [view, setView] = useState<'reservations' | 'factures'>('reservations');

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [extending, setExtending] = useState<Reservation | null>(null);
  // GDP_MEDIA_FLUID_V85
  const [mediaBusy, setMediaBusy] = useState<string | null>(null);
  const [mediaDialog, setMediaDialog] = useState<{r: Reservation; file: File; type: 'photo' | 'video'; date: string} | null>(null);
  const [mediaError, setMediaError] = useState('');
  const modalData = (r: Reservation) => ({ id_reservation: Number(r.id), numero_commande: r.numeroCommande || '', id_face: Number(r.faceId), panneau_nom: r.panneau, face_orientation: r.faceOrientation || '', date_debut_campagne: r.dateDebut, date_fin_campagne: r.dateFin, client_nom: r.societeLocatrice, prix_vente_net: r.prix, id_client: r.clientId, commercial_id: r.commercialId });
  /* ---------------- Chargement ---------------- */
  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/reservations', { cache: 'no-store' });
      if (!res.ok) {
        setError(`Erreur API (${res.status})`);
        setReservations([]);
        setFactures([]);
        return;
      }
      const data = await res.json();

      const rawReservations = Array.isArray(data) ? data : data.reservations || [];
      const rawFactures = Array.isArray(data) ? [] : data.factures || [];

      console.log('📊 Front reçoit réservations:', rawReservations);
      console.log('📊 Front reçoit factures:', rawFactures);

      const formattedReservations: Reservation[] = rawReservations.map((r: any) => ({
        ...r,
        prix: Number(r.prix) || 0,
        dateDebut: r.dateDebut ? String(r.dateDebut).slice(0, 10) : '',
        dateFin: r.dateFin ? String(r.dateFin).slice(0, 10) : '',
      }));

      setReservations(formattedReservations);
      setFactures(rawFactures);
    } catch (e: any) {
      console.error('Erreur chargement:', e);
      setError('Impossible de charger les données');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  /* ---------------- Nettoyage ---------------- */
  const handleClean = useCallback(
    async (mode: 'expirees' | 'orphelines' | 'tout' = 'expirees') => {
      const labels = {
        expirees: 'les réservations expirées',
        orphelines: 'les réservations orphelines',
        tout: 'TOUTES les réservations obsolètes',
      };
      if (!confirm(`Voulez-vous vraiment nettoyer ${labels[mode]} ?\nCette action est irréversible.`)) return;

      setCleaning(true);
      try {
        const res = await fetch('/api/admin/reservations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode }),
        });
        const data = await res.json();
        if (!res.ok) {
          alert(`❌ ${data.error || 'Erreur de nettoyage'}`);
          return;
        }
        alert(
          `✅ Nettoyage terminé\n` +
            `• Réservations supprimées : ${data.deletedReservations}\n` +
            `• Lignes supprimées : ${data.deletedLignes}`
        );
        await loadAll(true);
      } catch (e) {
        console.error(e);
        alert('❌ Erreur réseau lors du nettoyage');
      } finally {
        setCleaning(false);
      }
    },
    [loadAll]
  );

  const uploadMedia = (r: Reservation, file: File, type: 'photo' | 'video') => {
    if (mediaBusy !== null) return;
    setMediaError('');
    setMediaDialog({r, file, type, date: r.dateDebut});
  };

  const sendMedia = async () => {
    if (!mediaDialog || mediaBusy !== null) return;
    const {r, file, type, date} = mediaDialog;
    const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Africa/Kinshasa', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
    if (type === 'photo' && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < r.dateDebut || date > today)) {
      setMediaError('Choisissez une date comprise entre le debut de campagne et aujourd’hui.');
      return;
    }
    setMediaBusy(String(r.id));
    setMediaDialog(null);
    setError(null);
    const feedback = (title: string, message: string, kind: string) => {
      window.dispatchEvent(new CustomEvent('gdp:visual-notification', {detail: {id: 'media-local-' + Date.now(), title, message, type: kind, lien: null}}));
    };
    try {
      const form = new FormData();
      form.append('file', file); form.append('type', type);
      form.append('reservationId', String(r.id));
      if (type === 'photo') form.append('date_affichage', date);
      console.info('[GDP MEDIA V85] POST', r.id, type);
      const response = await fetch('/api/superviseurs/reservations/' + encodeURIComponent(r.id) + '/upload', {method: 'POST', body: form, credentials: 'same-origin', signal: AbortSignal.timeout(120000)});
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Envoi impossible');
      const updated = result.data || {};
      const url = type === 'photo' ? updated.photoCampagneUrl : updated.videoCampagneUrl;
      if (typeof url !== 'string' || !url) throw new Error('Reponse sans URL du media. Verifiez la reservation avant de renvoyer.');
      const delay = result.datesModifiees ? Number(result.retardJours || 0) : 0;
      const shift = (value: string) => {
        if (!delay || !Number.isFinite(delay)) return value;
        const d = new Date(value.slice(0,10) + 'T12:00:00Z');
        if (Number.isNaN(d.getTime())) return value;
        d.setUTCDate(d.getUTCDate() + delay);
        return d.toISOString().slice(0,10);
      };
      setReservations(previous => previous.map(row => String(row.id) !== String(r.id) ? row : ({...row,
        ...(type === 'photo' ? {photoCampagneUrl: url} : {videoCampagneUrl: url}),
        dateDebut: shift(row.dateDebut), dateFin: shift(row.dateFin), statut: updated.statut || row.statut
      })));
      feedback('Media enregistre', (r.numeroCommande || '') + ' - ' + r.societeLocatrice, 'success_media');
      console.info('[GDP MEDIA V85] OK', r.id);
    } catch (e) {
      const message = e instanceof Error && e.name === 'TimeoutError' ? 'Delai depasse. Verifiez si le media a ete enregistre avant de renvoyer.' : e instanceof Error ? e.message : 'Erreur media';
      setError(message);
      feedback('Envoi non confirme', message, 'error_media');
      console.error('[GDP MEDIA V85]', e);
    } finally { setMediaBusy(null); }
  };
  /* ---------------- Filtrage (avec dates sûres) ---------------- */
  const { enCours, futures, passees } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const enCours: Reservation[] = [];
    const futures: Reservation[] = [];
    const passees: Reservation[] = [];

    for (const r of reservations) {
      const debut = parseLocalDate(r.dateDebut);
      const fin = parseLocalDate(r.dateFin);

      // Aucune date exploitable → "passées" (on ne perd pas la ligne)
      if (!debut && !fin) {
        passees.push(r);
        continue;
      }

      // Cas normal
      if (debut && today < debut) {
        futures.push(r);
      } else if (fin && today > fin) {
        passees.push(r);
      } else {
        enCours.push(r);
      }
    }

    console.log('📊 Filtrage →', {
      today: today.toISOString().slice(0, 10),
      enCours: enCours.length,
      futures: futures.length,
      passees: passees.length,
    });

    return { enCours, futures, passees };
  }, [reservations]);

  const tabs = [
    { id: 'toutes' as const, label: 'Toutes', count: reservations.length, icon: FileText },
    { id: 'enCours' as const, label: 'En cours', count: enCours.length, icon: Clock },
    { id: 'futures' as const, label: 'Futures', count: futures.length, icon: Calendar },
    { id: 'passees' as const, label: 'Passées', count: passees.length, icon: CheckCircle2 },
  ];

  // GDP_ADMIN_RESERVATIONS_V2

  const data =
    activeTab === 'toutes'
      ? reservations
      : activeTab === 'enCours'
        ? enCours
        : activeTab === 'futures'
          ? futures
          : passees;

  // GDP_GROUP_CLIENTS_RECENT_V4

  const groupedClients = useMemo(() => {

    const groups = new Map<string, {
      key: string;
      name: string;
      latest: number;
      latestId: number;
      reservations: Reservation[];
    }>();

    const clientKey = (r: Reservation) => {
      const id = Number(r.clientId);

      return Number.isSafeInteger(id) && id > 0
        ? 'client-' + id
        : 'reservation-' + r.id;
    };

    const createdTime = (r: Reservation) => {
      const value = Date.parse(r.createdAt || '');
      return Number.isFinite(value) ? value : 0;
    };

    const sortReservations = (
      a: Reservation,
      b: Reservation
    ) =>
      createdTime(b) - createdTime(a) ||
      Number(b.id) - Number(a.id) ||
      Number(b.idLigne || 0) - Number(a.idLigne || 0);

    // Classement calcule sur toutes les reservations.

    const latestByClient = new Map<string, Reservation>();

    for (const r of reservations) {
      const key = clientKey(r);
      const previous = latestByClient.get(key);

      if (!previous || sortReservations(r, previous) < 0) {
        latestByClient.set(key, r);
      }
    }

    // Respecter le filtre actif.

    for (const r of data) {

      const key = clientKey(r);
      const latest = latestByClient.get(key) || r;

      if (!groups.has(key)) {
        groups.set(key, {
          key,
          name: r.societeLocatrice || 'Client inconnu',
          latest: createdTime(latest),
          latestId: Number(latest.id),
          reservations: []
        });
      }

      groups.get(key)!.reservations.push(r);
    }

    return Array.from(groups.values())
      .map(group => ({
        ...group,
        reservations: [...group.reservations]
          .sort(sortReservations)
      }))
      .sort((a, b) =>
        b.latest - a.latest ||
        b.latestId - a.latestId ||
        a.name.localeCompare(b.name, 'fr')
      );

  }, [data, reservations]);

  const currentRows = useMemo(
    () => new Set(enCours),
    [enCours]
  );

  const futureRows = useMemo(
    () => new Set(futures),
    [futures]
  );

  /* ---------------- Loading ---------------- */
  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
        <p className="mt-4 text-gray-600">Chargement des réservations...</p>
      </div>
    );
  }

  /* ---------------- Rendu ---------------- */
  return (
    <div
      data-gdp-reservations-root="true"
      className="flex flex-col flex-1 h-full min-h-0 min-w-0 w-full overflow-hidden"
    >
            {/* Header */}
      {/* GDP_ADMIN_RESERVATIONS_COMPACT_V3 */}

      <div className="shrink-0 flex flex-nowrap items-center justify-between gap-1 mb-1.5 min-w-0">

        <div className="flex-1 min-w-0">

          <h2 className="text-xs sm:text-base lg:text-lg font-bold text-gray-800 truncate">
            {view === 'reservations' ? 'Réservations' : 'Factures'}
          </h2>

        </div>

        <div className="shrink-0 flex flex-nowrap items-center gap-1">

          <button
            type="button"
            onClick={() => loadAll()}
            title="Rafraîchir"
            aria-label="Rafraîchir"
            className="h-8 sm:h-9 px-2 sm:px-3 flex items-center justify-center gap-1.5 text-gray-700 bg-white border border-gray-200 rounded-md hover:bg-gray-100 transition"
          >
            <RefreshCw size={14} />
            <span className="hidden lg:inline text-xs font-semibold">
              Rafraîchir
            </span>
          </button>

          {view === 'reservations' && (
            <>
              <button type="button" onClick={() => setCreating(true)} className="bg-blue-600 text-white rounded-md px-2 h-8 text-xs">+ Réservation</button>
              <button
                type="button"
                onClick={() => handleClean('expirees')}
                disabled={cleaning}
                title="Nettoyer les réservations expirées"
                aria-label="Nettoyer les réservations expirées"
                className="h-8 sm:h-9 px-2 sm:px-3 flex items-center justify-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 disabled:opacity-50"
              >
                <Trash2 size={14} />
                <span className="hidden lg:inline text-xs font-semibold">
                  {cleaning ? 'Nettoyage...' : 'Nettoyer expirées'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleClean('tout')}
                disabled={cleaning}
                title="Tout nettoyer"
                aria-label="Tout nettoyer"
                className="h-8 sm:h-9 px-2 sm:px-3 flex items-center justify-center gap-1.5 rounded-md border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
              >
                <Trash2 size={14} />
                <span className="hidden lg:inline text-xs font-semibold">
                  Tout nettoyer
                </span>
              </button>
            </>
          )}

        </div>
      </div>
      {/* Navigation compacte unique */}

      <div
        role="group"
        aria-label="Filtres des réservations"
        className="shrink-0 grid grid-cols-5 gap-0.5 sm:gap-1 w-full min-w-0 bg-gray-100 rounded-lg p-0.5 sm:p-1 mb-1.5"
      >

        {tabs.map((tab) => {

          const selected =
            view === 'reservations' && activeTab === tab.id;

          return (
            <button
              type="button"
              key={tab.id}
              aria-pressed={selected}
              title={`${tab.label} : ${tab.count}`}
              onClick={() => {
                setView('reservations');
                setActiveTab(tab.id);
              }}
              className={
                'min-w-0 h-9 sm:h-10 flex flex-nowrap items-center justify-center gap-0.5 sm:gap-2 px-0.5 sm:px-2 rounded-md whitespace-nowrap transition ' +
                (selected
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white text-gray-600 hover:bg-blue-50')
              }
            >

              <span className="hidden xl:inline shrink-0">
                <tab.icon size={14} />
              </span>

              <span className="truncate text-[9px] min-[400px]:text-[10px] sm:text-xs lg:text-sm font-semibold">
                {tab.label}
              </span>

              <span className={
                'shrink-0 text-[9px] sm:text-xs font-bold tabular-nums rounded px-0.5 sm:px-1.5 py-0.5 ' +
                (selected
                  ? 'bg-white/20 text-white'
                  : 'bg-gray-100 text-gray-700')
              }>
                {tab.count}
              </span>

            </button>
          );
        })}

        <button
          type="button"
          aria-pressed={view === 'factures'}
          onClick={() => setView('factures')}
          title={`Factures : ${factures.length}`}
          className={
            'min-w-0 h-9 sm:h-10 flex flex-nowrap items-center justify-center gap-0.5 sm:gap-2 px-0.5 sm:px-2 rounded-md whitespace-nowrap transition ' +
            (view === 'factures'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'bg-white text-gray-600 hover:bg-emerald-50')
          }
        >

          <FileText size={14} className="hidden xl:block shrink-0" />

          <span className="truncate text-[9px] min-[400px]:text-[10px] sm:text-xs lg:text-sm font-semibold">
            Factures
          </span>

          <span className={
            'shrink-0 text-[9px] sm:text-xs font-bold tabular-nums rounded px-0.5 sm:px-1.5 py-0.5 ' +
            (view === 'factures'
              ? 'bg-white/20 text-white'
              : 'bg-gray-100 text-gray-700')
          }>
            {factures.length}
          </span>

        </button>

      </div>
{error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2 text-red-700 text-sm">
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {mediaDialog && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-label="Envoi de media">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="bg-blue-700 text-white p-4 font-bold">{mediaDialog.type === 'photo' ? 'Photo' : 'Video'} de campagne — {mediaDialog.r.numeroCommande}</div>
            <div className="p-4 space-y-3">
              <p className="text-sm break-all">{mediaDialog.file.name}</p>
              {mediaDialog.type === 'photo' && <label className="block text-sm font-medium">Date reelle d’affichage<input type="date" className="block w-full border rounded-lg p-2 mt-1" value={mediaDialog.date} min={mediaDialog.r.dateDebut} onChange={e => {const date=e.currentTarget.value; setMediaDialog(p=>p ? {...p,date} : null);}} /></label>}
              <p className="text-xs text-amber-700">Les dates de campagne peuvent etre decalees selon les regles existantes.</p>
              {mediaError && <p className="text-sm text-red-600">{mediaError}</p>}
              <div className="flex gap-2"><button type="button" className="flex-1 border rounded-lg p-2" onClick={()=>setMediaDialog(null)}>Annuler</button><button type="button" className="flex-1 bg-blue-600 text-white rounded-lg p-2" onClick={()=>void sendMedia()}>Enregistrer</button></div>
            </div>
          </div>
        </div>, document.body)}
      {creating && <AdminCreateReservation onClose={() => setCreating(false)} onSuccess={async () => { setCreating(false); await loadAll(true); }} />}
      {editing && <ModificationModal isOpen={true} reservation={modalData(editing)} onClose={() => setEditing(null)} onSuccess={async () => { setEditing(null); await loadAll(true); }} />}
      {extending && <ProlongationModal isOpen={true} reservation={modalData(extending)} onClose={() => setExtending(null)} onSuccess={() => { setExtending(null); void loadAll(true); }} />}
      {/* ============ RÉSERVATIONS ============ */}
      {view === 'reservations' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-2 text-xs text-gray-600">

            <span className="font-semibold">
              {groupedClients.length} client(s)
              {' - '}
              {new Set(data.map(r => r.id)).size} reservation(s)
            </span>

            <span>
              Classement : derniere reservation
            </span>

          </div>

          <div
            data-gdp-reservations-scroll="true"
            className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-4 pr-1 pb-2"
            style={{ scrollbarGutter: 'stable' }}
          >
            {data.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
                <Calendar size={48} className="text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500">Aucune réservation dans cette catégorie</p>
              </div>
            ) : (
              groupedClients.map((group, groupIndex) => (

                <section
                  key={group.key}
                  className="rounded-xl border border-gray-200 bg-gray-50 p-2 sm:p-3 space-y-3"
                >

                  <header className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-3">

                    <div className="shrink-0 w-11 h-11 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-lg">
                      {group.name.trim().charAt(0).toUpperCase() || '?'}
                    </div>

                    <div className="flex-1 min-w-0">

                      <h2 className="font-bold text-sm sm:text-base text-gray-800 break-words">
                        {groupIndex + 1}. {group.name}
                      </h2>

                      <p className="text-xs text-gray-500">
                        {new Set(group.reservations.map(r => r.id)).size}
                        {' reservation(s)'}
                      </p>

                    </div>

                    <div className="shrink-0 rounded-full bg-blue-50 text-blue-700 px-3 py-1 text-xs font-bold">
                      #{groupIndex + 1}
                    </div>

                  </header>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2 sm:gap-3">

                    {group.reservations.map((res, idx) => {

                const rowTab = currentRows.has(res)
                  ? 'enCours'
                  : futureRows.has(res)
                    ? 'futures'
                    : 'passees';

                const statusClass =
                  rowTab === 'enCours'
                    ? 'bg-emerald-100 text-emerald-700'
                    : rowTab === 'futures'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-gray-100 text-gray-600';

                const statusLabel =
                  rowTab === 'enCours'
                    ? 'En cours'
                    : rowTab === 'futures'
                      ? 'À venir'
                      : 'Terminée';

                return (
                  <motion.div
                    key={res.idLigne || res.id || idx}
                    initial={false}
                    className="bg-white rounded-lg border border-gray-200 p-2 sm:p-3 shadow-sm hover:shadow-md transition"
                  >
                    {res.photoCampagneUrl ? <a href={res.photoCampagneUrl} target="_blank" rel="noreferrer"><img src={res.photoCampagneUrl} alt="Photo campagne" loading="lazy" className="w-full h-40 object-contain bg-gray-100 rounded mb-2" /></a> : <div className="h-40 bg-gray-100 rounded mb-2 flex items-center justify-center text-xs text-gray-500">Aucune photo de campagne</div>}
                    {res.videoCampagneUrl && <video src={res.videoCampagneUrl} controls preload="none" className="w-full max-h-40 mb-2" />}
                    {mediaBusy === String(res.id) && <div role="status" className="mb-2 rounded-lg bg-blue-50 p-2 text-xs text-blue-700">Enregistrement en cours...</div>}
                    <div className="flex flex-wrap gap-1 mb-2 text-xs">
                      <button type="button" onClick={() => setEditing(res)} className="border rounded p-2">Modifier</button>
                      <button type="button" onClick={() => setExtending(res)} className="border rounded p-2">Prolonger</button>
                      {(['photo','video'] as const).map(type => <label key={type} className="border rounded p-2 cursor-pointer">+ {type}<input type="file" className="sr-only" disabled={mediaBusy !== null} accept={type === 'photo' ? 'image/*' : 'video/mp4,video/webm,video/quicktime'} onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if(file) void uploadMedia(res,file,type); }} /></label>)}
                    </div>
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div>
                        <h3 className="font-bold text-gray-800">
                          {res.societeLocatrice || 'Société inconnue'}
                        </h3>
                        {res.numeroCommande && (
                          <p className="text-xs text-gray-400 font-mono">{res.numeroCommande}</p>
                        )}

                        <p className="text-sm text-gray-700 font-medium flex items-center gap-2 mt-1">
                          <MapPin size={14} className="text-blue-500" />
                          {res.panneau}
                          {res.panneauDimension && (
                            <span className="text-xs text-gray-400">({res.panneauDimension})</span>
                          )}
                        </p>

                        {(res.panneauAdresse || res.panneauVille || res.panneauCommune) && (
                          <p className="text-xs text-gray-400 ml-5">
                            {[res.panneauAdresse, res.panneauCommune, res.panneauVille]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}

                        <p className="text-sm text-gray-500 flex items-center gap-2 mt-1">
                          <span className="text-xs font-semibold text-gray-400">FACE :</span>
                          <span className="font-medium text-gray-700">
                            {res.faceOrientation || res.faceId || 'N/A'}
                          </span>
                          {res.faceActive === false && (
                            <span className="text-xs text-red-500 font-semibold">(inactive)</span>
                          )}
                        </p>

                        {/* ✅ Dates avec helper sûr */}
                        <p className="text-sm text-gray-500 flex items-center gap-2 mt-1">
                          <Calendar size={14} />
                          {formatDateFR(res.dateDebut)} → {formatDateFR(res.dateFin)}
                        </p>

                        {res.prix > 0 && (
                          <p className="text-sm font-bold text-blue-600 mt-1">
                            {res.prix.toLocaleString('fr-FR')} $
                          </p>
                        )}

                        {res.agentNom && (
                          <p className="text-xs text-gray-400 flex items-center gap-1 mt-1">
                            <Users size={12} />
                            Agent: {res.agentNom}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        <span className={'px-3 py-1 rounded-full text-xs font-bold ' + statusClass}>
                          {statusLabel}
                        </span>
                        <span
                          className={
                            'px-2 py-0.5 rounded-full text-xs ' +
                            (res.statutPaiement === 'Payé'
                              ? 'bg-green-100 text-green-700'
                              : res.statutPaiement === 'Validé'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-yellow-100 text-yellow-700')
                          }
                        >
                          {res.statutPaiement || 'En attente'}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
                    })}

                  </div>

                </section>

              ))
            )}
          </div>
        </>
      )}

      {/* ============ FACTURES ============ */}
      {view === 'factures' && (
        <div
          data-gdp-factures-scroll="true"
          className="flex-1 min-h-0 min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain touch-pan-y space-y-1.5 sm:space-y-2 pr-1 pb-2"
          style={{ scrollbarGutter: 'stable' }}
        >
          {factures.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
              <FileText size={48} className="text-gray-300 mx-auto mb-3" />
              <p className="text-gray-500">Aucune facture trouvée</p>
            </div>
          ) : (
            factures.map((f, idx) => (
              <motion.div
                key={f.id || idx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.03 }}
                className="bg-white rounded-lg border border-gray-200 p-2 sm:p-3 shadow-sm hover:shadow-md transition"
              >
                <div className="flex flex-wrap justify-between items-start gap-3">
                  <div className="flex-1 min-w-0 sm:min-w-[240px]">
                    <div className="flex items-center gap-2 mb-1">
                      <FileText size={16} className="text-emerald-600" />
                      <h3 className="font-bold text-gray-800 font-mono">{f.numeroFacture}</h3>
                    </div>
                    <p className="text-sm text-gray-700 font-medium">{f.clientNom}</p>
                    {f.commercialNom && (
                      <p className="text-xs text-gray-400 flex items-center gap-1">
                        <Users size={12} />
                        Commercial: {f.commercialNom}
                      </p>
                    )}
                    <p className="text-sm text-gray-500 flex items-center gap-2 mt-1">
                      <Calendar size={14} />
                      Émise le {formatDateFR(f.dateFacture)}
                      {f.dateEcheance && <> · Échéance {formatDateFR(f.dateEcheance)}</>}
                    </p>
                    <div className="flex items-center gap-3 mt-2 text-sm">
                      <span className="flex items-center gap-1 text-gray-600">
                        <DollarSign size={14} />
                        HT : {formatMoney(f.totalHt, f.devise)}
                      </span>
                      <span className="flex items-center gap-1 font-bold text-gray-800">
                        TTC : {formatMoney(f.totalTtc, f.devise)}
                      </span>
                    </div>
                    {(f.totalTtcCdf > 0 || f.totalTtcUsd > 0) && (
                      <p className="text-xs text-gray-400 mt-1">
                        {f.totalTtcCdf > 0 && `≈ ${f.totalTtcCdf.toLocaleString('fr-FR')} CDF`}
                        {f.totalTtcCdf > 0 && f.totalTtcUsd > 0 && ' · '}
                        {f.totalTtcUsd > 0 && `≈ ${f.totalTtcUsd.toLocaleString('fr-FR')} USD`}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col items-end gap-2">
                    <span
                      className={
                        'px-3 py-1 rounded-full text-xs font-bold border ' +
                        factureStatusClass(f.statut)
                      }
                    >
                      {factureStatusLabel(f.statut)}
                    </span>
                    {f.typeDocument && (
                      <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-600">
                        {f.typeDocument}
                      </span>
                    )}
                    {f.modePaiement && (
                      <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-600">
                        {f.modePaiement}
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            ))
          )}
        </div>
      )}
    </div>
  );
}