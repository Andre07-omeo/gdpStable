// src/app/dashboard/commercial/components/filters/filterLogic.ts

import { PanneauMap, FaceMap } from '../map/types';
import { PanneauFiltersState } from './types';
import { ReservationInfo, ReservationsMap } from './reservationsLoader';

const toDate = (s: string | null | undefined): Date | null => {
  if (!s) return null;
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d;
};

function normalizeId(id: any): number {
  if (typeof id === 'number') return id;
  const parsed = parseInt(String(id), 10);
  return isNaN(parsed) ? 0 : parsed;
}

function getFaceReservations(faceId: any, map: ReservationsMap): ReservationInfo[] {
  const numId = normalizeId(faceId);
  if (map.has(numId)) return map.get(numId) || [];
  const strId = String(faceId);
  if (map.has(strId as any)) return map.get(strId as any) || [];
  return [];
}

// ============================================
// ✅ LOGIQUE UNIQUE PAR PANNEAU (Tes 4 règles)
// ============================================

export type PanneauStatutGlobal = 'libre' | 'occupe' | 'reserve' | 'en_panne';

export function getPanneauStatut(p: PanneauMap, map: ReservationsMap): PanneauStatutGlobal {
  const faces = p.faces || [];

  // 1. EN PANNE (Priorité absolue)
  const panneauEnPanne = p.etat === 'En panne' || p.etatPanneau === 'En panne';
  const faceEnPanne = faces.some((f) => f.a_probleme === 1 || f.est_active === 0);
  
  if (panneauEnPanne || faceEnPanne) return 'en_panne';

  // 2. OCCUPÉ (Priorité sur Réservé)
  const isOccupe = faces.some((f) => 
    getFaceReservations(f.id_face, map).some((r) => r.hasPhoto === true)
  );
  if (isOccupe) return 'occupe';

  // 3. RÉSERVÉ
  const isReserve = faces.some((f) => 
    getFaceReservations(f.id_face, map).length > 0
  );
  if (isReserve) return 'reserve';

  // 4. LIBRE
  return 'libre';
}

// ============================================
// ✅ ÉCHÉANCE
// ============================================
export function isPanneauDansPeriode(
  p: PanneauMap,
  map: ReservationsMap,
  debut: Date | null,
  fin: Date | null
): boolean {
  const faces = p.faces || [];
  return faces.some((f) => {
    const reservations = getFaceReservations(f.id_face, map);
    return reservations.some((r) => {
      const rDebut = toDate(r.date_debut);
      const rFin = toDate(r.date_fin);
      if (!rDebut || !rFin) return false;
      if (debut && fin) return rDebut <= fin && rFin >= debut;
      if (debut && !fin) return rFin >= debut;
      if (!debut && fin) return rDebut <= fin;
      return true;
    });
  });
}

// ============================================
// ✅ APPLIQUER LES FILTRES
// ============================================
export function applyFilters(
  panneau: PanneauMap,
  filters: PanneauFiltersState,
  map: ReservationsMap
): boolean {
  // 🔍 Recherche intelligente (Panneau OU Client)
  if (filters.search.trim() !== '') {
    const q = filters.search.toLowerCase().trim();
    
    // 1. Recherche par nom de panneau
    const matchPanneau = (panneau.nom || '').toLowerCase().includes(q);
    
    // 2. Recherche par nom de client (dans les réservations des faces)
    const matchClient = (panneau.faces || []).some((f) => {
      const reservations = getFaceReservations(f.id_face, map);
      return reservations.some((r) => {
        const clientName = ((r as any).client_nom || '').toLowerCase();
        const clientPrenom = ((r as any).client_prenom || '').toLowerCase();
        return clientName.includes(q) || clientPrenom.includes(q);
      });
    });

    if (!matchPanneau && !matchClient) return false;
  }

  // 📊 Situation du panneau (4 statuts)
  if (filters.situation && filters.situation !== 'tous') {
    const statut = getPanneauStatut(panneau, map);
    if (statut !== filters.situation) return false;
  }

  // 📅 Échéance
  if (filters.echeanceActive) {
    const debut = toDate(filters.echeanceDebut);
    const fin = toDate(filters.echeanceFin);
    if (debut || fin) {
      if (!isPanneauDansPeriode(panneau, map, debut, fin)) return false;
    }
  }

  return true;
}

export function filterPanneaux(
  panneaux: PanneauMap[],
  filters: PanneauFiltersState,
  map: ReservationsMap
): PanneauMap[] {
  return panneaux.filter((p) => applyFilters(p, filters, map));
}