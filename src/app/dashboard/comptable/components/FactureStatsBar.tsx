// src/app/dashboard/comptable/components/FactureStatsBar.tsx

'use client';

import React from 'react';
import { FileText, Clock, CheckCircle, XCircle, CreditCard, DollarSign } from 'lucide-react';

interface FactureStatsBarProps {
  stats: {
    total: number;
    en_attente: number;
    validees: number;
    rejetees: number;
    payees: number;
    total_ttc: number;
  };
  formatPrice: (p: number) => string;
}

export function FactureStatsBar({ stats, formatPrice }: FactureStatsBarProps) {
  const items = [
    {
      label: 'Total factures',
      value: String(stats.total),
      icon: <FileText size={18} />,
      color: 'text-slate-700',
      bg: 'from-slate-50 to-white',
      border: 'border-slate-200',
      accent: 'bg-slate-500',
      iconBg: 'bg-slate-100 text-slate-600',
    },
    {
      label: 'En attente',
      value: String(stats.en_attente),
      icon: <Clock size={18} />,
      color: 'text-amber-700',
      bg: 'from-amber-50 to-white',
      border: 'border-amber-200',
      accent: 'bg-amber-500',
      iconBg: 'bg-amber-100 text-amber-600',
    },
    {
      label: 'Validées',
      value: String(stats.validees),
      icon: <CheckCircle size={18} />,
      color: 'text-emerald-700',
      bg: 'from-emerald-50 to-white',
      border: 'border-emerald-200',
      accent: 'bg-emerald-500',
      iconBg: 'bg-emerald-100 text-emerald-600',
    },
    {
      label: 'Rejetées',
      value: String(stats.rejetees),
      icon: <XCircle size={18} />,
      color: 'text-red-700',
      bg: 'from-red-50 to-white',
      border: 'border-red-200',
      accent: 'bg-red-500',
      iconBg: 'bg-red-100 text-red-600',
    },
    {
      label: 'Payées',
      value: String(stats.payees),
      icon: <CreditCard size={18} />,
      color: 'text-blue-700',
      bg: 'from-blue-50 to-white',
      border: 'border-blue-200',
      accent: 'bg-blue-500',
      iconBg: 'bg-blue-100 text-blue-600',
    },
    {
      label: 'Montant total',
      value: formatPrice(stats.total_ttc),
      icon: <DollarSign size={18} />,
      color: 'text-purple-700',
      bg: 'from-purple-50 to-white',
      border: 'border-purple-200',
      accent: 'bg-purple-500',
      iconBg: 'bg-purple-100 text-purple-600',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-2 sm:gap-3">
      {items.map((it, i) => (
        <div
          key={i}
          className={`
            relative overflow-hidden rounded-xl border ${it.border}
            bg-gradient-to-br ${it.bg}
            shadow-sm hover:shadow-lg transition-all duration-300 group
            flex items-center gap-3 p-3 sm:p-4 min-w-0
          `}
        >
          {/* Barre d'accent latérale */}
          <div className={`absolute left-0 top-0 bottom-0 w-1 ${it.accent}`} />

          {/* Halo au survol */}
          <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/40 to-white/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />

          {/* Icône */}
          <div className={`relative z-10 flex-shrink-0 w-9 h-9 sm:w-10 sm:h-10 rounded-lg ${it.iconBg} flex items-center justify-center shadow-sm group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300`}>
            {it.icon}
          </div>

          {/* Texte */}
          <div className="relative z-10 flex-1 min-w-0">
            <p className="text-[9px] sm:text-[10px] text-gray-500 font-black uppercase tracking-wider truncate mb-0.5">
              {it.label}
            </p>
            <p
              className={`font-black ${it.color} text-sm sm:text-base tabular-nums truncate leading-tight`}
              title={String(it.value)}
            >
              {it.value}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}