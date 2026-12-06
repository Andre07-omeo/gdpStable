'use client';
import { useGdpReconnect } from '@/lib/gdpV12Sync';

import { gdpPanelNetworkRead } from '@/lib/gdpPanelNetworkRead';

import { gdpSharedRead } from '@/lib/gdpLocalCache';


export const dynamic = 'force-dynamic';

// src/app/dashboard/commercial/hooks/useCommercialData.ts
import { useState, useEffect, useCallback } from 'react';
import { CommercialPanneau, CommercialPanneauxResponse } from '../types/commercial.types';

export function useCommercialData() {
  const [panneaux, setPanneaux] = useState<CommercialPanneau[]>([]);
  const [loading, setLoading] = useState(true);

  const [
    totalPanneauxEnPanne,
    setTotalPanneauxEnPanne
  ] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async (initial = false) => {
    setLoading(true);
    setError(null);
    try {
      const response = initial

        ? await gdpSharedRead('/api/commercials/panneaux')

        : await gdpPanelNetworkRead('/api/commercials/panneaux', {
            cache: 'no-store'
          });
      if (!response.ok) {
        throw new Error(`Erreur HTTP: ${response.status}`);
      }
      const data: CommercialPanneauxResponse = await response.json();
      if (data.success) {
        setPanneaux(data.data);

        const brokenCount = Number(
          (data as CommercialPanneauxResponse & {
            totalPanneauxEnPanne?: number
          }).totalPanneauxEnPanne
        );

        setTotalPanneauxEnPanne(
          Number.isSafeInteger(brokenCount) &&
          brokenCount >= 0
            ? brokenCount
            : null
        );
      } else {
        throw new Error('Erreur lors du chargement des données');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur inconnue');
      console.error('Erreur useCommercialData:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData(true);
  }, [fetchData]);

  useGdpReconnect(fetchData);

  return {
    panneaux,
    loading,
    error,
    totalPanneauxEnPanne,
    refresh: () => fetchData(false)
  };
}