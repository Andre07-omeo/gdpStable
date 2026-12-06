
'use client';

import { useEffect, useState } from 'react';

type Agent = {
  id: number;
  nom: string;
  profil: string;
  en_ligne: number | boolean;
  derniere_connexion: string | null;
      dernier_evenement?: string | null;
      dernier_evenement_libelle?: string;
      interaction_active?: boolean;
  derniere_activite: string | null;
};

export function LiveAgentsPanel() {

  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] =
    useState<'all' | 'online' | 'offline'>('all');

  const [lastSync, setLastSync] = useState<Date | null>(
    null
  );

  const isOnline = (agent: Agent) =>
    Number(agent.en_ligne) === 1;

  useEffect(() => {

    let mounted = true;
    let running = false;

    const controller = new AbortController();

    async function load() {

      if (!mounted || running) return;

      running = true;

      try {

        const response = await fetch(
          '/api/audit/presence',
          {
            credentials: 'same-origin',
            cache: 'no-store',
            signal: controller.signal
          }
        );

        const data = await response.json();

        if (!response.ok) {

          throw new Error(
            data.error || 'Chargement impossible'
          );
        }

        if (mounted) {

          setAgents(
            Array.isArray(data.agents)
              ? data.agents
              : []
          );

          setLastSync(new Date());
          setError('');
        }

      } catch (err) {

        if (mounted) {

          setError(
            err instanceof Error
              ? err.message
              : 'Connexion interrompue'
          );
        }

      } finally {

        running = false;

        if (mounted) setLoading(false);
      }
    }

    void load();

    const timer = window.setInterval(
      load,
      5000
    );

    window.addEventListener('focus', load);

    return () => {

      mounted = false;

      controller.abort();

      window.clearInterval(timer);

      window.removeEventListener('focus', load);
    };

  }, []);

  const onlineCount = agents.filter(isOnline).length;

  const displayed = agents.filter(agent => {

    const match = String(agent.nom || '')
      .toLowerCase()
      .includes(search.toLowerCase().trim());

    return match && (
      filter === 'all' ||
      (filter === 'online' && isOnline(agent)) ||
      (filter === 'offline' && !isOnline(agent))
    );
  });

  return (

    <section className="w-full min-w-0 mb-3 space-y-3">

      <div className="flex flex-wrap items-center justify-between gap-2">

        <h2 className="text-lg font-bold text-gray-900">
          Agents commerciaux
        </h2>

        <span className="text-xs text-gray-500">
          {error
            ? 'Suivi interrompu'
            : lastSync
              ? 'Synchronisation automatique'
              : 'Chargement...'}
        </span>

      </div>

      <div className="grid grid-cols-3 gap-2">

        {[
          {
            key: 'all',
            label: 'Agents',
            count: agents.length
          },
          {
            key: 'online',
            label: 'En ligne',
            count: onlineCount
          },
          {
            key: 'offline',
            label: 'Hors ligne',
            count: agents.length - onlineCount
          }
        ].map(item => (

          <button
            type="button"
            key={item.key}
            aria-pressed={filter === item.key}
            onClick={() =>
              setFilter(item.key as typeof filter)
            }
            className={
              'min-w-0 rounded-xl border p-2 sm:p-3 text-center ' +
              (filter === item.key
                ? 'border-emerald-500 bg-emerald-50'
                : 'border-gray-200 bg-white')
            }
          >

            <span className="block text-[10px] sm:text-xs text-gray-500">
              {item.label}
            </span>

            <strong className={
              'block text-xl sm:text-2xl ' +
              (item.key === 'online'
                ? 'text-green-600'
                : 'text-gray-800')
            }>
              {loading || error ? '-' : item.count}
            </strong>

          </button>

        ))}

      </div>

      <input
        type="search"
        placeholder="Rechercher un agent..."
        value={search}
        onChange={event => setSearch(event.target.value)}
        className="w-full min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
      />

      {error && (

        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {error}. Nouvelle tentative automatique.
        </div>

      )}

      {loading && (

        <div className="p-6 text-center text-sm text-gray-500">
          Chargement des agents...
        </div>

      )}

      {!loading && !error && displayed.length === 0 && (

        <div className="p-6 text-center text-sm text-gray-500">
          Aucun agent correspondant.
        </div>

      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">

        {displayed.map(agent => {

          const online = !error && isOnline(agent);

          const initials = String(agent.nom || 'A')
            .split(/\s+/)
            .slice(0, 2)
            .map(value => value.charAt(0))
            .join('')
            .toUpperCase();

          return (

            <article
              key={agent.id}
              className="w-full min-w-0 rounded-xl border border-gray-200 bg-white p-3 shadow-sm"
            >

              <div className="flex items-center gap-3 min-w-0">

                <div className="relative shrink-0 w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-bold">

                  {initials}

                  <span className={
                    'absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ' +
                    (online
                      ? 'bg-green-500'
                      : 'bg-gray-400')
                  } />

                </div>

                <div className="min-w-0 flex-1">

                  <h3 className="font-bold text-sm text-gray-900 break-words">
                    {agent.nom || 'Agent #' + agent.id}
                  </h3>

                  <p className="text-xs text-gray-500">
                    Agent commercial
                  </p>

                </div>

                <span className={
                  'shrink-0 rounded-full px-2 py-1 text-[10px] sm:text-xs font-bold ' +
                  (online
                    ? 'bg-green-100 text-green-700'
                    : 'bg-gray-100 text-gray-500')
                }>

                  {error
                    ? 'Indetermine'
                    : online
                      ? 'En ligne'
                      : 'Hors ligne'}

                </span>

              </div>

              <div className="mt-3 pt-2 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-2">

                <div className="min-w-0">

                  <p className="text-[10px] text-gray-500">
                    Derni&egrave;re connexion
                  </p>

                  <p className="text-xs font-semibold text-gray-700 break-words">
                    {agent.dernier_evenement ||
                      'Non enregistree dans audit'}
                  </p>

                </div>

                <div className="min-w-0">

                  <p className="text-[10px] text-gray-500">
                    Derni&egrave;re activit&eacute;
                  </p>

                  <p className="text-xs font-semibold text-gray-700 break-words">
                    {online
                      ? 'Active actuellement'
                      : agent.derniere_activite || '-'}
                  </p>

                </div>

              </div>

            </article>

          );
        })}

      </div>

    </section>
  );
}
