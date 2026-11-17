'use client';

export const dynamic = 'force-dynamic';

// src/app/dashboard/commercial/components/PanneauxTable.tsx
import React, { useState, useEffect, useMemo } from 'react';
import {
  Eye, Calendar, Building2, User, AlertTriangle, AlertCircle, XCircle, Timer,
  Layout, LayoutGrid, Grid, Layers, Box, ShoppingCart, CheckCircle, ChevronDown, MapPin,
} from 'lucide-react';
import { CommercialPanneau, CommercialFace } from '../types/commercial.types';
import { useCart } from '@/context/CartContext';
import { CartItem, Currency } from '@/context/CartContext';

interface PanneauxTableProps {
  panneaux: CommercialPanneau[];
  onFaceClick: (panneau: CommercialPanneau, face: CommercialFace) => void;
  onReserveClick: (panneau: CommercialPanneau, face?: CommercialFace) => void;
  loading?: boolean;
}

// ✅ Extrait le nom du tronçon/commune depuis le panneau
const getTroncon = (panneau: CommercialPanneau): string => {
  const p = panneau as any;

  // 1. Si le panneau a un objet "commune" avec un "nom"
  if (p.commune && typeof p.commune === 'object' && p.commune.nom) {
    return String(p.commune.nom).trim();
  }

  // 2. Si le panneau a un champ "commune" simple (string)
  if (p.commune && typeof p.commune === 'string' && p.commune.trim() !== '') {
    return String(p.commune).trim();
  }

  // 3. Autres candidats (nom_commune, troncon, etc.)
  const candidates = [
    p.troncon,
    p.commune_nom,
    p.troncon_nom,
    p.quartier,
    p.nom_commune,
    p.commune_libelle,
  ];
  for (const c of candidates) {
    if (c && String(c).trim() !== '') return String(c).trim();
  }

  // 4. ✅ Fallback : extraire depuis l'adresse
  // Format : "Echangeur 1ère RUE / Kinshasa / Kinshasa / République Démocratique du Congo"
  // On prend la PREMIÈRE partie avant le premier "/"
  if (p.adresse) {
    const adresse = String(p.adresse);
    
    if (adresse.includes('/')) {
      const parts = adresse.split('/').map((s: string) => s.trim());
      if (parts.length >= 1 && parts[0]) {
        return parts[0];
      }
    }
    
    // Si pas de "/", on essaye avec " - " (mais on garde la première partie)
    if (adresse.includes(' - ')) {
      const parts = adresse.split(' - ').map((s: string) => s.trim());
      if (parts.length >= 1 && parts[0]) {
        return parts[0];
      }
    }
  }

  return 'Autres / Non classés';
};

// ✅ Extrait hauteur et largeur en MÈTRES depuis une face
const getDimensionsRaw = (face: CommercialFace): { hauteur: number; largeur: number; source: string } => {
  const f = face as any;

  let h = parseFloat(String(f.hauteur_m ?? 0).replace(',', '.'));
  let l = parseFloat(String(f.largeur_m ?? 0).replace(',', '.'));
  if (h > 0 && l > 0) return { hauteur: h, largeur: l, source: 'hauteur_m/largeur_m' };

  h = parseFloat(String(f.hauteur ?? 0).replace(',', '.'));
  l = parseFloat(String(f.largeur ?? 0).replace(',', '.'));
  if (h > 0 && l > 0) return { hauteur: h, largeur: l, source: 'hauteur/largeur' };

  h = parseFloat(String(f.height ?? 0).replace(',', '.'));
  l = parseFloat(String(f.width ?? 0).replace(',', '.'));
  if (h > 0 && l > 0) return { hauteur: h, largeur: l, source: 'height/width' };

  const hcm = parseFloat(String(f.hauteur_cm ?? 0).replace(',', '.'));
  const lcm = parseFloat(String(f.largeur_cm ?? 0).replace(',', '.'));
  if (hcm > 0 && lcm > 0) return { hauteur: hcm / 100, largeur: lcm / 100, source: 'hauteur_cm/largeur_cm' };

  const candidates = [
    f.dimension,
    f.dimensions,
    f.format,
    f.dimension_face,
    f.taille,
    f.size,
  ].filter(Boolean);

  for (const candidate of candidates) {
    const str = String(candidate).trim();
    const match = str.match(/(\d+(?:[.,]\d+)?)\s*(?:m)?\s*[xX×*]\s*(\d+(?:[.,]\d+)?)\s*(?:m)?/i);
    if (match) {
      const a = parseFloat(match[1].replace(',', '.'));
      const b = parseFloat(match[2].replace(',', '.'));
      if (!isNaN(a) && !isNaN(b) && a > 0 && b > 0) {
        return { hauteur: a, largeur: b, source: 'string' };
      }
    }
  }

  return { hauteur: 0, largeur: 0, source: '' };
};

// ✅ Calcule la surface en m²
const getDimensionM2 = (face: CommercialFace): string => {
  const f = face as any;

  const rawDim = f.dimension_m2;
  if (rawDim !== undefined && rawDim !== null && rawDim !== '' && rawDim !== 'N/A') {
    const num = parseFloat(String(rawDim).replace(',', '.').replace(/[^\d.]/g, ''));
    if (!isNaN(num) && num > 0) return num.toFixed(2) + ' m²';
  }

  const { hauteur, largeur } = getDimensionsRaw(face);
  if (hauteur > 0 && largeur > 0) {
    return (hauteur * largeur).toFixed(2) + ' m²';
  }

  return 'N/A';
};

// ✅ Retourne la dimension brute formatée "4.00m × 3.00m"
const getDimensionRawLabel = (face: CommercialFace): string => {
  const { hauteur, largeur } = getDimensionsRaw(face);
  if (hauteur > 0 && largeur > 0) {
    return `${hauteur.toFixed(2)}m × ${largeur.toFixed(2)}m`;
  }
  return '';
};

export function PanneauxTable({ panneaux, onFaceClick, onReserveClick, loading = false }: PanneauxTableProps) {
  const [expandedPanneaux, setExpandedPanneaux] = useState<Set<string>>(new Set());
  const [, setCurrentTime] = useState(new Date());
  const { addItem, removeItem, isInCart, items } = useCart();

  useEffect(() => {
    const interval = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);

  const getPanneauKey = (panneau: CommercialPanneau): string => {
    return String((panneau as any).idPan ?? (panneau as any).id_panneau ?? (panneau as any).id ?? '');
  };

  const togglePanneau = (id: string) => {
    setExpandedPanneaux((prev) => {
      const s = new Set(prev);
      s.has(id) ? s.delete(id) : s.add(id);
      return s;
    });
  };

  // ✅ LOGIQUE DE STATUT DYNAMIQUE (Tes 4 règles)
  const getComputedStatus = (face: CommercialFace): string => {
    if (face.a_probleme === 1 || (face as any).est_active === 0) return 'En panne';
    if (face.reservation && (face.reservation as any).photoCampagneUrl) return 'Occupé';
    if (face.reservation) return 'Réservé';
    return 'Libre';
  };

  const getStatusColor = (statut: string): string => {
    switch (statut) {
      case 'Libre': return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'Occupé': return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Réservé': return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'En panne': return 'bg-red-50 text-red-700 border-red-200';
      default: return 'bg-gray-50 text-gray-700 border-gray-200';
    }
  };

  const getStatusDot = (statut: string): string => {
    switch (statut) {
      case 'Libre': return 'bg-emerald-500';
      case 'Occupé': return 'bg-blue-500';
      case 'Réservé': return 'bg-amber-500';
      case 'En panne': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  const getTypeFaceIcon = (type: string) => {
    const t = type?.toLowerCase() || '';
    if (t.includes('classique') || t.includes('standard')) return <Layout size={16} className="text-gray-500" />;
    if (t.includes('scroller') || t.includes('défileur')) return <LayoutGrid size={16} className="text-blue-500" />;
    if (t.includes('digital') || t.includes('led') || t.includes('lcd')) return <Grid size={16} className="text-purple-500" />;
    if (t.includes('panoramique')) return <Layers size={16} className="text-green-500" />;
    if (t.includes('lumineux')) return <Grid size={16} className="text-orange-500" />;
    if (t.includes('bâche') || t.includes('bache')) return <Layout size={16} className="text-teal-500" />;
    if (t.includes('trivision')) return <Layers size={16} className="text-indigo-500" />;
    return <Box size={16} className="text-gray-400" />;
  };

  const isReservationValidated = (r: any): boolean => {
    if (!r) return false;
    const s = String(r.statut || '').toLowerCase();
    return (
      s === 'validée' || s === 'validee' || s === 'validé' || s === 'valide' ||
      s === 'confirmée' || s === 'confirmee' || s === 'confirmé' || s === 'confirme' ||
      s === 'approuvée' || s === 'approuvee' || s === 'approuvé' || s === 'approuve' ||
      s === 'acceptée' || s === 'acceptee' || s === 'accepté' || s === 'accepte'
    );
  };

  const isReservationPending = (r: any): boolean => {
    if (!r) return false;
    const s = String(r.statut || '').toLowerCase();
    return s === 'en attente' || s === 'en attente de validation' || s === 'pending';
  };

  const hasProblem = (face: CommercialFace): boolean => face.a_probleme === 1 || (face as any).est_active === 0;

  const getClientFullName = (face: CommercialFace): string => {
    if (face.client_prenom && face.client_nom) return `${face.client_prenom} ${face.client_nom}`;
    return face.client_nom || 'N/A';
  };

  const getCommercialFullName = (face: CommercialFace): string => {
    if (face.commercial_prenom && face.commercial_nom) return `${face.commercial_prenom} ${face.commercial_nom}`;
    return face.commercial_nom || 'N/A';
  };

  const formatDate = (date: string | null): string => {
    if (!date) return '-';
    try {
      return new Date(date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    } catch { return date; }
  };

  const formatDateShort = (date: string | null): string => {
    if (!date) return '-';
    try {
      return new Date(date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
    } catch { return date; }
  };

  const getDuration = (d1: string | null, d2: string | null): number | null => {
    if (!d1 || !d2) return null;
    try {
      return Math.ceil((new Date(d2).getTime() - new Date(d1).getTime()) / (1000 * 60 * 60 * 24));
    } catch { return null; }
  };

  const getTimerColor = (hours: number) => {
    if (hours <= 0) return 'text-red-600';
    if (hours <= 2) return 'text-orange-600 animate-pulse';
    if (hours <= 6) return 'text-amber-600';
    if (hours <= 12) return 'text-yellow-600';
    return 'text-green-600';
  };

  const handleToggleCart = (panneau: CommercialPanneau, face: CommercialFace, e: React.MouseEvent) => {
    e.stopPropagation();
    if (hasProblem(face)) {
      alert('❌ Impossible d\'ajouter cette face au panier car elle a un problème.');
      return;
    }
    const faceId = typeof face.id_face === 'number' ? face.id_face : parseInt(String(face.id_face) || '0');
    const panneauId = typeof panneau.idPan === 'number' ? panneau.idPan : parseInt(String(panneau.idPan) || '0');

    if (isInCart(faceId)) { removeItem(faceId); return; }

    const cartItem: CartItem = {
      id_face: faceId,
      id_panneau: panneauId,
      panneau_nom: panneau.nom || 'Panneau sans nom',
      panneau_adresse: panneau.adresse || 'Adresse non définie',
      panneau_ville: (panneau as any).ville || 'Non spécifié',
      panneau_quartier: (panneau as any).quartier || 'Non spécifié',
      orientation: face.orientation || 'N/A',
      type_face: face.type_face || 'Standard',
      dimension_m2: getDimensionM2(face),
      statut: getComputedStatus(face),
      date_debut: face.date_debut || undefined,
      date_fin: face.date_fin || undefined,
      prix_saisi: (face as any).prix_saisi || 0,
      hauteur_cm: (face as any).hauteur_cm || 0,
      largeur_cm: (face as any).largeur_cm || 0,
      id_face_original: faceId,
      currency: 'USD' as Currency,
    };
    addItem(cartItem);
  };

  const isFaceInCart = (face: CommercialFace): boolean => {
    const faceId = typeof face.id_face === 'number' ? face.id_face : parseInt(String(face.id_face) || '0');
    return isInCart(faceId);
  };

  // ✅ REGROUPEMENT DES PANNEAUX PAR COMMUNE / TRONÇON
  const groupedPanneaux = useMemo(() => {
    const groups = new Map<string, CommercialPanneau[]>();

    panneaux.forEach((p) => {
      const troncon = getTroncon(p);
      if (!groups.has(troncon)) {
        groups.set(troncon, []);
      }
      groups.get(troncon)!.push(p);
    });

    // Tri alphabétique des communes (sauf "Autres" à la fin)
    const sortedEntries = Array.from(groups.entries()).sort(([a], [b]) => {
      if (a === 'Autres / Non classés') return 1;
      if (b === 'Autres / Non classés') return -1;
      return a.localeCompare(b, 'fr', { sensitivity: 'base' });
    });

    return sortedEntries;
  }, [panneaux]);

  if (loading) {
    return (
      <div className="flex flex-col h-full bg-white rounded-2xl shadow-sm border border-gray-200 p-12 items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-400 mx-auto" />
        <p className="mt-4 text-gray-500 text-sm">Chargement des panneaux...</p>
      </div>
    );
  }

  if (!panneaux || panneaux.length === 0) {
    return (
      <div className="flex flex-col h-full bg-white rounded-2xl shadow-sm border border-gray-200 p-12 items-center justify-center">
        <div className="text-5xl mb-4 opacity-40">📭</div>
        <h3 className="text-base font-semibold text-gray-600">Aucun panneau trouvé</h3>
        <p className="text-sm text-gray-400 mt-1">Ajustez vos filtres pour voir plus de résultats</p>
      </div>
    );
  }

  const renderFaceActions = (panneau: CommercialPanneau, face: CommercialFace, faceHasProblem: boolean, inCart: boolean, compact: boolean = false) => (
    <div className={`flex items-center ${compact ? 'gap-1.5' : 'gap-1.5'} flex-wrap`}>
      <button
        onClick={(e) => { e.stopPropagation(); onFaceClick(panneau, face); }}
        className="px-2.5 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs font-semibold hover:bg-gray-200 transition-colors border border-gray-200"
        title="Voir les détails"
      >
        <Eye size={14} className="inline" />
      </button>

      <button
        onClick={(e) => {
          e.stopPropagation();
          if (!faceHasProblem) onReserveClick(panneau, face);
        }}
        disabled={faceHasProblem}
        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
          faceHasProblem
            ? 'bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200'
            : 'bg-gray-900 text-white hover:bg-gray-700 border-gray-900'
        }`}
        title={faceHasProblem ? '❌ Réservation impossible' : 'Réserver cette face'}
      >
        <Calendar size={14} className="inline" />
        {!compact && <span className="ml-1">{faceHasProblem ? 'Indisponible' : 'Réserver'}</span>}
      </button>

      <button
        onClick={(e) => handleToggleCart(panneau, face, e)}
        disabled={faceHasProblem}
        className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 border ${
          faceHasProblem
            ? 'bg-gray-100 text-gray-400 cursor-not-allowed border-gray-200'
            : inCart
              ? 'bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-600'
              : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300'
        }`}
        title={faceHasProblem ? '❌ Face avec problème' : inCart ? 'Retirer du panier' : 'Ajouter au panier'}
      >
        {inCart ? (<><CheckCircle size={14} />{!compact && <span>Dans le panier</span>}</>) : (<><ShoppingCart size={14} />{!compact && <span>Ajouter</span>}</>)}
      </button>
    </div>
  );

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
      
      {/* BANDEAU D'INFO (Compact) */}
      <div className="shrink-0 border-b border-gray-200 bg-gradient-to-b from-white to-gray-50 px-3 sm:px-4 py-1.5 sm:py-2">
        <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] sm:text-xs">
          <div className="flex items-center gap-2 text-gray-500">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 rounded-md font-semibold border border-blue-200">
              🔍 Filtres appliqués
            </span>
            <span className="text-gray-600">
              <strong className="text-gray-800">{panneaux.length}</strong> panneau(x) ·{' '}
              <strong className="text-gray-800">
                {panneaux.reduce((a, p) => a + (p.faces || []).length, 0)}
              </strong>{' '}
              face(s)
            </span>
          </div>
        </div>
      </div>

      {/* ============================================ */}
      {/* VUE MOBILE (Groupée par commune)               */}
      {/* ============================================ */}
      <div className="lg:hidden flex-1 overflow-y-auto min-h-0">
        {panneaux.length === 0 ? (
          <div className="p-6 text-center">
            <div className="text-4xl mb-2 opacity-40">🔍</div>
            <p className="text-sm font-semibold text-gray-600">Aucun résultat</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {groupedPanneaux.map(([commune, panneauxDuGroupe]) => (
              <div key={commune}>
                {/* ✅ BARRE JAUNE MOBILE */}
                <div className="bg-amber-100 border-y border-amber-300 px-3 py-1.5 flex items-center justify-between sticky top-0 z-20">
                  <div className="flex items-center gap-2">
                    <span className="text-amber-700 text-sm">📍</span>
                    <span className="text-xs font-black text-amber-900 uppercase tracking-wide truncate">{commune}</span>
                  </div>
                  <span className="text-[10px] font-bold bg-amber-200 text-amber-800 px-2 py-0.5 rounded-full">
                    {panneauxDuGroupe.length} panneau(x)
                  </span>
                </div>

                {panneauxDuGroupe.map((panneau) => {
                  const faces = panneau.faces || [];
                  const panneauKey = getPanneauKey(panneau);
                  const isExpanded = expandedPanneaux.has(panneauKey);
                  const hasAnyProblem = faces.some((f) => hasProblem(f));

                  return (
                    <div key={panneauKey} className="bg-white border-b border-gray-100">
                      <button
                        onClick={() => togglePanneau(panneauKey)}
                        className="w-full text-left px-3 py-2.5 flex items-start justify-between gap-2 hover:bg-gray-50 transition-colors"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-sm font-bold text-gray-900 truncate">
                              {panneau.nom || 'Sans nom'}
                            </span>
                            {hasAnyProblem && (
                              <span className="px-1.5 py-0.5 bg-red-600 text-white text-[10px] font-bold rounded-full flex items-center gap-1">
                                <AlertTriangle size={10} /> PROBLÈME
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-gray-500 mt-0.5 flex items-center gap-1">
                            <span className="truncate">{panneau.adresse || 'Adresse non définie'}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">
                            {faces.length} F
                          </span>
                          <ChevronDown
                            size={16}
                            className={`text-gray-400 flex-shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                          />
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="bg-gray-50 px-2 py-2 space-y-2 border-t border-gray-100">
                          {faces.map((face, idx) => {
                            const computedStatus = getComputedStatus(face);
                            const faceHasProblem = hasProblem(face);
                            const isPending = isReservationPending(face.reservation);
                            const isValidated = isReservationValidated(face.reservation);
                            const hasReservation = !!face.reservation;
                            const clientName = getClientFullName(face);
                            const duration = getDuration(face.date_debut, face.date_fin);
                            const remainingTime = face.remaining_time;
                            const inCart = isFaceInCart(face);
                            const dimRaw = getDimensionRawLabel(face);
                            const showTimer = isPending && !isValidated && remainingTime;

                            return (
                              <div
                                key={panneauKey + '-face-' + idx}
                                className={`bg-white rounded-lg border p-2 shadow-sm ${
                                  faceHasProblem ? 'border-red-200' : isPending ? 'border-amber-200' : 'border-gray-200'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <div className="flex items-center gap-1.5 text-xs text-gray-600 min-w-0 flex-1">
                                    {getTypeFaceIcon(face.type_face)}
                                    <span className="font-semibold truncate">{face.type_face || 'N/A'}</span>
                                    <span className="text-gray-300">•</span>
                                    <span className="font-bold text-gray-500">F{idx + 1}</span>
                                  </div>
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusColor(computedStatus)} flex items-center gap-1 flex-shrink-0`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(computedStatus)}`} />
                                    {computedStatus}
                                  </span>
                                </div>

                                <div className="grid grid-cols-2 gap-x-2 gap-y-1 mb-2 text-[11px]">
                                  <div>
                                    <span className="text-gray-400 block text-[9px] uppercase">Orient.</span>
                                    <span className="font-semibold text-gray-800 truncate block">{face.orientation || 'N/A'}</span>
                                  </div>
                                  <div>
                                    <span className="text-gray-400 block text-[9px] uppercase">Surface</span>
                                    <span className="font-semibold text-blue-700 truncate block">{getDimensionM2(face)}</span>
                                  </div>
                                  {dimRaw && (
                                    <div>
                                      <span className="text-gray-400 block text-[9px] uppercase">Dim. (m)</span>
                                      <span className="font-semibold text-gray-800 truncate block">{dimRaw}</span>
                                    </div>
                                  )}
                                </div>

                                {hasReservation && !faceHasProblem && (
                                  <div className="border-t border-gray-100 pt-1.5 mb-2 grid grid-cols-1 gap-1 text-[11px]">
                                    <div className="flex items-center gap-1 text-gray-700 min-w-0">
                                      <Building2 size={12} className="text-gray-400 flex-shrink-0" />
                                      <span className="font-semibold truncate">{clientName}</span>
                                    </div>
                                    {face.date_debut && face.date_fin && (
                                      <div className="text-gray-600 flex items-center gap-1 min-w-0">
                                        <span className="truncate">📅 {formatDateShort(face.date_debut)} → {formatDateShort(face.date_fin)}</span>
                                        {duration && <span className="text-gray-400">({duration}j)</span>}
                                      </div>
                                    )}
                                    {showTimer && (
                                      <div className={`font-bold ${getTimerColor(remainingTime.hours)} flex items-center gap-1`}>
                                        <Timer size={12} /> <span className="truncate">{remainingTime.expired ? 'Expirée' : remainingTime.label}</span>
                                      </div>
                                    )}
                                  </div>
                                )}

                                {faceHasProblem && (
                                  <div className="border-t border-red-100 pt-1.5 mb-2 text-[11px] text-red-600 font-bold flex items-center gap-1">
                                    <XCircle size={12} /> Réservation bloquée
                                  </div>
                                )}

                                <div className="pt-1.5 border-t border-gray-100">
                                  {renderFaceActions(panneau, face, faceHasProblem, inCart, true)}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ============================================ */}
      {/* VUE DESKTOP (Groupée par commune)              */}
      {/* ============================================ */}
      <div className="hidden lg:flex flex-col flex-1 min-h-0">
        <div className="overflow-auto flex-1 min-h-0">
          <table className="w-full min-w-[1300px] border-collapse table-auto">
            <colgroup>
              <col className="w-[240px]" /> {/* Panneau / Adresse */}
              <col className="w-[60px]" />  {/* Faces */}
              <col className="w-[240px]" /> {/* Actions */}
              <col className="w-[130px]" /> {/* Type */}
              <col className="w-[110px]" /> {/* Orient. */}
              <col className="w-[140px]" /> {/* Dimension */}
              <col className="w-[180px]" /> {/* Client */}
              <col className="w-[170px]" /> {/* Commercial */}
              <col className="w-[190px]" /> {/* Période */}
              <col className="w-[130px]" /> {/* Statut */}
            </colgroup>
            <thead className="sticky top-0 z-30 shadow-sm">
              <tr className="bg-gray-100 border-b border-gray-200">
                <th className="px-3 xl:px-4 py-2 text-left text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200 sticky left-0 z-40 bg-gray-100">
                  Panneau / Adresse
                </th>
                <th className="px-2 py-2 text-center text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200">
                  Faces
                </th>
                <th className="px-2 py-2 text-center text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200">
                  Actions
                </th>
                <th className="px-2 py-2 text-left text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200">
                  Type
                </th>
                <th className="px-2 py-2 text-left text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200">
                  Orient.
                </th>
                <th className="px-2 py-2 text-left text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200">
                  Dimension
                </th>
                <th className="px-2 py-2 text-left text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200">
                  Client
                </th>
                <th className="px-2 py-2 text-left text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200">
                  Commercial
                </th>
                <th className="px-2 py-2 text-left text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200">
                  Période
                </th>
                <th className="px-2 py-2 text-center text-[11px] xl:text-xs 2xl:text-sm font-bold text-gray-600 uppercase tracking-wider">
                  Statut
                </th>
              </tr>
            </thead>
            <tbody>
              {panneaux.length === 0 ? (
                <tr>
                  <td colSpan={10} className="text-center py-12">
                    <div className="text-4xl mb-2 opacity-40">🔍</div>
                    <p className="text-sm font-semibold text-gray-600">Aucun résultat</p>
                  </td>
                </tr>
              ) : (
                groupedPanneaux.map(([commune, panneauxDuGroupe]) => (
                  <React.Fragment key={commune}>
                    {/* ✅ BARRE JAUNE HORIZONTALE DESKTOP / 4K */}
                    <tr className="bg-amber-100 border-y-2 border-amber-300">
                      <td colSpan={10} className="px-4 py-2 sticky left-0 z-20 bg-amber-100">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-amber-700 text-base">📍</span>
                            <span className="text-sm font-black text-amber-900 uppercase tracking-wider">
                              {commune}
                            </span>
                          </div>
                          <span className="text-xs font-bold bg-amber-200 text-amber-800 px-3 py-1 rounded-full">
                            {panneauxDuGroupe.length} panneau(x)
                          </span>
                        </div>
                      </td>
                    </tr>

                    {panneauxDuGroupe.map((panneau) => {
                      const faces = panneau.faces || [];
                      const panneauKey = getPanneauKey(panneau);
                      const isExpanded = expandedPanneaux.has(panneauKey);
                      const hasAnyProblem = faces.some((f) => hasProblem(f));
                      const panneauStatus = faces.length > 0 ? getComputedStatus(faces[0]) : 'Libre';

                      return (
                        <React.Fragment key={panneauKey}>
                          <tr
                            className={'hover:bg-gray-50 transition-colors cursor-pointer border-b border-gray-100 ' + (panneauStatus === 'En panne' ? 'bg-red-50/20' : '')}
                            onClick={() => togglePanneau(panneauKey)}
                          >
                            <td className="px-3 xl:px-4 py-2 sticky left-0 z-10 bg-white border-r border-gray-100">
                              <div className="flex items-center gap-2">
                                <span className="text-xs xl:text-sm 2xl:text-base font-bold text-gray-900 truncate">{panneau.nom || 'Sans nom'}</span>
                                <span className="text-gray-400 text-[10px] flex-shrink-0">{isExpanded ? '▼' : '▶'}</span>
                              </div>
                              <div className="text-[11px] xl:text-xs text-gray-500 mt-0.5 truncate">
                                📍 {panneau.adresse || 'Adresse non définie'}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-center text-xs xl:text-sm font-bold text-gray-700 border-r border-gray-100">{faces.length}</td>
                            <td className="px-2 py-2 text-center text-gray-400 text-[11px] xl:text-xs border-r border-gray-100" colSpan={8}>
                              <span className="text-gray-500 font-medium">
                                {panneauStatus === 'En panne' ? '⛔ Panneau en panne' : 'Cliquez pour voir les faces'}
                              </span>
                            </td>
                          </tr>

                          {isExpanded && faces.map((face, idx) => {
                            const computedStatus = getComputedStatus(face);
                            const faceHasProblem = hasProblem(face);
                            const isPending = isReservationPending(face.reservation);
                            const isValidated = isReservationValidated(face.reservation);
                            const hasReservation = !!face.reservation;
                            const clientName = getClientFullName(face);
                            const commercialName = getCommercialFullName(face);
                            const duration = getDuration(face.date_debut, face.date_fin);
                            const remainingTime = face.remaining_time;
                            const inCart = isFaceInCart(face);
                            const dimRaw = getDimensionRawLabel(face);
                            const showTimer = isPending && !isValidated && remainingTime;

                            let rowClasses = 'hover:bg-gray-50/50 transition-colors bg-gray-50/30';
                            if (faceHasProblem) rowClasses = 'hover:bg-red-50/50 transition-colors bg-red-50/30 border-l-2 border-red-400';
                            else if (isPending) rowClasses = 'bg-amber-50/20 hover:bg-amber-50/40 transition-colors';

                            return (
                              <tr key={panneauKey + '-face-' + idx} className={rowClasses + ' border-b border-gray-100'}>
                                <td className="px-3 xl:px-4 py-2 sticky left-0 z-10 bg-inherit border-r border-gray-100">
                                  <div className="flex items-center gap-2 ml-2 xl:ml-4">
                                    <span className="text-[11px] xl:text-xs text-gray-400">└── F{idx + 1}</span>
                                  </div>
                                </td>
                                <td className="px-2 py-2 border-r border-gray-100"></td>
                                <td className="px-2 py-2 border-r border-gray-100">
                                  <div className="flex items-center justify-center">
                                    {renderFaceActions(panneau, face, faceHasProblem, inCart, false)}
                                  </div>
                                </td>
                                <td className="px-2 py-2 border-r border-gray-100">
                                  <div className="flex items-center gap-1">
                                    {getTypeFaceIcon(face.type_face)}
                                    <span className="text-[11px] xl:text-xs font-semibold text-gray-700 truncate">{face.type_face || 'Non défini'}</span>
                                  </div>
                                </td>
                                <td className="px-2 py-2 text-[11px] xl:text-xs font-semibold text-gray-700 uppercase border-r border-gray-100 truncate">{face.orientation || 'N/A'}</td>

                                <td className="px-2 py-2 border-r border-gray-100">
                                  <div className="flex flex-col gap-0.5">
                                    {dimRaw ? (
                                      <span className="text-[10px] xl:text-[11px] text-gray-500 font-medium truncate">{dimRaw}</span>
                                    ) : (
                                      <span className="text-[10px] text-gray-300">-</span>
                                    )}
                                    <span className="text-[11px] xl:text-xs font-bold text-blue-700 truncate">{getDimensionM2(face)}</span>
                                  </div>
                                </td>

                                <td className="px-2 py-2 border-r border-gray-100">
                                  {hasReservation && !faceHasProblem ? (
                                    <div className="flex flex-col min-w-0">
                                      <span className="text-[11px] xl:text-xs font-semibold text-gray-800 truncate">
                                        <Building2 size={12} className="inline text-gray-400 mr-1" />
                                        {clientName}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-gray-300 text-[11px] xl:text-xs">-</span>
                                  )}
                                </td>
                                <td className="px-2 py-2 border-r border-gray-100">
                                  {hasReservation && !faceHasProblem ? (
                                    <div className="flex flex-col min-w-0">
                                      <span className="text-[11px] xl:text-xs font-semibold text-gray-700 truncate">
                                        <User size={12} className="inline text-gray-400 mr-1" />
                                        {commercialName}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="text-gray-300 text-[11px] xl:text-xs">-</span>
                                  )}
                                </td>
                                <td className="px-2 py-2 border-r border-gray-100">
                                  {hasReservation && face.date_debut && face.date_fin && !faceHasProblem ? (
                                    <div className="flex flex-col">
                                      <span className={`text-[11px] xl:text-xs font-medium ${isPending ? 'text-amber-600' : 'text-gray-700'}`}>
                                        📅 {formatDateShort(face.date_debut)} → {formatDateShort(face.date_fin)}
                                      </span>
                                      {showTimer && (
                                        <span className={`text-[10px] font-bold ${getTimerColor(remainingTime.hours)} flex items-center gap-1 mt-0.5`}>
                                          <Timer size={10} />
                                          {remainingTime.expired ? 'Expirée' : remainingTime.label}
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-gray-300 text-[11px] xl:text-xs">-</span>
                                  )}
                                </td>
                                <td className="px-2 py-2 text-center">
                                  <span className={`px-2 xl:px-3 py-1 rounded-full text-[10px] xl:text-xs font-bold border ${getStatusColor(computedStatus)} flex items-center justify-center gap-1`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${getStatusDot(computedStatus)}`} />
                                    <span className="truncate">{computedStatus}</span>
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      );
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Footer stats (Compact) */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-gray-50 border-t border-gray-200 text-[11px] sm:text-xs text-gray-500">
        <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1">
          <span className="font-semibold text-gray-600">📊 {panneaux.length} panneau(x)</span>
          <span className="text-gray-300 hidden sm:inline">•</span>
          <span className="font-semibold text-gray-600">🎯 {panneaux.reduce((a, p) => a + (p.faces || []).length, 0)} face(s)</span>
          <span className="text-gray-300 hidden sm:inline">•</span>
          <span className="font-semibold text-red-600">❌ {panneaux.reduce((a, p) => a + (p.faces || []).filter((f) => hasProblem(f)).length, 0)} panne(s)</span>
          <span className="text-gray-300 hidden sm:inline">•</span>
          <span className="font-semibold text-green-600">🛒 {items.length} panier</span>
        </div>
      </div>
    </div>
  );
}