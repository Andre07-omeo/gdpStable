'use client';

import { ouvrirFactureOfficielle } from '@/lib/gdpFactureOfficielle';

// GDP_RESERVATIONS_COMPLETE_V9

import React, { useEffect, useState, useRef } from 'react';
import { X, Loader2, Save, Search } from 'lucide-react';

interface ModificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
  reservation: any | null;
}

interface Client {
  id_client: number;
  raison_sociale: string;
}

interface Agent {
  id_user: number;
  nom: string;
  prenom: string;
  actif: number | boolean;
  profil_code: string;
}

const dateOnly = (value: unknown) =>
  String(value || '').slice(0, 10);

export function ModificationModal({
  isOpen,
  onClose,
  onSuccess,
  reservation
}: ModificationModalProps) {

  const [clientNom, setClientNom] = useState('');
  const [clientId, setClientId] = useState<number | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentId, setAgentId] = useState('');
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [montant, setMontant] = useState('');
  const [devise, setDevise] = useState('');

  const [searching, setSearching] = useState(false);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [agentError, setAgentError] = useState('');
  const [searchError, setSearchError] = useState('');

  const busy = useRef(false);

  useEffect(() => {

    if (!isOpen || !reservation) return;

    setClientNom(reservation.client_nom || '');

    setMontant(
      Number(reservation.prix_vente_net) > 0
        ? String(reservation.prix_vente_net)
        : ''
    );

    setDevise('');

    const id = Number(reservation.id_client || 0);

    setClientId(id > 0 ? id : null);

    setAgentId(String(
      reservation.commercial_id ||
      reservation.id_commercial ||
      ''
    ));

    setDateDebut(dateOnly(
      reservation.date_debut_campagne
    ));

    setDateFin(dateOnly(
      reservation.date_fin_campagne
    ));

    setClients([]);
    setShowSuggestions(false);
    setError('');
    setSearchError('');

  }, [isOpen, reservation]);

  // Charger les agents autorises.

  useEffect(() => {

    if (!isOpen || !reservation) return;

    const controller = new AbortController();

    setLoadingAgents(true);
    setAgentError('');
    setAgents([]);

    fetch(
      '/api/commercials/reservations/' +
      reservation.id_reservation +
      '/modifier',
      {
        credentials: 'include',
        cache: 'no-store',
        signal: controller.signal
      }
    )
      .then(async response => {

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.error || 'Chargement des agents impossible'
          );
        }

        if (!controller.signal.aborted) {
          setAgents(data.data || []);
        }

      })
      .catch(error => {

        if (!controller.signal.aborted) {
          setAgentError(error.message);
        }

      })
      .finally(() => {

        if (!controller.signal.aborted) {
          setLoadingAgents(false);
        }

      });

    return () => controller.abort();

  }, [isOpen, reservation]);

  // Autocompletion dynamique des clients.

  useEffect(() => {

    const query = clientNom.trim();

    if (
      !isOpen ||
      !showSuggestions ||
      clientId !== null ||
      !query
    ) {
      setClients([]);
      setSearching(false);
      return;
    }

    const controller = new AbortController();

    setSearching(true);
    setSearchError('');
    setClients([]);

    const timer = window.setTimeout(async () => {

      try {

        const response = await fetch(
          '/api/commercials/clients?search=' +
          encodeURIComponent(query),
          {
            credentials: 'include',
            cache: 'no-store',
            signal: controller.signal
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error('Recherche impossible');
        }

        if (!controller.signal.aborted) {

          setClients(
            (Array.isArray(data.data) ? data.data : [])
              .filter((item: Client) =>
                Number.isSafeInteger(Number(item.id_client)) &&
                Number(item.id_client) > 0 &&
                typeof item.raison_sociale === 'string'
              )
              .slice(0, 10)
          );

        }

      } catch (error) {

        if (!controller.signal.aborted) {
          setSearchError('Recherche des clients impossible.');
        }

      } finally {

        if (!controller.signal.aborted) {
          setSearching(false);
        }

      }

    }, 200);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };

  }, [clientNom, clientId, showSuggestions, isOpen]);

  const handleSubmit = async (
    event: React.FormEvent
  ) => {

    event.preventDefault();

    if (busy.current || !reservation) return;

    setError('');

    if (!clientId) {

      setError(
        'Selectionnez un client dans les suggestions.'
      );

      return;
    }

    if (
      !agentId ||
      !agents.some(agent =>
        String(agent.id_user) === agentId
      )
    ) {
      setError('Selectionnez un agent autorise.');
      return;
    }

    if (!dateDebut || !dateFin || dateDebut >= dateFin) {

      setError(
        'La date de debut doit preceder la date de fin.'
      );

      return;
    }

    const prix = Number(
      montant.trim().replace(',', '.')
    );

    if (
      !/^\d+(?:[.,]\d{1,2})?$/.test(montant.trim()) ||
      !Number.isFinite(prix) ||
      prix <= 0 ||
      prix > 99999999.99 ||
      !['USD', 'CDF'].includes(devise)
    ) {
      setError('Saisissez un montant HT valide et choisissez la devise.');
      return;
    }

    busy.current = true;
    setLoading(true);

    let committed = false;

    try {

      const response = await fetch(
        '/api/commercials/reservations/' +
        reservation.id_reservation +
        '/modifier',
        {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            id_client: clientId,
            id_commercial: Number(agentId),
            date_debut_campagne: dateDebut,
            date_fin_campagne: dateFin,
            prix_vente_net: prix,
            devise
          })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || 'Modification impossible'
        );
      }

      committed = true;

      if (!data.data?.facturePayload) {
        throw new Error('Donnees de facture indisponibles.');
      }

      ouvrirFactureOfficielle(
        data.data.facturePayload
      );

      return;

    } catch (error: any) {

      setError(
        committed
          ? 'Modification enregistree. Actualisez la liste.'
          : error.message || 'Erreur lors de la modification'
      );

    } finally {

      busy.current = false;
      setLoading(false);

    }

  };


  const reprendreFacturation = async () => {

    if (!reservation || loading) return;

    setLoading(true);

    try {

      const response = await fetch(
        '/api/commercials/reservations/' +
        reservation.id_reservation +
        '/facturation',
        {
          credentials: 'include',
          cache: 'no-store'
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Aucune facture en attente.'
        );
      }

      ouvrirFactureOfficielle(result.data);

    } catch (error: any) {

      setError(error.message);

    } finally {

      setLoading(false);
    }
  };

  if (!isOpen || !reservation) return null;

  const inputClass =
    'w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';

  const labelClass =
    'block text-xs font-semibold text-gray-700 mb-1';

  return (

    <div
      className="fixed inset-0 z-[10000] bg-black/50 flex items-center justify-center p-2 sm:p-4"
      onClick={() => !loading && onClose()}
    >

      <form
        role="dialog"
        aria-modal="true"
        aria-label="Modifier la reservation"
        onSubmit={handleSubmit}
        onClick={event => event.stopPropagation()}
        className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[92dvh] overflow-y-auto"
      >

        <div className="flex items-center justify-between border-b px-4 py-3">

          <h2 className="font-bold text-gray-900">
            Modifier la reservation
          </h2>

          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 hover:bg-gray-100 rounded-lg"
          >
            <X size={18} />
          </button>

        </div>

        <div className="p-3 sm:p-4 space-y-3">

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={reprendreFacturation}
            className="w-full border border-blue-200 rounded-lg p-2 text-xs text-blue-700"
          >
            Reprendre une facturation en attente
          </button>

          <div className="bg-gray-50 rounded-lg p-2">

            <p className="font-bold text-sm break-words">
              {reservation.panneau_nom}
              {reservation.face_orientation
                ? ' (' + reservation.face_orientation + ')'
                : ''}
            </p>

          </div>

          <div>

            <label htmlFor="gdp-client" className={labelClass}>
              Client
            </label>

            <div className="relative">

              <input
                id="gdp-client"
                type="text"
                autoComplete="off"
                value={clientNom}
                disabled={loading}
                placeholder="Saisir le nom du client..."
                onChange={event => {

                  setClientNom(event.target.value);
                  setClientId(null);
                  setShowSuggestions(true);
                  setError('');

                }}
                className={inputClass + ' pr-9'}
              />

              <Search
                size={16}
                className="absolute right-3 top-3 text-gray-400"
              />

            </div>

            {showSuggestions &&
             clientId === null &&
             clientNom.trim() && (

              <div className="mt-1 border rounded-lg shadow-sm max-h-36 overflow-y-auto">

                {searching ? (

                  <p className="p-2 text-xs text-gray-500">
                    Recherche en cours...
                  </p>

                ) : searchError ? (

                  <p className="p-2 text-xs text-red-600">
                    {searchError}
                  </p>

                ) : clients.length ? (

                  clients.map(client => (

                    <button
                      type="button"
                      key={client.id_client}
                      onClick={() => {

                        setClientNom(client.raison_sociale);
                        setClientId(Number(client.id_client));
                        setShowSuggestions(false);

                      }}
                      className="block w-full text-left text-sm font-medium p-2 border-b last:border-b-0 hover:bg-blue-50"
                    >
                      {client.raison_sociale}
                    </button>

                  ))

                ) : (

                  <p className="p-2 text-xs text-gray-500">
                    Aucun client correspondant
                  </p>

                )}

              </div>

            )}

          </div>

          <div>

            <label htmlFor="gdp-agent" className={labelClass}>
              Agent commercial
            </label>

            <select
              id="gdp-agent"
              value={agentId}
              disabled={loading || loadingAgents}
              onChange={event =>
                setAgentId(event.target.value)
              }
              className={inputClass + ' font-semibold text-blue-700'}
            >

              <option value="">
                {loadingAgents
                  ? 'Chargement...'
                  : 'Selectionner un agent'}
              </option>

              {agents.map(agent => (

                <option
                  key={agent.id_user}
                  value={String(agent.id_user)}
                >
                  {agent.prenom} {agent.nom}
                </option>

              ))}

            </select>

            {agentError && (
              <p className="text-xs text-red-600 mt-1">
                {agentError}
              </p>
            )}

          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">

            <div>

              <label htmlFor="gdp-debut" className={labelClass}>
                Date de debut
              </label>

              <input
                id="gdp-debut"
                type="date"
                required
                value={dateDebut}
                disabled={loading}
                onChange={event =>
                  setDateDebut(event.target.value)
                }
                className={inputClass}
              />

            </div>

            <div>

              <label htmlFor="gdp-fin" className={labelClass}>
                Date de fin
              </label>

              <input
                id="gdp-fin"
                type="date"
                required
                min={dateDebut}
                value={dateFin}
                disabled={loading}
                onChange={event =>
                  setDateFin(event.target.value)
                }
                className={inputClass}
              />

            </div>

          </div>

        </div>


          <div className="grid grid-cols-2 gap-2">

            <div>
              <label className={labelClass}>
                Montant HT
              </label>

              <input
                type="text"
                inputMode="decimal"
                required
                value={montant}
                disabled={loading}
                placeholder="Saisir le montant"
                onChange={event =>
                  setMontant(event.target.value)
                }
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>
                Devise
              </label>

              <select
                required
                disabled={loading}
                value={devise}
                onChange={event =>
                  setDevise(event.target.value)
                }
                className={inputClass}
              >
                <option value="">Choisir</option>
                <option value="USD">USD ($)</option>
                <option value="CDF">CDF (FC)</option>
              </select>
            </div>

          </div>

          <p className="text-xs text-gray-500">
            Une nouvelle facture sera creee.
            Les anciennes factures sont conservees.
          </p>

        <div className="border-t p-3 flex flex-wrap justify-end gap-2">

          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-3 py-2 text-sm rounded-lg border"
          >
            Annuler
          </button>

          <button
            type="submit"
            disabled={
              loading ||
              loadingAgents ||
              !clientId ||
              !agentId
            }
            className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50 flex items-center gap-2"
          >

            {loading
              ? <Loader2 size={16} className="animate-spin" />
              : <Save size={16} />
            }

            {loading ? 'Enregistrement...' : 'Enregistrer & Imprimer'}

          </button>

        </div>

      </form>

    </div>

  );
}
