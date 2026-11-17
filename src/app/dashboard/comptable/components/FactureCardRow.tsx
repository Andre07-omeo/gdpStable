// src/app/dashboard/comptable/components/FactureCardRow.tsx

'use client';

import React from 'react';
import {
  Eye, Check, CreditCard, Building2, User, Calendar,
  AlertCircle, Hash, FileText, Sparkles, TrendingUp,
} from 'lucide-react';

interface FactureCardRowProps {
  facture: any;
  onViewDetail: (f: any) => void;
  onValidate?: (f: any) => void;
  onPayment?: (f: any) => void;
  getStatusBadge: (s: string) => React.ReactNode;
  formatDate: (d: string | null) => string;
  formatPrice: (p: number) => string;
}

export function FactureCardRow({
  facture,
  onViewDetail,
  onValidate,
  onPayment,
  getStatusBadge,
  formatDate,
  formatPrice,
}: FactureCardRowProps) {
  const paye = Number(facture.montant_paye || 0);
  const total = Number(facture.total_ttc || facture.total_ht || 0);
  const reste = Math.max(0, total - paye);
  const progression = total > 0 ? Math.round((paye / total) * 100) : 0;
  const nomComplet =
    `${facture.commercial_prenom || ''} ${facture.commercial_nom || ''}`.trim() || 'N/A';

  // Style premium selon le statut
  const style =
    facture.statut === 'brouillon' ? {
      gradient: 'from-amber-50/80 via-white to-white',
      border: 'border-l-amber-500',
      badge: 'bg-amber-50 text-amber-700 border-amber-200',
      icon: 'bg-amber-100 text-amber-600',
      dot: 'bg-amber-500',
    } :
    facture.statut === 'envoye' ? {
      gradient: 'from-emerald-50/80 via-white to-white',
      border: 'border-l-emerald-500',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: 'bg-emerald-100 text-emerald-600',
      dot: 'bg-emerald-500',
    } :
    facture.statut === 'annule' ? {
      gradient: 'from-red-50/80 via-white to-white',
      border: 'border-l-red-500',
      badge: 'bg-red-50 text-red-700 border-red-200',
      icon: 'bg-red-100 text-red-600',
      dot: 'bg-red-500',
    } :
    facture.statut === 'paye' ? {
      gradient: 'from-blue-50/80 via-white to-white',
      border: 'border-l-blue-500',
      badge: 'bg-blue-50 text-blue-700 border-blue-200',
      icon: 'bg-blue-100 text-blue-600',
      dot: 'bg-blue-500',
    } : {
      gradient: 'from-gray-50 via-white to-white',
      border: 'border-l-gray-300',
      badge: 'bg-gray-50 text-gray-700 border-gray-200',
      icon: 'bg-gray-100 text-gray-600',
      dot: 'bg-gray-400',
    };

  return (
    <div
      className={`
        relative overflow-hidden rounded-xl border border-gray-200 border-l-4 ${style.border}
        bg-gradient-to-br ${style.gradient}
        shadow-sm hover:shadow-lg transition-all duration-300 group
        p-3 sm:p-4 lg:p-5
      `}
    >
      {/* Effet halo au survol */}
      <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/30 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

      <div className="relative flex flex-col xl:flex-row xl:items-center gap-4">

        {/* ═══════════ BLOC GAUCHE ═══════════ */}
        <div className="flex-1 min-w-0">
          {/* Ligne 1 : Numéro + Statut + Date */}
          <div className="flex items-center gap-2 flex-wrap mb-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className={`w-7 h-7 rounded-lg ${style.icon} flex items-center justify-center group-hover:scale-110 transition-transform duration-300`}>
                <Hash size={13} />
              </div>
              <span className="font-black text-sm sm:text-base text-gray-800 truncate">
                {facture.numero_facture}
              </span>
            </div>
            {getStatusBadge(facture.statut)}
            <span className="text-[10px] sm:text-xs text-gray-400 ml-auto xl:ml-0 flex items-center gap-1">
              <Calendar size={11} />
              {formatDate(facture.created_at)}
            </span>
          </div>

          {/* Ligne 2 : Client + Commercial + Échéance */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] sm:text-xs">
            <div className="flex items-center gap-1.5 min-w-0 px-2 py-1 rounded-md bg-white/60 border border-gray-100">
              <Building2 size={12} className="text-gray-400 flex-shrink-0" />
              <span className="text-gray-500 flex-shrink-0">Client:</span>
              <span className="font-bold text-gray-800 truncate">
                {facture.client_nom || 'N/A'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 min-w-0 px-2 py-1 rounded-md bg-white/60 border border-gray-100">
              <User size={12} className="text-gray-400 flex-shrink-0" />
              <span className="text-gray-500 flex-shrink-0">Commercial:</span>
              <span className="font-bold text-gray-800 truncate">{nomComplet}</span>
            </div>
            <div className="flex items-center gap-1.5 min-w-0 px-2 py-1 rounded-md bg-white/60 border border-gray-100">
              <Calendar size={12} className="text-gray-400 flex-shrink-0" />
              <span className="text-gray-500 flex-shrink-0">Échéance:</span>
              <span className="font-bold text-gray-800 truncate">
                {formatDate(facture.date_echeance)}
              </span>
            </div>
          </div>

          {/* Motif rejet */}
          {facture.motif_rejet && (
            <div className="mt-2 p-2 bg-red-50/80 border border-red-200 rounded-lg text-[11px] sm:text-xs text-red-600 flex items-start gap-1.5">
              <AlertCircle size={13} className="mt-0.5 flex-shrink-0" />
              <span className="min-w-0 break-words">
                <strong>Motif :</strong> {facture.motif_rejet}
              </span>
            </div>
          )}
        </div>

        {/* ═══════════ BLOC MONTANTS PREMIUM ═══════════ */}
        <div className="flex-shrink-0 w-full xl:w-[380px]">
          <div className="bg-white/90 backdrop-blur-sm border border-gray-200 rounded-xl p-3 shadow-sm">
            <div className="grid grid-cols-3 gap-2">
              {/* Total */}
              <div className="min-w-0 px-2 py-1.5 rounded-lg bg-gradient-to-br from-blue-50 to-blue-50/30 border border-blue-100">
                <p className="text-[9px] sm:text-[10px] text-blue-600 uppercase font-black tracking-wider mb-0.5">
                  Total
                </p>
                <p className="font-black text-blue-700 text-xs sm:text-sm tabular-nums truncate" title={formatPrice(total)}>
                  {formatPrice(total)}
                </p>
              </div>
              {/* Payé */}
              <div className="min-w-0 px-2 py-1.5 rounded-lg bg-gradient-to-br from-emerald-50 to-emerald-50/30 border border-emerald-100">
                <p className="text-[9px] sm:text-[10px] text-emerald-600 uppercase font-black tracking-wider mb-0.5">
                  Payé
                </p>
                <p className="font-black text-emerald-700 text-xs sm:text-sm tabular-nums truncate" title={formatPrice(paye)}>
                  {formatPrice(paye)}
                </p>
              </div>
              {/* Reste */}
              <div className={`min-w-0 px-2 py-1.5 rounded-lg bg-gradient-to-br border ${
                reste > 0
                  ? 'from-orange-50 to-orange-50/30 border-orange-100'
                  : 'from-gray-50 to-gray-50/30 border-gray-100'
              }`}>
                <p className={`text-[9px] sm:text-[10px] uppercase font-black tracking-wider mb-0.5 ${
                  reste > 0 ? 'text-orange-600' : 'text-gray-500'
                }`}>
                  Reste
                </p>
                <p className={`font-black text-xs sm:text-sm tabular-nums truncate ${
                  reste > 0 ? 'text-orange-700' : 'text-gray-500'
                }`} title={formatPrice(reste)}>
                  {formatPrice(reste)}
                </p>
              </div>
            </div>

            {/* Barre de progression premium */}
            <div className="mt-2.5">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wide flex items-center gap-1">
                  <TrendingUp size={9} />
                  Progression
                </span>
                <span className={`text-[10px] font-black tabular-nums ${
                  progression >= 100 ? 'text-emerald-600' : 'text-blue-600'
                }`}>
                  {progression}%
                </span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden shadow-inner">
                <div
                  className={`h-2 rounded-full transition-all duration-1000 ease-out relative overflow-hidden ${
                    progression >= 100
                      ? 'bg-gradient-to-r from-emerald-500 to-emerald-600'
                      : 'bg-gradient-to-r from-blue-500 to-blue-600'
                  }`}
                  style={{ width: `${Math.min(progression, 100)}%` }}
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-shine" />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ═══════════ BLOC ACTIONS PREMIUM ═══════════ */}
        <div className="flex-shrink-0 w-full xl:w-auto">
          <div className="flex items-center gap-1.5 flex-wrap xl:flex-nowrap xl:justify-end">
            {/* Détails */}
            <button
              onClick={() => onViewDetail(facture)}
              className="flex-1 xl:flex-none px-3 py-2 bg-blue-50 hover:bg-blue-100 active:bg-blue-200 text-blue-600 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 hover:scale-[1.03] active:scale-95 shadow-sm"
            >
              <Eye size={14} />
              <span className="hidden sm:inline">Détails</span>
            </button>

            {/* Valider */}
            {facture.statut === 'brouillon' && onValidate && (
              <button
                onClick={() => onValidate(facture)}
                className="flex-1 xl:flex-none px-3 py-2 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-md hover:shadow-lg hover:scale-[1.03] active:scale-95"
              >
                <Check size={14} />
                <span className="hidden sm:inline">Valider</span>
              </button>
            )}

            {/* Encaisser */}
            {(facture.statut === 'envoye' || facture.statut === 'brouillon') &&
              reste > 0 && onPayment && (
                <button
                  onClick={() => onPayment(facture)}
                  className="flex-1 xl:flex-none px-3 py-2 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-md hover:shadow-lg hover:scale-[1.03] active:scale-95"
                >
                  <CreditCard size={14} />
                  <span className="hidden sm:inline">Encaisser</span>
                </button>
              )}
          </div>
        </div>
      </div>

      {/* Animation shine */}
      <style jsx>{`
        @keyframes shine {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(200%); }
        }
        .animate-shine {
          animation: shine 2s infinite;
        }
      `}</style>
    </div>
  );
}