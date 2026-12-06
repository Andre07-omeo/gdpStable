/**
 * JWT_SECRET doit être configuré dans l'environnement du serveur.
 * Aucun secret de démonstration n'est utilisé en cas d'oubli.
 */
export function getJwtSecret(): string | null {
  const secret = process.env.JWT_SECRET?.trim();
  return secret ? secret : null;
}
