import { getAuditPool } from '@/lib/gdpAudit';
import { query } from '@/lib/db';
import { requireGdpServerRole, GdpAccessError } from '@/lib/gdpServerSecurity';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export async function GET(request: Request) {
  try {
    const actor = await requireGdpServerRole(['ADMIN','SUPER_ADMIN'], request);
    const p = new URL(request.url).searchParams;
    const mode = p.get('mode');
    const page = Math.min(100000, Math.max(0, Math.floor(Number(p.get('page')) || 0)));
    const offset = page * 100;
    const search = '%' + (p.get('q') || '').slice(0,150) + '%';
    let rows: any[];
    if (mode === 'notifications') {
      rows = await query(`SELECT n.id_notification AS id, n.type, n.titre, n.message, n.est_lu, n.cree_le, n.id_utilisateur, CONCAT_WS(' ',u.prenom,u.nom) AS destinataire
        FROM notifications n LEFT JOIN user u ON u.id_user=n.id_utilisateur
        WHERE CONCAT_WS(' ',n.titre,n.message,n.type,u.nom,u.prenom,n.id_utilisateur) LIKE ?
        ORDER BY n.cree_le DESC,n.id_notification DESC LIMIT 100 OFFSET ${offset}`, [search]);
    } else if (mode === 'presence') {
      rows = await query(`SELECT u.id_user AS id, CONCAT_WS(' ',u.prenom,u.nom) AS nom,p.code AS profil,u.actif,u.derniere_connexion,
        MAX(s.last_activity) AS derniere_activite,MAX(s.last_interaction) AS derniere_interaction,
        CASE WHEN u.actif=0 THEN 'DESACTIVE' WHEN MAX(CASE WHEN s.disconnected_at IS NULL AND s.last_activity >= NOW(3)-INTERVAL 60 SECOND THEN 1 ELSE 0 END)=0 THEN 'HORS_LIGNE' WHEN MAX(CASE WHEN s.disconnected_at IS NULL AND s.last_activity >= NOW(3)-INTERVAL 60 SECOND AND s.last_interaction >= NOW(3)-INTERVAL 60 SECOND THEN 1 ELSE 0 END)=1 THEN 'EN_LIGNE' ELSE 'INACTIF' END AS etat
        FROM user u JOIN profil p ON p.id_profil=u.id_profil LEFT JOIN user_presence s ON s.id_user=u.id_user
        WHERE CONCAT_WS(' ',u.nom,u.prenom,p.code,u.id_user) LIKE ? GROUP BY u.id_user,u.nom,u.prenom,p.code,u.actif,u.derniere_connexion ORDER BY u.nom,u.id_user LIMIT 100 OFFSET ${offset}`, [search]);
    } else if (mode === 'audit' || mode === 'incidents') {

      // GDP_AUDIT_FIX_V71

      const [rawColumns] = await getAuditPool().query(
        'SHOW COLUMNS FROM audit_log'
      );

      const cols = rawColumns as any[];

      const fields = cols.map(c => String(c.Field));

      const quote = (value: string) => {
        if (!/^[a-zA-Z0-9_]+$/.test(value)) {
          throw new Error('Colonne audit invalide');
        }
        return String.fromCharCode(96) +
          value + String.fromCharCode(96);
      };

      const find = (names: string[]) =>
        names.find(name => fields.includes(name));

      const pk =
        cols.find(c => c.Key === 'PRI')?.Field ||
        find(['id_audit','id_log','id']);

      const date =
        find([
          'created_at',
          'date_action',
          'date_creation',
          'cree_le',
          'timestamp',
          'date_evenement',
          'createdAt',
          'horodatage',
          'date',
          'date_heure',
          'logged_at',
          'event_at'
        ]) ||
        cols.find(c =>
          /timestamp|datetime/i.test(String(c.Type))
        )?.Field;

      const required = [
        'id_user',
        'profil',
        'action',
        'entite',
        'resultat'
      ];

      const missing = required.filter(
        name => !fields.includes(name)
      );

      if (missing.length) {
        throw new Error(
          'Colonnes audit manquantes : ' +
          missing.join(', ')
        );
      }

      const selections = [
        'a.id_user',
        'a.profil',
        'a.action',
        'a.entite',
        'a.resultat',

        fields.includes('id_entite')
          ? 'a.id_entite'
          : 'NULL AS id_entite',

        fields.includes('description')
          ? 'a.description'
          : 'NULL AS description',

        pk
          ? 'a.' + quote(pk) + ' AS id'
          : 'NULL AS id',

        date
          ? 'a.' + quote(date) + ' AS date'
          : 'NULL AS date',

        "CONCAT_WS(' ',u.prenom,u.nom) AS nom"
      ];

      const ordering = [];

      if (date) {
        ordering.push('a.' + quote(date) + ' DESC');
      }

      if (pk && pk !== date) {
        ordering.push('a.' + quote(pk) + ' DESC');
      }

      if (!ordering.length) {
        throw new Error(
          'Aucune colonne de classement audit reconnue'
        );
      }

      const sql = [
        'SELECT ' + selections.join(', '),

        'FROM audit_log a',

        'LEFT JOIN user u ON u.id_user = a.id_user',

        // GDP_COLLATION_FIX_V72

        "WHERE CONCAT_WS(' ',",

        "CONVERT(a.id_user USING utf8mb4) COLLATE utf8mb4_unicode_ci,",

        "CONVERT(a.profil USING utf8mb4) COLLATE utf8mb4_unicode_ci,",

        "CONVERT(a.action USING utf8mb4) COLLATE utf8mb4_unicode_ci,",

        "CONVERT(a.entite USING utf8mb4) COLLATE utf8mb4_unicode_ci,",

        "CONVERT(a.resultat USING utf8mb4) COLLATE utf8mb4_unicode_ci,",

        "CONVERT(u.nom USING utf8mb4) COLLATE utf8mb4_unicode_ci,",

        "CONVERT(u.prenom USING utf8mb4) COLLATE utf8mb4_unicode_ci",

        ") COLLATE utf8mb4_unicode_ci",

        "LIKE CONVERT(? USING utf8mb4) COLLATE utf8mb4_unicode_ci",

        mode === 'incidents'
          ? "AND UPPER(TRIM(CONVERT(a.resultat USING utf8mb4))) COLLATE utf8mb4_unicode_ci NOT IN ('SUCCESS','SUCCES')"
          : '',

        'ORDER BY ' + ordering.join(', '),

        'LIMIT 100 OFFSET ' + offset

      ].join(' ');

      const [auditRows] = await getAuditPool().query(
        sql,
        [search]
      );

      rows = auditRows as any[];

    } else return Response.json({error:'Mode invalide'},{status:400});
    return Response.json({rows,canBackup:actor.profil==='SUPER_ADMIN'},{headers:{'Cache-Control':'private, no-store'}});
  } catch(e) {

    console.error(
      '[GDP SECURITY CENTER]',
      e instanceof Error ? e.message : 'Erreur inconnue'
    );

    return Response.json({error:e instanceof GdpAccessError?e.message:'Lecture indisponible'},{status:e instanceof GdpAccessError?e.status:500}); }
}
