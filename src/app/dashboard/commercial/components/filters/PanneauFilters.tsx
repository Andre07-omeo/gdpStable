// src/app/dashboard/commercial/components/filters/PanneauFilters.tsx
'use client';

export const dynamic = 'force-dynamic';

import React, { useState, useRef, useEffect } from 'react';
import {
  Search,
  XCircle,
  ChevronDown,
  ChevronUp,
  Filter,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { PanneauFiltersState, PanneauSituation, COLORS } from './types';

interface PanneauFiltersProps {
  filters: PanneauFiltersState;
  onFiltersChange: (filters: PanneauFiltersState) => void;
  totalResults: number;
  totalPanneaux?: number;
  defaultExpanded?: boolean;
  variant?: 'inline' | 'modal';
}

// ✅ UNIQUEMENT LES 4 STATUTS DEMANDÉS
const SITUATIONS: {
  value: PanneauSituation;
  label: string;
  color: string;
  icon: string;
}[] = [
  { value: 'tous', label: 'Tous', color: 'gray', icon: '📋' },
  { value: 'libre', label: 'Libre', color: 'emerald', icon: '🟢' },
  { value: 'occupe', label: 'Occupé', color: 'blue', icon: '🔵' },
  { value: 'reserve', label: 'Réservé', color: 'yellow', icon: '🟡' },
  { value: 'en_panne', label: 'En panne', color: 'red', icon: '🔴' },
];

const COLOR_CLASSES: Record<string, { active: string; inactive: string }> = {
  blue: {
    active: 'bg-blue-500 text-white border-blue-600 shadow-blue-500/30',
    inactive: 'bg-white text-blue-600 border-blue-200 hover:bg-blue-50',
  },
  yellow: {
    active: 'bg-amber-500 text-white border-amber-600 shadow-amber-500/30',
    inactive: 'bg-white text-amber-600 border-amber-200 hover:bg-amber-50',
  },
  emerald: {
    active: 'bg-emerald-500 text-white border-emerald-600 shadow-emerald-500/30',
    inactive: 'bg-white text-emerald-600 border-emerald-200 hover:bg-emerald-50',
  },
  red: {
    active: 'bg-red-500 text-white border-red-600 shadow-red-500/30',
    inactive: 'bg-white text-red-600 border-red-200 hover:bg-red-50',
  },
  gray: {
    active: 'bg-gray-700 text-white border-gray-800',
    inactive: 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50',
  },
};

export function PanneauFilters({
  filters,
  onFiltersChange,
  totalResults,
  totalPanneaux = 0,
  defaultExpanded = false,
  variant = 'inline',
}: PanneauFiltersProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Fermer le popover si on clique en dehors
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setExpanded(false);
      }
    }
    if (expanded) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [expanded]);

  const update = (partial: Partial<PanneauFiltersState>) => {
    onFiltersChange({ ...filters, ...partial });
  };

  const resetFilters = () => {
    onFiltersChange({
      search: '',
      situation: 'tous',
      faceSituation: 'tous',
      echeanceActive: false,
      echeanceDebut: '',
      echeanceFin: '',
    });
  };

  const activeCount = [
    filters.search !== '',
    filters.situation !== 'tous',
  ].filter(Boolean).length;

  const isModal = variant === 'modal';

  return (
    <div
      className={`
        bg-white rounded-xl shadow-sm border border-gray-200 mb-3 relative
        ${isModal ? 'max-h-[80vh] overflow-y-auto' : ''}
      `}
    >
      {/* BARRE COMPACTE */}
      <div className="flex items-center gap-2 px-3 py-2">
        <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            type="text"
            placeholder="Rechercher un panneau ou un client..."
            value={filters.search}
            onChange={(e) => update({ search: e.target.value })}
            className="w-full pl-8 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:bg-white outline-none"
          />
          {filters.search && (
            <button
              onClick={() => update({ search: '' })}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <XCircle className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {activeCount > 0 && (
          <span className="px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full text-xs font-black whitespace-nowrap">
            {activeCount} actif{activeCount > 1 ? 's' : ''}
          </span>
        )}

        {/* BOUTON FILTRES (Ancre du Popover) */}
        <button
          onClick={() => setExpanded(!expanded)}
          className={`
            flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap border
            ${expanded 
              ? 'bg-blue-600 text-white border-blue-600 shadow-sm' 
              : 'bg-white text-gray-700 hover:bg-gray-50 border-gray-300'}
          `}
        >
          <Filter className="w-3.5 h-3.5" />
          Filtres
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {activeCount > 0 && (
          <button
            onClick={resetFilters}
            className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg transition"
            title="Réinitialiser"
          >
            <XCircle className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* POPOVER FLOTTANT (Petite boîte de dialogue sous le bouton) */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            ref={popoverRef}
            initial={{ opacity: 0, y: -5, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -5, scale: 0.98 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="absolute right-0 top-full mt-1 z-50 w-72 bg-white rounded-xl shadow-xl border border-gray-200 p-3 origin-top-right"
          >
            {/* STATUT DU PANNEAU */}
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-wider mb-2">
                Statut du panneau
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SITUATIONS.map((s) => {
                  const isActive = filters.situation === s.value;
                  const colors = COLOR_CLASSES[s.color] || COLOR_CLASSES.gray;
                  return (
                    <button
                      key={s.value}
                      onClick={() => update({ situation: s.value })}
                      className={`
                        px-2.5 py-1 rounded-full text-xs font-bold border-2 transition-all
                        ${isActive ? colors.active + ' shadow-sm' : colors.inactive}
                      `}
                    >
                      <span className="mr-1">{s.icon}</span>
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {/* Petit bouton Fermer */}
            <div className="mt-3 flex justify-end">
              <button
                onClick={() => setExpanded(false)}
                className="text-[10px] font-bold text-gray-500 hover:text-gray-800 px-2 py-1 rounded hover:bg-gray-100 transition"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}