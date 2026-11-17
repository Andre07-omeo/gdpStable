// src/app/dashboard/comptable/components/AdaptiveStatCard.tsx
'use client';

import React from 'react';

interface AdaptiveStatCardProps {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  color?: string;
  bgColor?: string;
  borderColor?: string;
  accentBar?: string;
}

export function AdaptiveStatCard({
  label,
  value,
  icon,
  color = 'text-gray-800',
  bgColor = 'bg-white',
  borderColor = 'border-gray-200',
  accentBar = 'bg-gray-400',
}: AdaptiveStatCardProps) {
  return (
    <div
      className={`
        relative overflow-hidden rounded-xl border ${borderColor} ${bgColor}
        shadow-sm hover:shadow-md transition-shadow duration-200
        flex flex-col justify-between
        min-h-[92px] p-3 sm:p-4
      `}
    >
      {/* Barre d'accent à gauche */}
      <div className={`absolute left-0 top-0 bottom-0 w-1 ${accentBar}`} />

      {/* Icône en haut à droite */}
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] sm:text-[11px] font-bold text-gray-500 uppercase tracking-wider leading-tight">
          {label}
        </p>
        {icon && (
          <div className="flex-shrink-0 opacity-80">
            {icon}
          </div>
        )}
      </div>

      {/* Valeur (tronquée si trop longue) */}
      <p
        className={`
          ${color} font-black text-lg sm:text-xl xl:text-2xl
          tabular-nums leading-tight mt-1
          truncate
        `}
        title={String(value)}
      >
        {value}
      </p>
    </div>
  );
}