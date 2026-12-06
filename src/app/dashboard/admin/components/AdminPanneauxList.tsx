'use client';

export const dynamic = 'force-dynamic';

// src/app/dashboard/admin/components/AdminPanneauxList.tsx
import React, { useState } from 'react';
import {
    useEffect as gdpViewEffect,
    useState as gdpViewState,
    useRef as gdpViewRef
} from 'react';

import {
    LayoutGrid as GdpGridIcon,
    List as GdpListIcon
} from 'lucide-react';

import { useState as gdpAdminUseState, Fragment as GdpAdminFragment } from 'react';

import {
  MapPin, Edit2, Trash2, Search, Plus,
  Loader2, AlertTriangle, Layers, Eye, Ruler,
} from 'lucide-react';

// ✅ Type Panneau basé sur ta structure MySQL réelle
export interface Panneau {
  id_panneau: number;
  nom: string;
  adresse: string;
  latitude: number;
  longitude: number;
  etat: string;
  commune: string;
  province: string;
  ville: string;
  nbFaces?: number;
  faces?: any[];
  nbReservations?: number;
  // ✅ Dimensions (adapte selon tes colonnes réelles)
  largeur?: number | null;   // en mètres
  hauteur?: number | null;   // en mètres
  dimension?: string | null; // ex: "6x3" ou "6m x 3m"
  format?: string | null;    // ex: "4x3", "8x4"
  surface?: number | null;   // en m²
}

interface AdminPanneauxListProps {

  onCreate?: () => void;
  panneaux: Panneau[];
  onRefresh: () => void;
  onEdit?: (panneau: Panneau) => void;
  onView?: (panneau: Panneau) => void;
}


// GDP_ADMIN_TRONCONS_V1
const gdpAdminGetTroncon = (panneau: any): string => {
    // GDP_TRONCON_FIX_V2
    const officialTronconV2 =
        typeof panneau?.troncon_nom === 'string'
            ? panneau.troncon_nom
                .normalize('NFC')
                .trim()
                .replace(/\s+/g, ' ')
            : '';

    if (officialTronconV2) {
        return officialTronconV2;
    }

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

function gdpAdminGroupPanels<T>(
    panneaux: T[]
): Array<[string, T[]]> {

    const groups = new Map<string, T[]>();

    for (const panneau of panneaux) {

        const troncon = String(

            gdpAdminGetTroncon(panneau) ||

            'Troncon non renseigne'

        ).trim();

        if (!groups.has(troncon)) {

            groups.set(troncon, []);
        }

        groups.get(troncon)!.push(panneau);
        groups.get(troncon)!.sort((a, b) => {

            const pa = a as any;
            const pb = b as any;

            return String(pa.nom || '').localeCompare(
                String(pb.nom || ''),
                'fr',
                {
                    sensitivity: 'base',
                    numeric: true,
                }
            ) || (
                Number(pa.id_panneau || 0) -
                Number(pb.id_panneau || 0)
            );
        });

    }

    return Array.from(groups.entries())
        .sort((a, b) =>

            a[0].localeCompare(
                b[0],
                'fr',
                { sensitivity: 'base' }
            )
        );
}



// GDP_ADMIN_PANEL_DIMENSIONS_V3

function gdpNumber(value: unknown): number {

    const number = Number(
        String(value ?? '').replace(',', '.')
    );

    return Number.isFinite(number) && number > 0
        ? number
        : 0;
}

function gdpFaceDimension(face: any): string {

    const largeur = gdpNumber(face.largeur_cm);

    const hauteur = gdpNumber(face.hauteur_cm);

    if (!largeur || !hauteur) return '';

    return (hauteur / 100) +
        ' × ' +
        (largeur / 100) +
        ' m';
}

function gdpPanelDimension(p: Panneau): string {

    const raw = String(p.dimension || '').trim();

    if (raw && !/^(null|undefined|n\/a|-)$/i.test(raw)) {

        return raw.replace(
            /\s*[xX×*]\s*/g,
            ' × '
        );
    }

    const dimensions = Array.from(
        new Set(
            (p.faces || [])
                .map(gdpFaceDimension)
                .filter(Boolean)
        )
    );

    return dimensions.length
        ? dimensions.join(' / ')
        : 'Non renseignee';
}

function gdpFaceType(face: any): string {

    const raw = String(
        face.type_face_libelle ||
        face.type_face ||
        ''
    ).trim().toUpperCase();

    if (/TRIV|TRI.?VISION/.test(raw)) {
        return 'TRIV';
    }

    if (/\bLED\b/.test(raw)) {
        return 'LED';
    }

    if (/FIXE|FIXED/.test(raw)) {
        return 'FIXE';
    }

    return raw || 'NON RENSEIGNE';
}

function GdpAdminFaceTypes({
    panneau
}: {
    panneau: Panneau
}) {

    const types = new Map<string, number>();

    for (const face of panneau.faces || []) {

        const type = gdpFaceType(face);

        types.set(type, (types.get(type) || 0) + 1);
    }

    if (!types.size) {

        return (
            <span className="text-gray-400 text-[10px]">
                Type non renseigne
            </span>
        );
    }

    return (

        <span className="inline-flex items-center gap-1 whitespace-nowrap">

            {Array.from(types.entries()).map(
                ([type, count]) => (

                    <span
                        key={type}
                        title={count + ' face(s) de type ' + type}
                        className={
                            'px-1.5 py-0.5 rounded border font-bold text-[10px] whitespace-nowrap ' +
                            (
                                type === 'TRIV'
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : type === 'LED'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-slate-100 text-slate-700 border-slate-200'
                            )
                        }
                    >
                        {type} {count}
                    </span>
                )
            )}

        </span>
    );
}

export function AdminPanneauxList({

  onCreate,
  panneaux,
  onRefresh,
  onEdit,
  onView,
}: AdminPanneauxListProps) {
    // GDP_ADMIN_PANNEAUX_VIEW_V2

    const [gdpViewMode, setGdpViewMode] =
        gdpViewState<'list' | 'grid'>('list');

    const gdpPanelRoot =
        gdpViewRef<HTMLDivElement>(null);

    gdpViewEffect(() => {

        try {
            const saved = localStorage.getItem(
                'GDP_ADMIN_PANEL_VIEW_V2'
            );

            if (saved === 'grid' || saved === 'list') {
                setGdpViewMode(saved);
            }

        } catch {}

    }, []);

    const gdpChangeView = (mode: 'list' | 'grid') => {

        setGdpViewMode(mode);

        try {
            localStorage.setItem(
                'GDP_ADMIN_PANEL_VIEW_V2',
                mode
            );
        } catch {}
    };

    gdpViewEffect(() => {

        const element = gdpPanelRoot.current;

        if (!element) return;

        let frame = 0;

        const resize = () => {

            cancelAnimationFrame(frame);

            frame = requestAnimationFrame(() => {

                const top =
                    element.getBoundingClientRect().top;

                const viewport =
                    window.visualViewport?.height ||
                    window.innerHeight;

                element.style.height =
                    Math.max(120, viewport - top - 10) +
                    'px';
            });
        };

        resize();

        window.addEventListener('resize', resize);

        window.visualViewport?.addEventListener(
            'resize',
            resize
        );

        const observer =
            typeof ResizeObserver !== 'undefined'
                ? new ResizeObserver(resize)
                : null;

        if (element.parentElement) {
            observer?.observe(element.parentElement);
        }

        return () => {

            cancelAnimationFrame(frame);

            observer?.disconnect();

            window.removeEventListener(
                'resize',
                resize
            );

            window.visualViewport?.removeEventListener(
                'resize',
                resize
            );
        };

    }, []);

    const [gdpClosedGroups, setGdpClosedGroups] =
        gdpAdminUseState<Set<string>>(new Set());

    const gdpToggleGroup = (name: string) => {

        setGdpClosedGroups(previous => {

            const next = new Set(previous);

            if (next.has(name)) {
                next.delete(name);
            } else {
                next.add(name);
            }

            return next;
        });
    };

  const [searchTerm, setSearchTerm] = useState('');

  const [gdpExpandedPanels, setGdpExpandedPanels] =
      useState<Set<number>>(new Set());

  const gdpToggleFaces = (id: number) => {

      setGdpExpandedPanels(previous => {

          const next = new Set(previous);

          if (next.has(id)) next.delete(id);
          else next.add(id);

          return next;
      });
  };
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const filteredPanneaux = panneaux.filter((p) =>
    p.nom?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.adresse?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.commune?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    p.ville?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleDelete = async (p: Panneau) => {
    const nbFaces = p.nbFaces ?? p.faces?.length ?? 0;
    const nbResa = p.nbReservations ?? 0;

    let message = `Voulez-vous vraiment supprimer le panneau « ${p.nom || 'Sans nom'} » ?`;
    if (nbFaces > 0 || nbResa > 0) {
      message += `\n\n⚠️ ATTENTION : Cette action supprimera aussi :`;
      if (nbFaces > 0) message += `\n• ${nbFaces} face(s) liée(s)`;
      if (nbResa > 0) message += `\n• ${nbResa} réservation(s) associée(s)`;
      message += `\n\nCette opération est IRRÉVERSIBLE.`;
    }
    if (!confirm(message)) return;

    setDeletingId(p.id_panneau);
    try {
      const res = await fetch(`/api/admin/panneaux/${p.id_panneau}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const details = data.deleted
          ? `\n(${data.deleted.faces || 0} face(s), ${data.deleted.reservations || 0} réservation(s) supprimée(s))`
          : '';
        alert(`Panneau supprimé avec succès${details}`);
        onRefresh();
      } else {
        const error = await res.json().catch(() => ({}));
        alert('Erreur : ' + (error.error || `Code ${res.status}`));
      }
    } catch (error) {
      console.error('Erreur:', error);
      alert('Erreur réseau lors de la suppression');
    } finally {
      setDeletingId(null);
    }
  };

  const getStatusConfig = (etat?: string) => {
    const normalized = (etat || 'actif').toLowerCase().replace(/[\s_-]/g, '');
    switch (normalized) {
      case 'actif':
        return { label: 'Actif', cls: 'bg-emerald-100 text-emerald-700 border-emerald-200' };
      case 'enmaintenance':
      case 'maintenance':
        return { label: 'Maintenance', cls: 'bg-amber-100 text-amber-700 border-amber-200' };
      case 'inactif':
        return { label: 'Inactif', cls: 'bg-gray-100 text-gray-600 border-gray-200' };
      case 'horsservice':
        return { label: 'Hors service', cls: 'bg-red-100 text-red-700 border-red-200' };
      case 'reserve':
        return { label: 'Réservé', cls: 'bg-blue-100 text-blue-700 border-blue-200' };
      default:
        return { label: etat || 'Inconnu', cls: 'bg-gray-100 text-gray-600 border-gray-200' };
    }
  };

  // ✅ Dimensions : gère plusieurs formats possibles
  const formatDimensions = (p: Panneau): { label: string; surface?: string } => {
    // 1) largeur + hauteur en mètres
    if (p.largeur && p.hauteur) {
      const l = Number(p.largeur);
      const h = Number(p.hauteur);
      return {
        label: `${l} × ${h} m`,
        surface: p.surface ? `${p.surface} m²` : `${(l * h).toFixed(1)} m²`,
      };
    }
    // 2) champ dimension libre (ex: "6x3" ou "6m x 3m")
    if (p.dimension) {
      return { label: p.dimension };
    }
    // 3) champ format (ex: "4x3")
    if (p.format) {
      const match = p.format.match(/^(\d+)\s*[x×]\s*(\d+)$/i);
      if (match) {
        const l = Number(match[1]);
        const h = Number(match[2]);
        return {
          label: `${l} × ${h} m`,
          surface: `${(l * h).toFixed(1)} m²`,
        };
      }
      return { label: p.format };
    }
    // 4) surface seule
    if (p.surface) {
      return { label: `${p.surface} m²` };
    }
    return { label: '' };
  };

  return (
    <div
        ref={gdpPanelRoot}
        data-gdp-admin-panel-root="true"
        data-gdp-panel-view={gdpViewMode}
>
      {/* ── En-tête ── */}
      <div className="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Panneaux publicitaires</h2>
          <p className="text-sm text-gray-500">
            Gestion des supports d'affichage — {filteredPanneaux.length} panneau{filteredPanneaux.length > 1 ? 'x' : ''}
          </p>
        </div>
        <div data-gdp-panel-toolbar="true" className="flex gap-3">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Rechercher par nom, adresse, ville..."
              className="pl-9 pr-4 py-2 bg-white rounded-lg border border-gray-200 text-sm outline-none focus:ring-2 focus:ring-blue-500 w-72"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button disabled={!onCreate} aria-label="Enregistrer un nouveau panneau" title="Enregistrer un nouveau panneau" type="button" onClick={onCreate} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 transition flex items-center gap-2 whitespace-nowrap">
            <Plus size={16} />
            Nouveau
          </button>
        
<div className="gdp-panel-view-switch"
     role="group"
     aria-label="Disposition des panneaux">

    <button
        type="button"
        title="Affichage en liste"
        aria-label="Affichage en liste"
        aria-pressed={gdpViewMode === 'list'}
        onClick={() => gdpChangeView('list')}
        className={
            gdpViewMode === 'list'
                ? 'gdp-view-active'
                : ''
        }
    >
        <GdpListIcon size={17} />
        <span>Liste</span>
    </button>

    <button
        type="button"
        title="Affichage en grille"
        aria-label="Affichage en grille"
        aria-pressed={gdpViewMode === 'grid'}
        onClick={() => gdpChangeView('grid')}
        className={
            gdpViewMode === 'grid'
                ? 'gdp-view-active'
                : ''
        }
    >
        <GdpGridIcon size={17} />
        <span>Grille</span>
    </button>

</div>
</div>
      </div>

      {/* ── Tableau ── */}
      <div data-gdp-panel-scroll="true" className="bg-white rounded-xl border border-gray-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full">
            
<thead className="bg-gray-50 border-b border-gray-200">

    <tr>

        <th className="text-left">
            Panneau / Dimensions / Faces / Types
        </th>

        <th className="text-center">
            Etat
        </th>

        <th className="text-center">
            Actions
        </th>

    </tr>

</thead>

            <tbody className="divide-y divide-gray-100">
              {filteredPanneaux.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <MapPin size={40} className="text-gray-300 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">
                      {searchTerm ? 'Aucun panneau ne correspond à votre recherche' : 'Aucun panneau enregistré'}
                    </p>
                  </td>
                </tr>
              ) : (
                
gdpAdminGroupPanels(filteredPanneaux)
.map(([troncon, group]) => (

    <GdpAdminFragment key={troncon}>

        <tr data-gdp-troncon-row="true" className="bg-amber-100 border-y border-amber-300">

            <td colSpan={7} className="p-0">

                <button
                    type="button"
                    aria-expanded={!gdpClosedGroups.has(troncon)}
                    onClick={() => gdpToggleGroup(troncon)}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-amber-900 font-bold text-xs sm:text-sm"
                >

                    <span
                        aria-hidden="true"
                        className="shrink-0 text-blue-600"
                    >
                        {gdpClosedGroups.has(troncon)
                            ? '▶'
                            : '▼'}
                    </span>

                    <span className="min-w-0 flex-1 break-words">
                        {troncon}
                    </span>

                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 text-xs">
                        {group.length} panneaux
                    </span>

                </button>

            </td>

        </tr>

        {!gdpClosedGroups.has(troncon) &&
            group.map((p) => {
                  const status = getStatusConfig(p.etat);
                  const nbFaces = p.nbFaces ?? p.faces?.length ?? 0;
                  const dims = formatDimensions(p);
                  const isDeleting = deletingId === p.id_panneau;

                  return (
                    
<GdpAdminFragment key={p.id_panneau}>

    <tr
        data-gdp-panel-row="true"
        className={
            'hover:bg-blue-50/30 transition-colors ' +
            (isDeleting ? 'opacity-50' : '')
        }
    >

        <td data-gdp-panel-main="true">

            <div className="gdp-admin-panel-line">

                <button
                    type="button"
                    onClick={() => gdpToggleFaces(p.id_panneau)}
                    aria-expanded={gdpExpandedPanels.has(p.id_panneau)}
                    title={p.nom}
                    className="gdp-admin-panel-name"
                >

                    <span className="shrink-0 text-blue-600">
                        {gdpExpandedPanels.has(p.id_panneau)
                            ? '▼'
                            : '▶'}
                    </span>

                    <span className="truncate font-semibold">
                        {p.nom || 'Sans nom'}
                    </span>

                </button>

                <span
                    className="gdp-admin-panel-dimension"
                    title={gdpPanelDimension(p)}
                >
                    <Ruler size={13} />
                    {gdpPanelDimension(p)}
                </span>

                <span
                    className="gdp-admin-panel-face-count"
                    title={nbFaces + ' faces'}
                >
                    <Layers size={13} />
                    {nbFaces}
                </span>

                <GdpAdminFaceTypes panneau={p} />

            </div>

        </td>

        <td data-gdp-panel-state="true">

            <span className={
                'inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ' +
                status.cls
            }>

                {status.label}

            </span>

        </td>

        <td data-gdp-cell="6" data-gdp-label="Actions" className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          {onView && (
                            <button
                              onClick={() => onView(p)}
                              disabled={isDeleting}
                              className="p-1.5 rounded-lg bg-gray-50 text-gray-600 hover:bg-gray-100 transition disabled:opacity-50"
                              title="Voir les détails"
                            >
                              <Eye size={14} />
                            </button>
                          )}
                          <button
                            onClick={() => onEdit?.(p)}
                            disabled={isDeleting || !onEdit}
                            className="p-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 transition disabled:opacity-40 disabled:cursor-not-allowed"
                            title={onEdit ? 'Modifier' : 'Fonction non disponible'}
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            onClick={() => handleDelete(p)}
                            disabled={isDeleting}
                            className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition disabled:opacity-50 disabled:cursor-not-allowed"
                            title="Supprimer (faces et réservations liées seront aussi supprimées)"
                          >
                            {isDeleting ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                          </button>
                        </div>
                      </td>

    </tr>

    {gdpExpandedPanels.has(p.id_panneau) && (

        <tr data-gdp-panel-details="true">

            <td colSpan={3}>

                <div className="gdp-admin-faces-grid">

                    {(p.faces || []).length === 0 && (

                        <p className="text-xs text-gray-500">
                            Aucune face enregistree.
                        </p>
                    )}

                    {(p.faces || []).map((face, index) => {

                        const broken =
                            face.a_probleme === true ||
                            Number(face.a_probleme) === 1;

                        const active =
                            face.est_active === true ||
                            Number(face.est_active) === 1;

                        return (

                            <div
                                key={face.id_face || index}
                                className={
                                    'rounded-lg border p-2 min-w-0 ' +
                                    (
                                        broken
                                            ? 'bg-red-50 border-red-200'
                                            : 'bg-white border-gray-200'
                                    )
                                }
                            >

                                <div className="flex items-center justify-between gap-2">

                                    <span className="text-xs font-bold text-gray-800">
                                        Face {index + 1}
                                    </span>

                                    <span className="text-[10px] font-semibold">
                                        {gdpFaceType(face)}
                                    </span>

                                </div>

                                <div className="flex items-center gap-1 text-xs text-indigo-700 mt-1">
                                    <Ruler size={12} />
                                    {gdpFaceDimension(face) || 'Non renseignee'}
                                </div>

                                <p className="text-[11px] text-gray-600 mt-1 break-words">
                                    {face.orientation || 'Orientation non renseignee'}
                                </p>

                                <p className={
                                    'text-[11px] font-semibold mt-1 ' +
                                    (
                                        broken
                                            ? 'text-red-700'
                                            : active
                                                ? 'text-emerald-700'
                                                : 'text-gray-500'
                                    )
                                }>
                                    {broken
                                        ? 'En panne'
                                        : active
                                            ? 'Active'
                                            : 'Inactive'}
                                </p>

                                {broken && face.raison_probleme && (

                                    <p className="text-xs text-red-700 break-words mt-1">
                                        {face.raison_probleme}
                                    </p>
                                )}

                            </div>
                        );
                    })}

                </div>

            </td>

        </tr>
    )}

</GdpAdminFragment>

                  );
                })
        }

    </GdpAdminFragment>

))

              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Note informative sur le cascade */}
      <div className="mt-4 flex items-start gap-2 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg">
        <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-amber-800">
          La suppression d'un panneau entraîne automatiquement la suppression de ses <strong>faces</strong> et des <strong>réservations</strong> qui y sont liées.
        </p>
      </div>
    
<style>{`
[data-gdp-admin-panel-root] {
    display: flex !important;
    flex-direction: column !important;
    width: 100% !important;
    min-width: 0 !important;
    min-height: 0 !important;
    overflow: hidden !important;
    box-sizing: border-box;
    gap: 6px !important;
}

[data-gdp-admin-panel-root] > * {
    flex-shrink: 0;
}

[data-gdp-admin-panel-root] > [data-gdp-panel-scroll] {
    flex: 1 1 0 !important;
}

[data-gdp-admin-panel-root] [data-gdp-panel-scroll] {
    min-height: 0 !important;
    min-width: 0 !important;
    overflow: auto !important;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: #94a3b8 transparent;
    flex: 1 1 0 !important;
    border-radius: 9px;
}

[data-gdp-admin-panel-root] [data-gdp-panel-toolbar] {
    display: flex !important;
    align-items: center !important;
    flex-wrap: nowrap !important;
    gap: 6px !important;
    margin-bottom: 4px !important;
    min-width: 0;
}

[data-gdp-admin-panel-root] h2 {
    font-size: clamp(14px, 1.4vw, 20px);
    margin-bottom: 2px !important;
}

[data-gdp-panel-toolbar] input {
    height: 34px !important;
    min-width: 0 !important;
    font-size: 12px !important;
}

.gdp-panel-view-switch {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    gap: 2px;
    padding: 3px;
    background: #f1f5f9;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
}

.gdp-panel-view-switch button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 32px;
    min-width: 32px;
    padding: 0 8px;
    font-size: 12px;
    color: #475569;
    border-radius: 6px;
    transition: background-color .15s;
}

.gdp-panel-view-switch button.gdp-view-active {
    color: white;
    background: #2563eb;
}

[data-gdp-panel-view="list"] table {
    width: 100% !important;
    min-width: 780px;
    border-collapse: separate;
    border-spacing: 0;
}

[data-gdp-panel-view="list"] thead {
    position: sticky;
    top: 0;
    z-index: 20;
    background: #f8fafc;
}

[data-gdp-panel-view="list"] th {
    background: #f8fafc;
    padding: 8px !important;
    font-size: 11px !important;
    white-space: nowrap;
}

[data-gdp-panel-view="list"] [data-gdp-panel-row] td {
    padding: 6px 8px !important;
    font-size: 12px;
    vertical-align: middle;
}

[data-gdp-panel-view="list"] [data-gdp-cell="2"] {
    max-width: 240px;
    overflow-wrap: anywhere;
}

[data-gdp-panel-view="list"] [data-gdp-troncon-row] {
    background: #eff6ff !important;
}

[data-gdp-panel-view="grid"] table {
    display: block !important;
    width: 100% !important;
    min-width: 0 !important;
}

[data-gdp-panel-view="grid"] thead {
    display: none !important;
}

[data-gdp-panel-view="grid"] tbody {
    display: grid !important;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    padding: 5px;
}

[data-gdp-panel-view="grid"] [data-gdp-troncon-row] {
    display: block !important;
    grid-column: 1 / -1 !important;
    width: 100%;
    margin-top: 5px;
    border-radius: 7px;
    background: #eff6ff !important;
}

[data-gdp-panel-view="grid"] [data-gdp-troncon-row] td {
    display: block !important;
    width: 100% !important;
}

[data-gdp-panel-view="grid"] [data-gdp-panel-row] {
    display: flex !important;
    flex-direction: column !important;
    min-width: 0;
    padding: 10px;
    gap: 5px;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    box-shadow: 0 1px 3px #0f172a0b;
}

[data-gdp-panel-view="grid"] [data-gdp-panel-row] td {
    display: flex !important;
    align-items: center;
    gap: 6px;
    padding: 2px 0 !important;
    width: 100% !important;
    min-width: 0;
    font-size: 12px;
    text-align: left !important;
    white-space: normal !important;
    overflow-wrap: anywhere;
    border: 0 !important;
}

[data-gdp-panel-view="grid"] [data-gdp-cell="0"] {
    order: 0;
    color: #64748b;
    font-size: 10px !important;
}

[data-gdp-panel-view="grid"] [data-gdp-cell="1"] {
    order: 1;
    font-weight: 700;
    line-height: 1.35;
    color: #0f172a;
}

[data-gdp-panel-view="grid"] [data-gdp-cell="2"] {
    order: 2;
    color: #64748b;
    font-size: 11px !important;
}

[data-gdp-panel-view="grid"] [data-gdp-cell="3"] {
    order: 3;
}

[data-gdp-panel-view="grid"] [data-gdp-cell="4"] {
    order: 4;
}

[data-gdp-panel-view="grid"] [data-gdp-cell="5"] {
    order: 5;
}

[data-gdp-panel-view="grid"] [data-gdp-cell="6"] {
    order: 6;
    margin-top: auto;
    padding-top: 8px !important;
    justify-content: flex-end;
    border-top: 1px solid #e2e8f0 !important;
}

[data-gdp-panel-view="grid"] [data-gdp-cell="3"]::before,
[data-gdp-panel-view="grid"] [data-gdp-cell="4"]::before,
[data-gdp-panel-view="grid"] [data-gdp-cell="5"]::before {
    content: attr(data-gdp-label) " : ";
    color: #64748b;
    font-size: 11px;
    flex-shrink: 0;
}

[data-gdp-panel-view="grid"] [data-gdp-panel-row] button {
    min-width: 32px;
    min-height: 32px;
}

@media (min-width: 480px) {
    [data-gdp-panel-view="grid"] tbody {
        grid-template-columns: repeat(2,minmax(0,1fr));
    }
}

@media (min-width: 768px) {
    [data-gdp-panel-view="grid"] tbody {
        grid-template-columns: repeat(3,minmax(0,1fr));
    }
}

@media (min-width: 1024px) {
    [data-gdp-panel-view="grid"] tbody {
        grid-template-columns: repeat(4,minmax(0,1fr));
    }
}

@media (min-width: 1536px) {
    [data-gdp-panel-view="grid"] tbody {
        grid-template-columns: repeat(6,minmax(0,1fr));
    }
}

@media (min-width: 2560px) {
    [data-gdp-panel-view="grid"] tbody {
        grid-template-columns: repeat(8,minmax(0,1fr));
    }
}

@media (max-width: 767px) {

    .gdp-panel-view-switch button span {
        display: none;
    }

    .gdp-panel-view-switch button {
        padding: 0 5px;
    }

    [data-gdp-panel-toolbar] {
        gap: 4px !important;
    }

    [data-gdp-panel-view="grid"] [data-gdp-panel-row] {
        padding: 8px;
    }
}


/* GDP ADMIN PANELS V3 */

[data-gdp-admin-panel-root] {
    height:100% !important;
    min-height:0 !important;
    max-height:100% !important;
    overflow:hidden !important;
}

[data-gdp-admin-panel-root] > div:first-child {
    margin-bottom:2px !important;
    gap:5px !important;
}

[data-gdp-panel-toolbar] {
    max-width:100%;
}

[data-gdp-panel-toolbar] > div:first-child {
    flex:1;
    min-width:70px;
}

[data-gdp-panel-toolbar] input {
    width:100% !important;
}

[data-gdp-panel-scroll] > div {
    overflow:visible !important;
}

[data-gdp-admin-panel-root]
[data-gdp-panel-scroll] {
    overflow:auto !important;
    min-height:0 !important;
    flex:1 1 0 !important;
}

[data-gdp-panel-view="list"] table {
    min-width:650px !important;
}

[data-gdp-panel-main] {
    min-width:0 !important;
    padding:4px 6px !important;
}

.gdp-admin-panel-line {
    display:flex;
    flex-direction:row;
    flex-wrap:nowrap;
    align-items:center;
    gap:6px;
    width:100%;
    min-width:0;
    overflow-x:auto;
    scrollbar-width:thin;
    white-space:nowrap;
}

.gdp-admin-panel-name {
    display:flex;
    align-items:center;
    gap:4px;
    min-width:90px;
    flex:1 0 90px;
    text-align:left;
    font-size:12px;
    line-height:1.3;
    color:#0f172a;
}

.gdp-admin-panel-name > span:last-child {
    min-width:0;
}

.gdp-admin-panel-dimension,
.gdp-admin-panel-face-count {
    display:inline-flex;
    align-items:center;
    gap:3px;
    flex-shrink:0;
    font-size:10px;
    font-weight:700;
    border-radius:5px;
    padding:3px 5px;
    background:#eef2ff;
    color:#4338ca;
    white-space:nowrap;
}

.gdp-admin-panel-face-count {
    background:#eff6ff;
    color:#1d4ed8;
}

[data-gdp-panel-state] {
    text-align:center;
    padding:4px !important;
    width:1%;
}

[data-gdp-panel-view]
[data-gdp-troncon-row] {
    background:#fef3c7 !important;
    border-color:#fcd34d !important;
}

[data-gdp-panel-view="grid"] tbody {
    grid-template-columns:
        repeat(auto-fit,minmax(min(100%,280px),1fr)) !important;
    align-items:start;
    gap:7px !important;
}

[data-gdp-panel-view="grid"] [data-gdp-panel-row] {
    display:grid !important;
    grid-template-columns:minmax(0,1fr) auto;
    gap:3px !important;
    padding:6px !important;
    min-width:0;
    align-items:center;
}

[data-gdp-panel-view="grid"] [data-gdp-panel-main] {
    grid-column:1 / -1;
    display:block !important;
    order:0;
    padding:2px !important;
}

[data-gdp-panel-view="grid"]
[data-gdp-panel-state] {
    width:auto !important;
    order:1;
}

[data-gdp-panel-view="grid"]
[data-gdp-cell="6"] {
    width:auto !important;
    order:2;
    margin-top:0 !important;
    border-top:0 !important;
    padding:0 !important;
}

[data-gdp-panel-view="grid"]
[data-gdp-panel-row] td::before {
    content:none !important;
}

[data-gdp-panel-details] td {
    padding:6px;
    background:#f8fafc;
}

[data-gdp-panel-view="grid"]
[data-gdp-panel-details] {
    display:block;
    grid-column:1 / -1;
    min-width:0;
}

[data-gdp-panel-view="grid"]
[data-gdp-panel-details] > td {
    display:block;
    width:100%;
}

.gdp-admin-faces-grid {
    display:grid;
    grid-template-columns:
        repeat(auto-fit,minmax(min(100%,160px),1fr));
    gap:6px;
    padding:4px;
}

@media(min-width:1280px) {

    [data-gdp-panel-view="grid"] tbody {
        grid-template-columns:
            repeat(auto-fit,minmax(280px,1fr)) !important;
    }
}

@media(max-width:767px) {

    [data-gdp-admin-panel-root] h2 {
        font-size:13px !important;
    }

    [data-gdp-admin-panel-root] > div:first-child p {
        font-size:10px !important;
    }

    [data-gdp-panel-view="grid"]
    [data-gdp-panel-row] {
        padding:5px !important;
    }

    .gdp-admin-panel-line {
        gap:4px;
    }

    .gdp-admin-panel-name {
        font-size:11px;
    }
}

`}</style>
</div>
  );
}