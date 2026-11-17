// src/app/dashboard/comptable/page.tsx

'use client';

export const dynamic = 'force-dynamic';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileText, Clock, CheckCircle, XCircle, CreditCard, DollarSign,
  TrendingUp, TrendingDown, RefreshCw, Eye, Building2, User, BarChart3,
  Wallet, Calendar, AlertCircle, ChevronRight, Percent, ArrowRight,
  Sparkles, Zap, AlertTriangle,
} from 'lucide-react';

// ─── TYPES ──────────────────────────────────────────
interface Facture {
  id_facture: number;
  numero_facture: string;
  client_nom: string;
  commercial_nom: string;
  commercial_prenom: string;
  statut: string;
  total_ttc: number;
  total_ht: number;
  montant_paye: number;
  created_at: string;
  date_creation: string;
  date_echeance: string;
  motif_rejet?: string;
}

// ─── HOOK : COMPTEUR ANIMÉ ─────────────────────────
function useCountUp(target: number, duration = 800) {
  const [value, setValue] = useState(0);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    startRef.current = null;
    const animate = (timestamp: number) => {
      if (startRef.current === null) startRef.current = timestamp;
      const progress = Math.min((timestamp - startRef.current) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration]);

  return value;
}

// ─── BADGE DE STATUT ────────────────────────────────
function StatusBadge({ statut }: { statut: string }) {
  const n = (statut || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const s: Record<string, { c: string; l: string; d: string }> = {
    EN_ATTENTE: { c: 'bg-amber-50 text-amber-700 border-amber-200', l: 'En attente', d: 'bg-amber-500' },
    VALIDE: { c: 'bg-emerald-50 text-emerald-700 border-emerald-200', l: 'Validée', d: 'bg-emerald-500' },
    REJETEE: { c: 'bg-red-50 text-red-700 border-red-200', l: 'Rejetée', d: 'bg-red-500' },
    PAYEE: { c: 'bg-blue-50 text-blue-700 border-blue-200', l: 'Payée', d: 'bg-blue-500' },
  };
  const st = s[n] || { c: 'bg-gray-50 text-gray-700 border-gray-200', l: statut || 'Inconnu', d: 'bg-gray-400' };
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-bold border whitespace-nowrap ${st.c}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${st.d}`} />
      {st.l}
    </span>
  );
}

// ─── LIGNE DE STATISTIQUE PREMIUM ──────────────────
function StatLine({
  label,
  value,
  icon,
  valueColor = 'text-gray-800',
  iconBg = 'bg-gray-100',
  iconColor = 'text-gray-600',
  unit,
  progress,
  progressColor = 'bg-blue-500',
  subValue,
  variation,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
  valueColor?: string;
  iconBg?: string;
  iconColor?: string;
  unit?: string;
  progress?: number;
  progressColor?: string;
  subValue?: string;
  variation?: number;
}) {
  return (
    <div className="px-3 py-2.5 hover:bg-gradient-to-r hover:from-gray-50 hover:to-white transition-all rounded-lg group">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {icon && (
            <div className={`flex-shrink-0 w-7 h-7 rounded-lg ${iconBg} flex items-center justify-center group-hover:scale-110 group-hover:rotate-3 transition-transform duration-300 shadow-sm`}>
              <span className={iconColor}>{icon}</span>
            </div>
          )}
          <div className="min-w-0">
            <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 uppercase tracking-wider block truncate">
              {label}
            </span>
            {subValue && (
              <span className="text-[9px] text-gray-400 block truncate">{subValue}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="flex items-baseline gap-1">
            <span className={`font-black text-sm sm:text-base tabular-nums ${valueColor}`}>
              {value}
            </span>
            {unit && (
              <span className="text-[10px] font-bold text-gray-400 uppercase">{unit}</span>
            )}
          </div>
          {typeof variation === 'number' && (
            <span className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
              variation >= 0
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-red-50 text-red-600'
            }`}>
              {variation >= 0 ? <TrendingUp size={9} /> : <TrendingDown size={9} />}
              {Math.abs(variation).toFixed(0)}%
            </span>
          )}
        </div>
      </div>
      {typeof progress === 'number' && (
        <div className="mt-1.5 ml-9 mr-1">
          <div className="w-full bg-gray-100 rounded-full h-1 overflow-hidden">
            <div
              className={`h-1 rounded-full transition-all duration-1000 ease-out relative overflow-hidden ${progressColor}`}
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            >
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent animate-shine" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── LIGNE DE FACTURE ───────────────────────────────
function FactureRow({ facture, onView, formatPrice, formatDate }: any) {
  const paye = facture.montant_paye || 0;
  const total = facture.total_ttc || facture.total_ht || 0;
  const reste = Math.max(0, total - paye);
  const prog = total > 0 ? Math.round((paye / total) * 100) : 0;

  return (
    <div className="p-3 sm:p-4 hover:bg-gradient-to-r hover:from-blue-50/30 hover:to-transparent transition-all border-b border-gray-100 last:border-0 group">
      <div className="flex flex-col gap-2 sm:gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold text-xs sm:text-sm text-gray-800 truncate">
              {facture.numero_facture}
            </span>
            <StatusBadge statut={facture.statut} />
          </div>
          <span className="text-[10px] sm:text-xs text-gray-400 whitespace-nowrap">
            {formatDate(facture.created_at || facture.date_creation)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] sm:text-xs text-gray-600">
          <span className="flex items-center gap-1 min-w-0">
            <Building2 size={12} className="text-gray-400 flex-shrink-0" />
            <span className="truncate font-medium">{facture.client_nom || 'Client N/A'}</span>
          </span>
          <span className="text-gray-300 hidden sm:inline">|</span>
          <span className="flex items-center gap-1 min-w-0">
            <User size={12} className="text-gray-400 flex-shrink-0" />
            <span className="truncate">{facture.commercial_prenom || facture.commercial_nom || 'Commercial N/A'}</span>
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-bold text-sm sm:text-base text-blue-600 tabular-nums">
                {formatPrice(total)}
              </span>
              {paye > 0 && (
                <span className="text-[10px] sm:text-xs text-emerald-600 font-medium tabular-nums">
                  Payé: {formatPrice(paye)}
                </span>
              )}
              {reste > 0 && (
                <span className="text-[10px] sm:text-xs text-orange-500 font-medium tabular-nums">
                  Reste: {formatPrice(reste)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-1.5">
              <div className="flex-1 max-w-[120px] sm:max-w-[180px] bg-gray-200 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-1.5 rounded-full transition-all duration-700 ${
                    prog >= 100 ? 'bg-emerald-500' : 'bg-blue-500'
                  }`}
                  style={{ width: `${Math.min(prog, 100)}%` }}
                />
              </div>
              <span className="text-[9px] sm:text-[10px] font-bold text-gray-500 tabular-nums">{prog}%</span>
            </div>
          </div>

          <button
            onClick={() => onView(facture)}
            className="p-2 sm:p-2.5 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg sm:rounded-xl transition-all flex-shrink-0 group-hover:scale-110 group-hover:bg-blue-600 group-hover:text-white shadow-sm"
            title="Voir détails"
          >
            <Eye size={14} className="sm:w-4 sm:h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── MINI SPARKLINE ─────────────────────────────────
function Sparkline({ data, color = '#3b82f6' }: { data: number[]; color?: string }) {
  if (!data.length) return null;
  const max = Math.max(...data, 1);
  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * 100;
      const y = 100 - (v / max) * 100;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg viewBox="0 0 100 100" className="w-full h-8" preserveAspectRatio="none">
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <polyline
        points={`0,100 ${points} 100,100`}
        fill={color}
        fillOpacity="0.1"
        stroke="none"
      />
    </svg>
  );
}

// ─── CARTE DE GROUPE PREMIUM ────────────────────────
function StatGroup({
  title,
  subtitle,
  icon,
  iconBg,
  iconColor,
  badge,
  sparklineData,
  sparklineColor,
  children,
}: {
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  iconBg: string;
  iconColor: string;
  badge?: string;
  sparklineData?: number[];
  sparklineColor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden hover:shadow-lg transition-all duration-300 hover:border-gray-300">
      <div className="px-3 sm:px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-gray-50 via-white to-gray-50 relative overflow-hidden">
        <div className="flex items-center gap-2.5 relative z-10">
          <div className={`p-2 rounded-lg ${iconBg} shadow-sm`}>
            <span className={iconColor}>{icon}</span>
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-xs sm:text-sm font-bold text-gray-800 truncate">{title}</h2>
            {subtitle && (
              <p className="text-[10px] text-gray-400 truncate">{subtitle}</p>
            )}
          </div>
          {badge && (
            <span className="text-[9px] sm:text-[10px] font-bold text-gray-600 bg-white border border-gray-200 px-2 py-1 rounded-full whitespace-nowrap shadow-sm">
              {badge}
            </span>
          )}
        </div>
        {sparklineData && sparklineData.length > 1 && (
          <div className="mt-2 opacity-60">
            <Sparkline data={sparklineData} color={sparklineColor} />
          </div>
        )}
      </div>
      <div className="p-1.5 sm:p-2">
        {children}
      </div>
    </div>
  );
}

// ─── SKELETON ────────────────────────────────────────
function SkeletonLoader() {
  return (
    <div className="w-full space-y-4 animate-pulse">
      <div className="flex justify-between gap-3">
        <div className="space-y-2">
          <div className="h-6 w-48 bg-gray-200 rounded" />
          <div className="h-3 w-64 bg-gray-200 rounded" />
        </div>
        <div className="h-10 w-32 bg-gray-200 rounded-xl" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="h-16 bg-gray-100" />
            <div className="p-3 space-y-3">
              {[1, 2, 3, 4, 5].map((j) => (
                <div key={j} className="h-10 bg-gray-100 rounded-lg" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAGE PRINCIPALE ────────────────────────────────
export default function ComptableDashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [stats, setStats] = useState<any>({
    global: {
      total_factures: 0, en_attente: 0, validees: 0, rejetees: 0, payees: 0,
      total_ttc: 0, total_paye: 0, total_restant: 0,
    },
    mois: {
      total_factures: 0, payees: 0, validees: 0, en_attente: 0, rejetees: 0,
      total_ttc: 0, total_paye: 0, total_restant: 0,
    },
  });
  const [dernieresFactures, setDernieresFactures] = useState<Facture[]>([]);

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await fetch('/api/comptable/stats', {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();

      if (data.success) {
        setStats({
          global: data.data.global,
          mois: data.data.mois,
        });
        setDernieresFactures(data.data.dernieresFactures || []);
      }
    } catch (e) {
      console.error('❌ Erreur fetch dashboard:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const h = () => fetchData(true);
    window.addEventListener('comptable-refresh', h);
    return () => window.removeEventListener('comptable-refresh', h);
  }, [fetchData]);

  const formatPrice = (p: number) => {
  if (p === null || p === undefined || isNaN(Number(p))) return '0';
  return Math.round(Number(p)).toLocaleString('fr-FR');
};

  const formatNumber = (n: number) => (n || 0).toLocaleString('fr-FR');

  const formatDate = (d: string) => {
    try {
      return new Date(d).toLocaleDateString('fr-FR', {
        day: '2-digit', month: 'short', year: 'numeric',
      });
    } catch {
      return d;
    }
  };

  // Compteur animé pour le total TTC
  const animatedTotal = useCountUp(stats.global.total_ttc || 0, 1200);

  if (loading) {
    return <SkeletonLoader />;
  }

  const g = stats.global;
  const m = stats.mois;
  const taux = g.total_ttc > 0 ? Math.round((g.total_paye / g.total_ttc) * 100) : 0;
  const tauxMois = m.total_ttc > 0 ? Math.round((m.total_paye / m.total_ttc) * 100) : 0;

  // Données sparkline factices (à remplacer par vraies données si dispo)
  const sparkGlobal = [g.en_attente, g.validees, g.payees, g.rejetees, g.total_factures];
  const sparkMois = [m.en_attente, m.validees, m.payees, m.total_factures];
  const sparkFin = [g.total_ttc * 0.2, g.total_paye * 0.5, g.total_paye, g.total_ttc];

  // Alertes
  const alertes: { type: 'warning' | 'danger'; text: string }[] = [];
  if (g.en_attente > 0) {
    alertes.push({ type: 'warning', text: `${g.en_attente} facture(s) en attente de validation` });
  }
  if (g.rejetees > 0) {
    alertes.push({ type: 'danger', text: `${g.rejetees} facture(s) rejetée(s) à traiter` });
  }
  if (g.total_restant > 0) {
    alertes.push({ type: 'warning', text: `${formatPrice(g.total_restant)}$ restant à encaisser` });
  }

  return (
    <div className="w-full space-y-4 sm:space-y-5 animate-fadeIn">

      {/* TITRE PREMIUM */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl lg:text-2xl font-black text-gray-800 flex items-center gap-2">
            <Sparkles size={20} className="text-amber-500" />
            Tableau de bord
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            Vue d'ensemble de la comptabilité • <span className="font-bold text-blue-600">USD</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-lg">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wide">Live</span>
          </div>
          <button
            onClick={() => fetchData(true)}
            disabled={refreshing}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white rounded-xl text-xs sm:text-sm font-bold transition-all disabled:opacity-50 shadow-md hover:shadow-lg active:scale-95"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            <span>Rafraîchir</span>
          </button>
        </div>
      </div>

      {/* ALERTES */}
      {alertes.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {alertes.map((a, i) => (
            <div
              key={i}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[11px] sm:text-xs font-semibold ${
                a.type === 'danger'
                  ? 'bg-red-50 border-red-200 text-red-700'
                  : 'bg-amber-50 border-amber-200 text-amber-700'
              }`}
            >
              {a.type === 'danger' ? (
                <AlertCircle size={14} className="flex-shrink-0" />
              ) : (
                <AlertTriangle size={14} className="flex-shrink-0" />
              )}
              <span>{a.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* GRILLE 3 GROUPES */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">

        {/* GROUPE 1 */}
        <StatGroup
          title="Statistiques globales"
          subtitle="Toutes périodes confondues"
          icon={<BarChart3 size={16} />}
          iconBg="bg-blue-100"
          iconColor="text-blue-600"
          badge={`${formatNumber(g.total_factures)} factures`}
          sparklineData={sparkGlobal}
          sparklineColor="#3b82f6"
        >
          <div className="divide-y divide-gray-100">
            <StatLine
              label="En attente"
              value={formatNumber(g.en_attente)}
              icon={<Clock size={14} />}
              iconBg="bg-amber-100"
              iconColor="text-amber-600"
              valueColor="text-amber-600"
            />
            <StatLine
              label="Validées"
              value={formatNumber(g.validees)}
              icon={<CheckCircle size={14} />}
              iconBg="bg-emerald-100"
              iconColor="text-emerald-600"
              valueColor="text-emerald-600"
            />
            <StatLine
              label="Rejetées"
              value={formatNumber(g.rejetees)}
              icon={<XCircle size={14} />}
              iconBg="bg-red-100"
              iconColor="text-red-600"
              valueColor="text-red-600"
            />
            <StatLine
              label="Payées"
              value={formatNumber(g.payees)}
              icon={<CreditCard size={14} />}
              iconBg="bg-blue-100"
              iconColor="text-blue-600"
              valueColor="text-blue-600"
            />
            <StatLine
              label="Total TTC"
              value={formatPrice(animatedTotal)}
              unit="$"
              icon={<DollarSign size={14} />}
              iconBg="bg-purple-100"
              iconColor="text-purple-600"
              valueColor="text-purple-600"
            />
          </div>
        </StatGroup>

        {/* GROUPE 2 */}
        <StatGroup
          title="Mois en cours"
          subtitle={new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
          icon={<Calendar size={16} />}
          iconBg="bg-purple-100"
          iconColor="text-purple-600"
          badge={`${tauxMois}% encaissé`}
          sparklineData={sparkMois}
          sparklineColor="#a855f7"
        >
          <div className="divide-y divide-gray-100">
            <StatLine
              label="Factures créées"
              value={formatNumber(m.total_factures)}
              icon={<FileText size={14} />}
              iconBg="bg-purple-100"
              iconColor="text-purple-600"
              valueColor="text-purple-600"
            />
            <StatLine
              label="Total TTC"
              value={formatPrice(m.total_ttc)}
              unit="$"
              icon={<TrendingUp size={14} />}
              iconBg="bg-indigo-100"
              iconColor="text-indigo-600"
              valueColor="text-indigo-600"
            />
            <StatLine
              label="Encaissé"
              value={formatPrice(m.total_paye)}
              unit="$"
              icon={<CheckCircle size={14} />}
              iconBg="bg-emerald-100"
              iconColor="text-emerald-600"
              valueColor="text-emerald-600"
            />
            <StatLine
              label="Validées"
              value={formatNumber(m.validees)}
              icon={<CheckCircle size={14} />}
              iconBg="bg-emerald-100"
              iconColor="text-emerald-600"
              valueColor="text-emerald-600"
            />
            <StatLine
              label="Payées"
              value={formatNumber(m.payees)}
              icon={<CreditCard size={14} />}
              iconBg="bg-blue-100"
              iconColor="text-blue-600"
              valueColor="text-blue-600"
            />
          </div>
        </StatGroup>

        {/* GROUPE 3 */}
        <StatGroup
          title="Synthèse financière"
          subtitle="Encaissement global"
          icon={<Wallet size={16} />}
          iconBg="bg-orange-100"
          iconColor="text-orange-600"
          badge={`${taux}%`}
          sparklineData={sparkFin}
          sparklineColor="#f97316"
        >
          <div className="divide-y divide-gray-100">
            <StatLine
              label="Total TTC"
              value={formatPrice(g.total_ttc)}
              unit="$"
              icon={<DollarSign size={14} />}
              iconBg="bg-purple-100"
              iconColor="text-purple-600"
              valueColor="text-purple-600"
            />
            <StatLine
              label="Total encaissé"
              value={formatPrice(g.total_paye)}
              unit="$"
              icon={<TrendingUp size={14} />}
              iconBg="bg-emerald-100"
              iconColor="text-emerald-600"
              valueColor="text-emerald-600"
              progress={taux}
              progressColor="bg-emerald-500"
            />
            <StatLine
              label="Reste à encaisser"
              value={formatPrice(g.total_restant)}
              unit="$"
              icon={<AlertCircle size={14} />}
              iconBg="bg-orange-100"
              iconColor="text-orange-600"
              valueColor="text-orange-600"
              progress={100 - taux}
              progressColor="bg-orange-400"
            />
            <StatLine
              label="Taux d'encaissement"
              value={`${taux}`}
              unit="%"
              icon={<Percent size={14} />}
              iconBg="bg-blue-100"
              iconColor="text-blue-600"
              valueColor="text-blue-600"
              progress={taux}
              progressColor="bg-blue-500"
            />
          </div>

          {/* Barre globale premium */}
          <div className="mt-2 px-3 pb-2">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wide flex items-center gap-1">
                <Zap size={10} className="text-amber-500" />
                Progression
              </span>
              <span className="text-[10px] font-black text-blue-600 tabular-nums">{taux}%</span>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden shadow-inner">
              <div
                className="bg-gradient-to-r from-blue-500 via-emerald-500 to-emerald-600 h-2.5 rounded-full transition-all duration-1000 ease-out relative overflow-hidden"
                style={{ width: `${Math.min(100, taux)}%` }}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent animate-shine" />
              </div>
            </div>
            <div className="flex items-center justify-between mt-1.5 text-[9px] text-gray-400">
              <span className="truncate">
                <span className="font-bold text-emerald-600 tabular-nums">{formatPrice(g.total_paye)}$</span> encaissé
              </span>
              <span className="truncate">
                sur <span className="font-bold text-purple-600 tabular-nums">{formatPrice(g.total_ttc)}$</span>
              </span>
            </div>
          </div>
        </StatGroup>
      </div>

      {/* DERNIÈRES FACTURES */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-3 sm:p-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-gradient-to-r from-gray-50 to-white">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-blue-100 rounded-lg">
              <Clock size={16} className="text-blue-600" />
            </div>
            <div>
              <h3 className="font-bold text-gray-800 text-sm sm:text-base">
                Dernières factures
              </h3>
              <p className="text-[10px] sm:text-xs text-gray-400">
                Les 5 factures les plus récentes
              </p>
            </div>
          </div>
          <button
            onClick={() => router.push('/dashboard/comptable/factures')}
            className="group text-xs sm:text-sm text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1 transition-colors self-end sm:self-auto"
          >
            Voir tout
            <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>

        <div>
          {dernieresFactures.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 sm:py-16 px-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gray-100 flex items-center justify-center mb-4 text-gray-400">
                <FileText size={28} />
              </div>
              <p className="text-sm sm:text-base text-gray-500 text-center font-medium">
                Aucune facture récente
              </p>
            </div>
          ) : (
            dernieresFactures.map((facture) => (
              <FactureRow
                key={facture.id_facture}
                facture={facture}
                onView={() => router.push('/dashboard/comptable/factures')}
                formatPrice={(p: number) => `${formatPrice(p)} $`}
                formatDate={formatDate}
              />
            ))
          )}
        </div>
      </div>

      <style jsx global>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes shine {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(200%); }
        }
        .animate-fadeIn { animation: fadeIn 0.4s ease-out; }
        .animate-shine { animation: shine 2s infinite; }
      `}</style>
    </div>
  );
}