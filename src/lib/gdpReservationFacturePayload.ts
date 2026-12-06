
import 'server-only';

import type { PoolConnection } from 'mysql2/promise';

export async function gdpReservationFacturePayload(
  connection: PoolConnection,
  reservationId: number,
  periode?: {
    debut: string;
    fin: string;
    montant: number;
    devise: 'CDF' | 'USD';
  }
) {

  const [rows] = await connection.query(
    `SELECT
        r.id_reservation,
        r.numero_commande,
        r.id_client,
        r.id_commercial,
        r.statut,
        c.raison_sociale AS client_nom,
        c.email_facturation AS client_email,
        c.telephone AS client_telephone,
        u.nom AS commercial_nom,
        u.prenom AS commercial_prenom,
        u.email AS commercial_email,
        lr.id_ligne,
        lr.id_face,
        lr.prix_vente_net,
        lr.statut_diffusion,
        DATE_FORMAT(lr.date_debut, '%Y-%m-%d') AS date_debut,
        DATE_FORMAT(lr.date_fin, '%Y-%m-%d') AS date_fin,
        p.id_panneau,
        p.nom AS panneau_nom,
        p.adresse AS panneau_adresse,
        f.orientation,
        tf.libelle AS type_face
      FROM reservation r
      JOIN client c ON c.id_client = r.id_client
      JOIN user u ON u.id_user = r.id_commercial
      JOIN ligne_reservation lr
        ON lr.id_reservation = r.id_reservation
      JOIN face f ON f.id_face = lr.id_face
      JOIN panneau p ON p.id_panneau = f.id_panneau
      LEFT JOIN type_face tf
        ON tf.id_type_face = f.id_type_face
      WHERE r.id_reservation = ?
      ORDER BY lr.id_ligne`,
    [reservationId]
  );

  const records = rows as any[];

  if (records.length !== 1) {
    throw new Error(
      'Facturation automatique : une seule face est actuellement prise en charge.'
    );
  }

  const r = records[0];

  const montant = Number(
    periode?.montant ?? r.prix_vente_net
  );

  if (!Number.isFinite(montant) || montant <= 0) {
    throw new Error('Montant de facture invalide.');
  }

  const devise = periode?.devise || 'CDF';

  const debut = periode?.debut || r.date_debut;
  const fin = periode?.fin || r.date_fin;

  if (!debut || !fin || debut > fin) {
    throw new Error('Periode de facturation invalide.');
  }

  return {

    id_reservation: Number(r.id_reservation),
    numero_commande: r.numero_commande || '',
    id_client: Number(r.id_client),
    id_commercial: Number(r.id_commercial),

    client_nom: r.client_nom || '',
    client_email: r.client_email || '',
    client_telephone: r.client_telephone || '',

    commercial_nom: r.commercial_nom || '',
    commercial_prenom: r.commercial_prenom || '',
    commercial_email: r.commercial_email || '',

    commercial_nom_complet: [
      r.commercial_prenom,
      r.commercial_nom
    ].filter(Boolean).join(' '),

    date_debut_campagne: debut,
    date_fin_campagne: fin,

    devise,

    prix_location: montant,
    prix_impression: 0,
    prix_saisi: montant,
    total_reservation: montant,

    statut: r.statut,

    lignes: [{
      id_ligne: Number(r.id_ligne),
      id_face: Number(r.id_face),
      id_panneau: Number(r.id_panneau),

      orientation: r.orientation || '',
      type_face: r.type_face || '',
      statut_diffusion: r.statut_diffusion || '',

      date_debut: debut,
      date_fin: fin,

      prix_vente_net: montant,
      prix_location_ligne: montant,
      prix_impression_ligne: 0,
      total_ligne: montant,

      panneau: {
        id: Number(r.id_panneau),
        nom: r.panneau_nom || '',
        adresse: r.panneau_adresse || ''
      }
    }]
  };
}
