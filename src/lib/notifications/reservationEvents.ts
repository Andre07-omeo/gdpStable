
import 'server-only';
import type { PoolConnection, RowDataPacket } from 'mysql2/promise';

type ReservationEvent =
  'created' | 'modified' | 'deleted' |
  'cancelled' | 'extended';

export async function notifyReservationEvent(
  connection: PoolConnection,
  reservationId: number,
  actorId: number,
  action: ReservationEvent,
  previousAgentId?: number,
  previousClientId?: number
): Promise<void> {

  const [rows] = await connection.query<RowDataPacket[]>(
    "SELECT r.id_reservation, r.numero_commande, " +
    "r.id_commercial, r.id_client, " +
    "r.date_debut_campagne, r.date_fin_campagne, " +
    "c.raison_sociale AS client_nom, " +
    "CONCAT_WS(' ', u.prenom, u.nom) AS agent_nom, " +
    "CONCAT_WS(' ', a.prenom, a.nom) AS acteur_nom " +
    "FROM reservation r " +
    "LEFT JOIN client c ON c.id_client = r.id_client " +
    "LEFT JOIN user u ON u.id_user = r.id_commercial " +
    "LEFT JOIN user a ON a.id_user = ? " +
    "WHERE r.id_reservation = ?",
    [actorId, reservationId]
  );

  const r = rows[0];
  if (!r) return;

  const actor = r.acteur_nom || 'Utilisateur';
  const client = r.client_nom || 'Client';
  const agent = r.agent_nom || 'Agent commercial';

  const titles: Record<ReservationEvent, string> = {
    created: 'Nouvelle reservation',
    modified: 'Modification de la reservation',
    deleted: 'Suppression de la reservation',
    cancelled: 'Annulation de la reservation',
    extended: 'Prolongation de la reservation'
  };

  const verbs: Record<ReservationEvent, string> = {
    created: 'creee',
    modified: 'modifiee',
    deleted: 'supprimee',
    cancelled: 'annulee',
    extended: 'prolongee'
  };

  const title = titles[action];

  let message =
    'La reservation du client ' + client +
    ' a ete ' + verbs[action] +
    ' par ' + actor +
    ', pour le compte de l agent ' + agent + '.';

  if (
    previousClientId &&
    previousClientId !== Number(r.id_client)
  ) {
    const [oldClients] =
      await connection.query<RowDataPacket[]>(
        "SELECT raison_sociale FROM client WHERE id_client = ?",
        [previousClientId]
      );

    message += ' Ancien client : ' +
      (oldClients[0]?.raison_sociale || 'Client') + '.';
  }

  const ids = [
    Number(r.id_commercial),
    Number(actorId),
    Number(previousAgentId || r.id_commercial)
  ];

  const [recipients] =
    await connection.query<RowDataPacket[]>(
      action === 'created'
        ? "SELECT id_user FROM user WHERE actif = 1"
        : "SELECT DISTINCT id_user FROM user " +
          "WHERE actif = 1 AND (" +
          "id_user IN (?, ?, ?) OR " +
          "id_user IN (SELECT id_manager FROM " +
          "(SELECT id_manager FROM user " +
          "WHERE id_user IN (?, ?)) AS managers))",
      action === 'created'
        ? []
        : [...ids, ids[0], ids[2]]
    );

  const metadata = JSON.stringify({
    id_reservation: reservationId,
    numero_commande: r.numero_commande,
    id_client: r.id_client,
    id_commercial: r.id_commercial,
    actor_id: actorId,
    action,
    priorite: 'high'
  });

  for (const recipient of recipients) {

    await connection.execute(
      "INSERT INTO notifications " +
      "(id_utilisateur, type, titre, message, " +
      "est_lu, metadata, cree_le) " +
      "VALUES (?, ?, ?, ?, 0, ?, NOW())",
      [
        recipient.id_user,
        'reservation_' + action,
        title,
        message,
        metadata
      ]
    );
  }
}
