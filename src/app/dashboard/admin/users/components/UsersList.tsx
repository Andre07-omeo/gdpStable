'use client';

// src/app/dashboard/admin/users/components/UsersList.tsx
import {
  Edit2, Trash2, UserCheck, UserX, Mail, Phone,
  MapPin, Building2, Briefcase, Crown, Lock, ShieldAlert,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';
import { User, isFounder, canPerformAction } from '../types/user.types';

interface UsersListProps {
  users: User[];
  onEdit: (user: User) => void;
  onDelete: (id: number) => void;
  onToggleStatus: (id: number, actif: boolean) => void;
  loading?: boolean;
  currentUser?: {
    id_user?: number;
    id?: number;
    email?: string;
    profil?: string;
  } | null;
}

// ✅ Grille 4 colonnes : 1 → 2 → 3 → 4 selon la largeur
const GRID_CLASSES =
  "grid w-full min-w-0 grid-cols-1 min-[480px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 min-[1536px]:grid-cols-6 min-[2560px]:grid-cols-8 gap-2 sm:gap-3";

export function UsersList({
  users,
  onEdit,
  onDelete,
  onToggleStatus,
  loading = false,
  currentUser,
}: UsersListProps) {

  // GDP_ADMIN_PRESENCE_V91

  const [gdpPresence, setGdpPresence] = useState<
    Record<string, {
      en_ligne: number | boolean;
      derniere_connexion: string | null;
      derniere_activite: string | null;
      derniere_interaction: string | null;
      dernier_evenement?: string | null;
      dernier_evenement_libelle?: string;
      interaction_active: boolean;
    }>
  >({});

  const [gdpPresenceReady, setGdpPresenceReady] =
    useState(false);

  // GDP_ADMIN_PRESENCE_V96

  const [gdpPresenceError,setGdpPresenceError] =
    useState<string | null>(null);

  const canReadPresence =
    ['ADMIN','SUPER_ADMIN'].includes(
      String(currentUser?.profil || '')
        .trim()
        .toUpperCase()
    );

  useEffect(() => {

    if (!canReadPresence) {

      setGdpPresence({});
      setGdpPresenceReady(false);

      return;
    }

    let disposed = false;
    let running = false;

    const controller = new AbortController();

    const loadPresence = async () => {

      if (
        disposed ||
        running ||
        document.visibilityState === 'hidden'
      ) return;

      running = true;

      try {

        const response = await fetch(
          '/api/admin/users?mode=presence',
          {
            method: 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            signal: controller.signal
          }
        );

        if (!response.ok) {

          throw new Error(
        'HTTP ' + response.status
    );
        }

        const data = await response.json();

        if (!Array.isArray(data.agents)) {

          throw new Error(
            'Format presence invalide'
          );
        }

        const next: Record<string, {
          en_ligne: number | boolean;
          derniere_connexion: string | null;
          derniere_activite: string | null;
      derniere_interaction: string | null;
      dernier_evenement?: string | null;
      dernier_evenement_libelle?: string;
      interaction_active: boolean;
        }> = {};

        for (const agent of data.agents) {

          next[String(agent.id)] = {

            en_ligne:
              agent.en_ligne === true ||
              Number(agent.en_ligne) === 1,

            derniere_connexion:
              agent.derniere_connexion || null,

            derniere_activite:
              agent.derniere_activite || null,

            derniere_interaction:
              agent.derniere_interaction || null,

            dernier_evenement:
              agent.dernier_evenement || null,

            dernier_evenement_libelle:
              agent.dernier_evenement_libelle,

            interaction_active:
              agent.interaction_active === true ||
              Number(agent.interaction_active) === 1
          };
        }

        if (!disposed) {

          setGdpPresenceError(null);
          setGdpPresence(next);
          setGdpPresenceReady(true);
        }

      } catch(error) {

        if (!disposed) {

          setGdpPresenceError(
            error instanceof Error
              ? error.message
              : 'Erreur reseau'
          );

          setGdpPresenceReady(false);
        }

      } finally {

        running = false;
      }
    };

    void loadPresence();

    const timer = window.setInterval(
      loadPresence,
      5000
    );

    window.addEventListener(
      'focus',
      loadPresence
    );

    document.addEventListener(
      'visibilitychange',
      loadPresence
    );

    return () => {

      disposed = true;

      controller.abort();

      window.clearInterval(timer);

      window.removeEventListener(
        'focus',
        loadPresence
      );

      document.removeEventListener(
        'visibilitychange',
        loadPresence
      );
    };

  }, [canReadPresence]);


  if (loading) {
    return (
      <div className={GRID_CLASSES}>
        {[...Array(8)].map((_, i) => (
          <div key={i} className="bg-white rounded-xl p-3 border border-gray-200 animate-pulse">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 bg-gray-200 rounded-full" />
              <div className="flex-1">
                <div className="h-4 bg-gray-200 rounded w-1/2 mb-2" />
                <div className="h-3 bg-gray-200 rounded w-3/4" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (users.length === 0) {
    return (
      <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
        <div className="text-6xl mb-4">👤</div>
        <h3 className="text-lg font-semibold text-gray-600">Aucun utilisateur</h3>
        <p className="text-sm text-gray-400">Aucun utilisateur ne correspond à vos critères</p>
      </div>
    );
  }

  const getRoleColor = (profil: string) => {
    const colors: Record<string, string> = {
      SUPER_ADMIN: 'bg-gradient-to-r from-purple-500 to-pink-500 text-white',
      ADMIN_SYSTEM: 'bg-blue-100 text-blue-700 border border-blue-300',
      ADMIN: 'bg-fuchsia-100 text-fuchsia-700 border border-fuchsia-300',
      DG: 'bg-amber-100 text-amber-700 border border-amber-300',
      PDG: 'bg-rose-100 text-rose-700 border border-rose-300',
      CHEF_COMMERCIAL: 'bg-orange-100 text-orange-700 border border-orange-300',
      COMMERCIAL: 'bg-emerald-100 text-emerald-700 border border-emerald-300',
      SUPERVISEUR: 'bg-cyan-100 text-cyan-700 border border-cyan-300',
      CAISSIER: 'bg-indigo-100 text-indigo-700 border border-indigo-300',
      COMPTABLE: 'bg-pink-100 text-pink-700 border border-pink-300',
    };
    return colors[profil] || 'bg-gray-100 text-gray-700 border border-gray-300';
  };

  const getFullName = (user: User) => {
    const nom = user.nom || '';
    const prenom = user.prenom || '';
    return `${prenom} ${nom}`.trim() || 'Nom non défini';
  };

  const formatZoneTravail = (zone: string | null | undefined) => {
    if (!zone) return null;
    if (zone.startsWith('pays:')) {
      const parts = zone.split('|');
      const pays = parts.find((p) => p.startsWith('pays:'))?.split(':')[1] || '';
      const provinces = parts.find((p) => p.startsWith('provinces:'))?.split(':')[1]?.split(',').length || 0;
      const villes = parts.find((p) => p.startsWith('villes:'))?.split(':')[1]?.split(',').length || 0;
      const communes = parts.find((p) => p.startsWith('communes:'))?.split(':')[1]?.split(',').length || 0;

      const items = [];
      if (provinces > 0) items.push(`${provinces} prov.`);
      if (villes > 0) items.push(`${villes} villes`);
      if (communes > 0) items.push(`${communes} comm.`);

      return items.length > 0 ? `Pays ${pays} • ${items.join(' • ')}` : `Pays ${pays}`;
    }
    return zone;
  };

  return (
    <div className={GRID_CLASSES}>
      

      {canReadPresence && (

        <div className="col-span-full flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs">

          <span className="font-semibold text-slate-700">

            Présence des utilisateurs affichés

          </span>

          {gdpPresenceReady ? (

            <>

              <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">

                <span className="w-2 h-2 rounded-full bg-emerald-500" />

                {users.filter(u =>

                  Number(u.actif) === 1 &&

                  Number(
                    gdpPresence[String(u.id_user)]?.en_ligne
                  ) === 1

                ).length} connectés

              </span>

              <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 font-bold text-slate-600">

                <span className="w-2 h-2 rounded-full bg-slate-400" />

                {users.filter(u =>

                  Number(u.actif) === 1 &&

                  !!gdpPresence[String(u.id_user)] &&

                  Number(
                    gdpPresence[String(u.id_user)].en_ligne
                  ) === 0

                ).length} hors ligne

              </span>

            </>

          ) : (

            <span className="text-amber-700" title={gdpPresenceError || undefined}> Présence indisponible {gdpPresenceError ? "(" + gdpPresenceError + ")" : ""} </span>

          )}

          <span className="ml-auto text-[10px] text-slate-400">

            Actualisation : 5 s

          </span>

        </div>

      )}


      {users.map((user, index) => {
        const targetIsFounder = isFounder(user);

        const presence =
          gdpPresence[String(user.id_user)];

        const presenceKnown =
          gdpPresenceReady && !!presence;

        const accountEnabled =
          user.actif === true ||
          Number(user.actif) === 1;

        const isOnline =
          accountEnabled &&
          presenceKnown &&
          (
            presence.en_ligne === true ||
            Number(presence.en_ligne) === 1
          );

        const isReallyActive =
          isOnline && !!presence?.interaction_active;

        const presenceLabel =
          !accountEnabled
            ? 'Compte désactivé'
            : !presenceKnown
              ? 'Présence indisponible'
              : isOnline
                ? (isReallyActive ? 'En ligne' : 'Inactif')
                : 'Hors ligne';

        const presenceColor =
          !accountEnabled
            ? 'text-red-700 bg-red-50'
            : isOnline
              ? (isReallyActive
          ? 'text-emerald-700 bg-emerald-50'
          : 'text-amber-700 bg-amber-50')
              : 'text-slate-500 bg-slate-100';

        const presenceDot =
          !accountEnabled
            ? 'bg-red-500'
            : isOnline
              ? (isReallyActive
          ? 'bg-emerald-500'
          : 'bg-amber-500')
              : 'bg-slate-400';
        const isSuperAdmin = user.profil === 'SUPER_ADMIN';

        const currentId = currentUser?.id_user ?? currentUser?.id;
        const isSelf = currentId !== undefined && currentId === user.id_user;

        const editPerm = canPerformAction('edit', currentUser, user);
        const deletePerm = canPerformAction('delete', currentUser, user);
        const togglePerm = canPerformAction('toggle', currentUser, user);

        return (
          <motion.div
            key={user.id_user || user.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index * 0.03, 0.3) }}
            className={`bg-white rounded-xl p-3 border-2 transition hover:shadow-lg flex flex-col ${
              targetIsFounder
                ? 'border-amber-300 bg-gradient-to-br from-amber-50/50 to-white'
                : isSuperAdmin
                ? 'border-purple-200'
                : 'border-gray-200'
            } ${!user.actif ? 'opacity-70' : ''}`}
          >
            {/* Header carte */}
            <div className="flex items-start gap-2 mb-2">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm flex-shrink-0 relative ${
                  targetIsFounder
                    ? 'bg-gradient-to-br from-amber-400 to-orange-500'
                    : isSuperAdmin
                    ? 'bg-gradient-to-br from-purple-500 to-pink-500'
                    : 'bg-gradient-to-br from-blue-500 to-blue-700'
                }`}
              >
                {user.prenom?.charAt(0) || '?'}
                {user.nom?.charAt(0) || '?'}
                {targetIsFounder && (
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 flex items-center justify-center border-2 border-white">
                    <Lock className="w-2 h-2 text-white" />
                  </span>
                )}
                {isSuperAdmin && !targetIsFounder && (
                  <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-purple-500 flex items-center justify-center border-2 border-white">
                    <Crown className="w-2 h-2 text-white" />
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <h4 className="font-bold text-gray-800 truncate text-sm">{getFullName(user)}</h4>
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${getRoleColor(user.profil)}`}>
                    {user.profil || 'VISITEUR'}
                  </span>
                  {!user.actif && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-red-100 text-red-700">
                      INACTIF
                    </span>
                  )}
                  {isSelf && (
                    <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-blue-100 text-blue-700">
                      VOUS
                    </span>
                  )}
                </div>
              </div>
            </div>

            

            {/* PRESENCE EN TEMPS REEL */}

            {canReadPresence && (

              <div className={
                'rounded-md px-2 py-1 mb-1 ' +
                presenceColor
              }>

                <div className="flex items-center justify-between gap-1 flex-wrap">

                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold">

                    <span className="relative flex w-2 h-2 shrink-0">

                      {isReallyActive && (

                        <span className="absolute inline-flex h-full w-full animate-ping motion-reduce:animate-none rounded-full bg-emerald-400 opacity-75" />

                      )}

                      <span className={
                        'relative inline-flex rounded-full w-2 h-2 ' +
                        presenceDot
                      } />

                    </span>

                    {presenceLabel}

                  </span>

                  {isReallyActive && (

                    <span className="text-[10px] font-medium">

                      Actif maintenant

                    </span>

                  )}

                </div>

                <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5 text-[10px] sm:text-[11px]">

                  <span className="text-slate-500">

                    {presence?.dernier_evenement_libelle || 'Dernier événement'}

                  </span>

                  <span className="font-semibold tabular-nums break-words">

                    {presenceKnown

                      ? (
                          presence.dernier_evenement ||
                          'Non enregistrée'
                        )

                      : '—'}

                  </span>

                </div>

              </div>

            )}


            {/* Infos */}
            <div className="space-y-1 text-[11px] text-gray-600 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <Mail size={12} className="text-gray-400 flex-shrink-0" />
                <span className="truncate">{user.email || '—'}</span>
              </div>

              {user.telephone && user.telephone !== '0' && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <Phone size={12} className="text-gray-400 flex-shrink-0" />
                  <span className="truncate">{user.telephone}</span>
                </div>
              )}

              {(user.fonction || user.departement) && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <Briefcase size={12} className="text-gray-400 flex-shrink-0" />
                  <span className="truncate">
                    {[user.fonction, user.departement].filter(Boolean).join(' • ')}
                  </span>
                </div>
              )}

              {user.ville_nom && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <Building2 size={12} className="text-gray-400 flex-shrink-0" />
                  <span className="truncate">{user.ville_nom}</span>
                </div>
              )}

              {user.zone_travail && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <MapPin size={12} className="text-gray-400 flex-shrink-0" />
                  <span className="truncate">{formatZoneTravail(user.zone_travail)}</span>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center gap-1 mt-2 pt-2 border-t border-gray-100">
              <button
                onClick={() => togglePerm.allowed && onToggleStatus(user.id_user, !user.actif)}
                disabled={!togglePerm.allowed}
                className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                  !togglePerm.allowed
                    ? 'bg-gray-50 text-gray-300 cursor-not-allowed'
                    : user.actif
                    ? 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
                title={!togglePerm.allowed ? togglePerm.reason : user.actif ? 'Désactiver' : 'Activer'}
              >
                {user.actif ? <UserX size={13} /> : <UserCheck size={13} />}
                {user.actif ? 'Désactiver' : 'Activer'}
              </button>

              <button
                onClick={() => editPerm.allowed && onEdit(user)}
                disabled={!editPerm.allowed}
                className={`p-1.5 rounded-lg transition ${
                  !editPerm.allowed
                    ? 'bg-gray-50 text-gray-300 cursor-not-allowed'
                    : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                }`}
                title={!editPerm.allowed ? editPerm.reason : 'Modifier'}
              >
                <Edit2 size={13} />
              </button>

              <button
                onClick={() => deletePerm.allowed && onDelete(user.id_user)}
                disabled={!deletePerm.allowed}
                className={`p-1.5 rounded-lg transition ${
                  !deletePerm.allowed
                    ? 'bg-gray-50 text-gray-300 cursor-not-allowed'
                    : 'bg-red-50 text-red-600 hover:bg-red-100'
                }`}
                title={!deletePerm.allowed ? deletePerm.reason : 'Supprimer'}
              >
                <Trash2 size={13} />
              </button>
            </div>

            {targetIsFounder && (
              <div className="mt-1.5 flex items-center gap-1 px-1.5 py-1 rounded-lg bg-amber-50 text-[9px] text-amber-800 font-semibold">
                <ShieldAlert size={10} />
                Compte fondateur protégé
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}