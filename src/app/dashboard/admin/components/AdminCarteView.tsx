'use client';

// GDP_ADMIN_SHARED_COMMERCIAL_MAP_V1

import { useState, useEffect } from 'react';
import type { ComponentProps } from 'react';
import dynamic from 'next/dynamic';

const MapComponent = dynamic(
    () => import('@/app/dashboard/commercial/components/MapComponent'),
    {
        ssr: false,
        loading: () => (
            <div className="w-full min-h-[350px] h-[75dvh] flex items-center justify-center bg-blue-950 rounded-xl">
                <div className="text-center">
                    <div className="w-12 h-12 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
                    <p className="text-white font-semibold text-sm">
                        Chargement de la carte...
                    </p>
                </div>
            </div>
        ),
    }
);

type SharedMapProps = ComponentProps<typeof MapComponent>;

const EMPTY_PANNEAUX: NonNullable<SharedMapProps['panneaux']> = [];

interface AdminCarteViewProps {
    panneaux?: unknown[];
    loading?: boolean;
    onRefresh?: () => void | Promise<void>;
}

export default function AdminCarteView({
    panneaux,
}: AdminCarteViewProps) {

    const [userLocation, setUserLocation] = useState<{
        lat: number;
        lng: number;
    } | null>(null);

    const [locationError, setLocationError] =
        useState<string | null>(null);

    useEffect(() => {

        let active = true;

        if (!navigator.geolocation) {
            return;
        }

        navigator.geolocation.getCurrentPosition(
            (position) => {

                if (!active) return;

                setUserLocation({
                    lat: position.coords.latitude,
                    lng: position.coords.longitude,
                });

                setLocationError(null);
            },
            () => {

                if (!active) return;

                setLocationError(
                    'Position actuelle indisponible'
                );
            },
            {
                enableHighAccuracy: false,
                timeout: 15000,
                maximumAge: 60000,
            }
        );

        return () => {
            active = false;
        };

    }, []);

    return (
        <div
            data-gdp-admin-shared-map="true"
            className="relative w-full min-w-0 min-h-0"
        >
            <MapComponent
                panneaux={
                    (panneaux as SharedMapProps['panneaux'])
                    ?? EMPTY_PANNEAUX
                }
                userLocation={userLocation}
                locationError={locationError}
            />
        </div>
    );
}