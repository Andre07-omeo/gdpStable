
'use client';

// GDP_FACTURE_OFFICIELLE_V1

export interface GdpFactureLigne {

  id_ligne: number;
  id_face: number;
  id_panneau: number;

  orientation: string;
  type_face: string;
  statut_diffusion: string;

  date_debut: string;
  date_fin: string;

  prix_vente_net: number;
  prix_location_ligne: number;
  prix_impression_ligne: number;
  total_ligne: number;

  panneau: {
    id: number;
    nom: string;
    adresse: string;
  };
}

export interface GdpFactureReservation {

  id_reservation: number;
  numero_commande: string;

  client_nom: string;
  client_email: string;
  client_telephone: string;

  commercial_nom: string;
  commercial_prenom: string;
  commercial_email: string;
  commercial_nom_complet: string;

  date_debut_campagne: string;
  date_fin_campagne: string;

  devise: 'USD' | 'CDF';

  prix_location: number;
  prix_impression: number;
  total_reservation: number;
  prix_saisi: number;

  lignes: GdpFactureLigne[];
}

const cents = (value: number) =>
  Math.round(value * 100);

export function ouvrirFactureOfficielle(
  reservation: GdpFactureReservation
) {

  if (
    !Number.isSafeInteger(reservation.id_reservation) ||
    reservation.id_reservation <= 0
  ) {
    throw new Error('Reservation invalide.');
  }

  if (!reservation.client_nom.trim()) {
    throw new Error('Client obligatoire.');
  }

  if (!['USD', 'CDF'].includes(reservation.devise)) {
    throw new Error('Devise invalide.');
  }

  if (
    !reservation.date_debut_campagne ||
    !reservation.date_fin_campagne ||
    reservation.date_debut_campagne >
      reservation.date_fin_campagne
  ) {
    throw new Error('Dates invalides.');
  }

  if (!reservation.lignes.length) {
    throw new Error('Aucune ligne a facturer.');
  }

  if (
    !Number.isFinite(reservation.prix_location) ||
    reservation.prix_location <= 0 ||
    !Number.isFinite(reservation.prix_impression) ||
    reservation.prix_impression < 0
  ) {
    throw new Error('Montant invalide.');
  }

  let location = 0;
  let impression = 0;

  for (const ligne of reservation.lignes) {

    if (
      !Number.isSafeInteger(ligne.id_ligne) ||
      ligne.id_ligne <= 0 ||
      !Number.isSafeInteger(ligne.id_face) ||
      ligne.id_face <= 0 ||
      !Number.isSafeInteger(ligne.id_panneau) ||
      ligne.id_panneau <= 0
    ) {
      throw new Error('Identifiants de ligne invalides.');
    }

    if (
      !Number.isFinite(ligne.prix_location_ligne) ||
      ligne.prix_location_ligne < 0 ||
      !Number.isFinite(ligne.prix_impression_ligne) ||
      ligne.prix_impression_ligne < 0
    ) {
      throw new Error('Prix de ligne invalide.');
    }

    if (
      !ligne.date_debut ||
      !ligne.date_fin ||
      ligne.date_debut > ligne.date_fin
    ) {
      throw new Error('Periode de ligne invalide.');
    }

    const montantLocation =
      cents(ligne.prix_location_ligne);

    const montantImpression =
      cents(ligne.prix_impression_ligne);

    if (
      cents(ligne.total_ligne) !==
      montantLocation + montantImpression
    ) {
      throw new Error('Total de ligne incoherent.');
    }

    location += montantLocation;
    impression += montantImpression;
  }

  if (
    location !== cents(reservation.prix_location) ||
    impression !== cents(reservation.prix_impression)
  ) {
    throw new Error('Montants des lignes incoherents.');
  }

  const total = (location + impression) / 100;

  const data = {
    ...reservation,
    prix_saisi: total,
    total_reservation: total
  };

  const payload = {
    generated_at: new Date().toISOString(),
    devise: data.devise,
    devise_principale: data.devise,
    devises_utilisees: [data.devise],
    client_nom: data.client_nom,
    commercial_nom_complet:
      data.commercial_nom_complet,
    commercial_email:
      data.commercial_email,
    reservations: [data]
  };

  // Nettoyage des anciennes donnees de facturation.

  for (const key of [
    'proformat_data',
    'proformat_selected_reservations',
    'proformat_client_nom',
    'proformat_devise',
    'last_facture_id',
    'last_facture_numero'
  ]) {
    localStorage.removeItem(key);
  }

  // Transmission au modele officiel existant.

  localStorage.setItem(
    'proformat_data',
    JSON.stringify(payload)
  );

  localStorage.setItem(
    'proformat_selected_reservations',
    JSON.stringify([data])
  );

  localStorage.setItem(
    'proformat_client_nom',
    data.client_nom
  );

  localStorage.setItem(
    'proformat_devise',
    data.devise
  );

  sessionStorage.setItem(
    'gdp_official_autoprint',
    JSON.stringify({
      createdAt: Date.now(),
      reservationId: data.id_reservation
    })
  );

  window.location.assign(
    '/dashboard/commercial/proformat/preview'
  );
}
