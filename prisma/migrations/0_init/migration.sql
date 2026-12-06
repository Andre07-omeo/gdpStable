-- CreateTable
CREATE TABLE `audit_log` (
    `id_audit` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_user` BIGINT NULL,
    `profil` VARCHAR(80) NULL,
    `action` VARCHAR(100) NOT NULL,
    `entite` VARCHAR(100) NOT NULL,
    `id_entite` VARCHAR(100) NULL,
    `ancienne_valeur` LONGTEXT NULL,
    `nouvelle_valeur` LONGTEXT NULL,
    `resultat` VARCHAR(30) NOT NULL DEFAULT 'SUCCESS',
    `description` TEXT NULL,
    `date_action` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `idx_audit_action`(`action` ASC),
    INDEX `idx_audit_date`(`date_action` ASC),
    INDEX `idx_audit_entite`(`entite` ASC, `id_entite` ASC),
    INDEX `idx_audit_user`(`id_user` ASC),
    PRIMARY KEY (`id_audit` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `client` (
    `id_client` INTEGER NOT NULL AUTO_INCREMENT,
    `raison_sociale` VARCHAR(255) NULL,
    `siret` VARCHAR(50) NULL,
    `adresse` VARCHAR(500) NULL,
    `code_postal` VARCHAR(20) NULL,
    `ville` VARCHAR(255) NULL,
    `telephone` VARCHAR(50) NULL,
    `email_facturation` VARCHAR(255) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `province` VARCHAR(255) NULL,

    INDEX `client_siret_key`(`siret` ASC),
    PRIMARY KEY (`id_client` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `commune` (
    `id_commune` INTEGER NOT NULL AUTO_INCREMENT,
    `district_id` INTEGER NULL,
    `ville_id` INTEGER NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `nom` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `commune_code_key`(`code` ASC),
    INDEX `commune_ville_id_fkey`(`ville_id` ASC),
    INDEX `idx_commune_district`(`district_id` ASC),
    PRIMARY KEY (`id_commune` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `deployments` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `version` VARCHAR(20) NOT NULL,
    `build_number` INTEGER NOT NULL,
    `branch` VARCHAR(100) NULL,
    `commit_hash` VARCHAR(40) NULL,
    `commit_message` TEXT NULL,
    `commit_author` VARCHAR(150) NULL,
    `environment` ENUM('development', 'staging', 'production') NULL DEFAULT 'staging',
    `status` ENUM('pending', 'approved', 'deploying', 'deployed', 'failed', 'rolled_back') NULL DEFAULT 'pending',
    `approved_by` VARCHAR(150) NULL,
    `approved_at` DATETIME(0) NULL,
    `deployed_at` DATETIME(0) NULL,
    `duration_seconds` INTEGER NULL,
    `size_bytes` BIGINT NULL,
    `server_host` VARCHAR(100) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_created`(`created_at` ASC),
    INDEX `idx_env`(`environment` ASC),
    INDEX `idx_status`(`status` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `districts` (
    `id_district` INTEGER NOT NULL AUTO_INCREMENT,
    `province_id` INTEGER NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `nom` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_district_code`(`code` ASC),
    INDEX `idx_district_province`(`province_id` ASC),
    PRIMARY KEY (`id_district` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `face` (
    `id_face` INTEGER NOT NULL AUTO_INCREMENT,
    `id_panneau` INTEGER NOT NULL,
    `id_type_face` INTEGER NOT NULL,
    `orientation` VARCHAR(20) NULL,
    `est_active` BOOLEAN NULL DEFAULT true,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `a_probleme` BOOLEAN NULL DEFAULT false,
    `date_probleme` DATETIME(0) NULL,
    `raison_probleme` TEXT NULL,

    INDEX `face_id_type_face_fkey`(`id_type_face` ASC),
    INDEX `idx_panneau`(`id_panneau` ASC),
    PRIMARY KEY (`id_face` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `facture` (
    `id_facture` INTEGER NOT NULL AUTO_INCREMENT,
    `numero_facture` VARCHAR(100) NOT NULL,
    `id_client` INTEGER NOT NULL,
    `id_commercial` INTEGER NULL,
    `date_creation` DATETIME(0) NULL,
    `date_facture` DATE NULL,
    `date_echeance` DATE NULL,
    `type_document` ENUM('proformat', 'facture', 'avoir') NULL DEFAULT 'facture',
    `statut` ENUM('brouillon', 'envoye', 'paye', 'annule') NULL DEFAULT 'brouillon',
    `mode_paiement` ENUM('comptant', 'tranche') NULL DEFAULT 'comptant',
    `nombre_tranches` INTEGER NULL DEFAULT 1,
    `total_ht` DECIMAL(12, 2) NULL,
    `total_ttc` DECIMAL(12, 2) NULL,
    `devise` VARCHAR(3) NOT NULL DEFAULT 'CDF',
    `total_ht_cdf` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `total_ht_usd` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `total_ttc_cdf` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `total_ttc_usd` DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    `devises_utilisees` VARCHAR(20) NOT NULL DEFAULT 'CDF',
    `remise` DECIMAL(12, 2) NULL,
    `montant_remise` DECIMAL(12, 2) NULL,
    `montant_par_tranche` DECIMAL(12, 2) NULL,
    `notes` TEXT NULL,
    `conditions_paiement` TEXT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NULL,
    `id_comptable_validation` INTEGER NULL,
    `date_validation` DATETIME(0) NULL,
    `date_rejet` DATETIME(0) NULL,
    `motif_rejet` TEXT NULL,

    INDEX `fk_facture_id_commercial`(`id_commercial` ASC),
    INDEX `id_client`(`id_client` ASC),
    UNIQUE INDEX `numero_facture`(`numero_facture` ASC),
    PRIMARY KEY (`id_facture` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `facture_historique` (
    `id_historique` INTEGER NOT NULL AUTO_INCREMENT,
    `id_facture` INTEGER NOT NULL,
    `action` VARCHAR(100) NULL,
    `ancien_statut` VARCHAR(50) NULL,
    `nouveau_statut` VARCHAR(50) NULL,
    `description` TEXT NULL,
    `id_utilisateur` INTEGER NULL,
    `date_action` DATETIME(0) NULL,

    INDEX `fk_facture_historique_id_facture`(`id_facture` ASC),
    PRIMARY KEY (`id_historique` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `facture_ligne` (
    `id_ligne_facture` INTEGER NOT NULL AUTO_INCREMENT,
    `id_facture` INTEGER NOT NULL,
    `id_reservation` INTEGER NULL,
    `id_face` INTEGER NULL,
    `id_panneau` INTEGER NULL,
    `libelle` VARCHAR(500) NULL,
    `quantite` INTEGER NULL DEFAULT 1,
    `prix_unitaire` DECIMAL(12, 2) NULL,
    `devise` VARCHAR(3) NOT NULL DEFAULT 'CDF',
    `total_ligne` DECIMAL(12, 2) NULL,
    `date_debut` DATE NULL,
    `date_fin` DATE NULL,
    `duree_mois` INTEGER NULL,
    `remise_ligne` DECIMAL(12, 2) NULL,
    `created_at` DATETIME(0) NULL,

    INDEX `fk_facture_ligne_id_face`(`id_face` ASC),
    INDEX `fk_facture_ligne_id_panneau`(`id_panneau` ASC),
    INDEX `id_facture`(`id_facture` ASC),
    INDEX `id_reservation`(`id_reservation` ASC),
    PRIMARY KEY (`id_ligne_facture` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `facture_tranche` (
    `id_tranche` INTEGER NOT NULL AUTO_INCREMENT,
    `id_facture` INTEGER NOT NULL,
    `numero_tranche` INTEGER NULL,
    `montant` DECIMAL(12, 2) NULL,
    `date_echeance` DATE NULL,
    `date_paiement` DATE NULL,
    `statut` ENUM('en_attente', 'paye', 'retard') NULL DEFAULT 'en_attente',
    `reference_paiement` VARCHAR(255) NULL,
    `mode_paiement` ENUM('especes', 'cheque', 'virement', 'carte', 'mobile_money') NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    INDEX `fk_facture_tranche_id_facture`(`id_facture` ASC),
    PRIMARY KEY (`id_tranche` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `gdp_facturation_operation` (
    `id_reservation` INTEGER NOT NULL,
    `id_acteur` BIGINT NOT NULL,
    `operation_type` VARCHAR(20) NOT NULL,
    `payload_json` LONGTEXT NOT NULL,
    `mode_paiement` VARCHAR(20) NOT NULL DEFAULT 'comptant',
    `id_facture` BIGINT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`id_reservation` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `gdp_revoked_sessions` (
    `token_hash` CHAR(64) NOT NULL,
    `id_user` BIGINT UNSIGNED NOT NULL,
    `revoked_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expires_at` DATETIME(3) NOT NULL,
    `reason` VARCHAR(50) NOT NULL DEFAULT 'LOGOUT',

    INDEX `idx_revoked_expiration`(`expires_at` ASC),
    INDEX `idx_revoked_user`(`id_user` ASC),
    PRIMARY KEY (`token_hash` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `historique_reservation` (
    `id_historique` INTEGER NOT NULL AUTO_INCREMENT,
    `id_reservation` INTEGER NULL,
    `id_client` INTEGER NULL,
    `id_commercial` INTEGER NULL,
    `id_chef_validation` INTEGER NULL,
    `id_chef_commercial` INTEGER NULL,
    `id_superviseur` INTEGER NULL,
    `validation_chef_commercial` BOOLEAN NULL,
    `validation_superviseur` BOOLEAN NULL,
    `date_validation_chef` DATETIME(0) NULL,
    `date_validation_superviseur` DATETIME(0) NULL,
    `numero_commande` VARCHAR(100) NULL,
    `date_creation` DATETIME(0) NULL,
    `date_debut_campagne` DATE NULL,
    `date_fin_campagne` DATE NULL,
    `date_expiration` DATETIME(0) NULL,
    `statut` VARCHAR(50) NULL,
    `est_verrouille` BOOLEAN NULL,
    `date_verrouillage` DATETIME(0) NULL,
    `notes` TEXT NULL,
    `photoCampagneUrl` VARCHAR(500) NULL,
    `photo_metadata` LONGTEXT NULL,
    `photo_latitude` DECIMAL(10, 8) NULL,
    `photo_longitude` DECIMAL(11, 8) NULL,
    `date_upload_photo` DATETIME(0) NULL,
    `date_deplacement` DATETIME(0) NULL,
    `motif_deplacement` TEXT NULL,
    `ancien_statut` VARCHAR(50) NULL,
    `nouveau_statut` VARCHAR(50) NULL,
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,

    INDEX `idx_date_deplacement`(`date_deplacement` ASC),
    INDEX `idx_id_reservation`(`id_reservation` ASC),
    INDEX `idx_statut`(`statut` ASC),
    PRIMARY KEY (`id_historique` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `hosted_applications` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(150) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `description` TEXT NULL,
    `domain` VARCHAR(255) NULL,
    `port` INTEGER NULL,
    `framework` VARCHAR(50) NULL,
    `language` VARCHAR(50) NULL,
    `status` ENUM('running', 'stopped', 'building', 'crashed', 'maintenance') NULL DEFAULT 'running',
    `current_version` VARCHAR(20) NULL,
    `cpu_usage` DECIMAL(5, 2) NULL DEFAULT 0.00,
    `memory_usage` BIGINT NULL DEFAULT 0,
    `disk_usage` BIGINT NULL DEFAULT 0,
    `uptime_seconds` BIGINT NULL DEFAULT 0,
    `last_deploy` DATETIME(0) NULL,
    `deployed_by` VARCHAR(150) NULL,
    `git_repo` VARCHAR(255) NULL,
    `git_branch` VARCHAR(100) NULL,
    `ssl_enabled` BOOLEAN NULL DEFAULT false,
    `auto_deploy` BOOLEAN NULL DEFAULT false,
    `coolify_app_id` VARCHAR(100) NULL,
    `created_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `slug`(`slug` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ligne_reservation` (
    `id_ligne` INTEGER NOT NULL AUTO_INCREMENT,
    `id_reservation` INTEGER NOT NULL,
    `id_face` INTEGER NOT NULL,
    `date_debut` DATE NULL,
    `date_fin` DATE NULL,
    `prix_vente_net` DECIMAL(12, 2) NULL,
    `statut_diffusion` VARCHAR(50) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_face`(`id_face` ASC),
    INDEX `idx_reservation`(`id_reservation` ASC),
    PRIMARY KEY (`id_ligne` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications` (
    `id_notification` INTEGER NOT NULL AUTO_INCREMENT,
    `id_utilisateur` INTEGER NOT NULL,
    `type` VARCHAR(50) NULL DEFAULT 'info',
    `titre` VARCHAR(255) NULL,
    `message` TEXT NULL,
    `lien` VARCHAR(500) NULL,
    `est_lu` BOOLEAN NULL DEFAULT false,
    `metadata` LONGTEXT NULL,
    `cree_le` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `lu_le` DATETIME(0) NULL,

    INDEX `idx_cree_le`(`cree_le` ASC),
    INDEX `idx_type`(`type` ASC),
    INDEX `idx_user`(`id_utilisateur` ASC),
    INDEX `idx_user_lu`(`id_utilisateur` ASC, `est_lu` ASC),
    PRIMARY KEY (`id_notification` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notifications_backup` (
    `id_notification` INTEGER NOT NULL AUTO_INCREMENT,
    `id_utilisateur` INTEGER NOT NULL,
    `type` VARCHAR(50) NULL,
    `message` TEXT NULL,
    `lien` VARCHAR(500) NULL,
    `est_lu` BOOLEAN NULL DEFAULT false,
    `created_at` DATETIME(0) NULL,
    `titre` VARCHAR(255) NULL,
    `metadata` LONGTEXT NULL,

    PRIMARY KEY (`id_notification` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `panneau` (
    `id_panneau` INTEGER NOT NULL AUTO_INCREMENT,
    `nom` VARCHAR(255) NULL,
    `adresse` VARCHAR(500) NULL,
    `latitude` DECIMAL(10, 8) NULL,
    `longitude` DECIMAL(11, 8) NULL,
    `etat` VARCHAR(50) NULL DEFAULT 'Actif',
    `created_at` DATETIME(0) NULL,
    `updated_at` DATETIME(0) NULL,
    `commune` VARCHAR(255) NULL,
    `province` VARCHAR(255) NULL,
    `ville` VARCHAR(255) NULL,
    `date_probleme` DATETIME(0) NULL,
    `raison_probleme` TEXT NULL,
    `pays_id` INTEGER NULL,
    `province_id` INTEGER NULL,
    `ville_id` INTEGER NULL,
    `commune_id` INTEGER NULL,
    `created_by` INTEGER NULL,
    `precision_gps` DECIMAL(10, 2) NULL,
    `date_creation` DATETIME(0) NULL,
    `dimension` VARCHAR(50) NULL,

    PRIMARY KEY (`id_panneau` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_reset_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_user` INTEGER NOT NULL,
    `token_hash` VARCHAR(255) NOT NULL,
    `expires_at` DATETIME(0) NOT NULL,
    `used` BOOLEAN NULL DEFAULT false,
    `created_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_token`(`token_hash` ASC),
    INDEX `idx_user`(`id_user` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pays` (
    `id_pays` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `nom` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `pays_code_key`(`code` ASC),
    PRIMARY KEY (`id_pays` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `profil` (
    `id_profil` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `libelle` VARCHAR(255) NOT NULL,
    `permissions` LONGTEXT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `niveauHierarchique` INTEGER NULL,

    UNIQUE INDEX `profil_code_key`(`code` ASC),
    PRIMARY KEY (`id_profil` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `province` (
    `id_province` INTEGER NOT NULL AUTO_INCREMENT,
    `pays_id` INTEGER NOT NULL,
    `code` VARCHAR(50) NOT NULL,
    `nom` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `province_code_key`(`code` ASC),
    INDEX `province_pays_id_fkey`(`pays_id` ASC),
    PRIMARY KEY (`id_province` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `push_deliveries` (
    `id_delivery` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_notification` INTEGER NOT NULL,
    `id_subscription` BIGINT UNSIGNED NOT NULL,
    `statut` VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    `tentatives` INTEGER NOT NULL DEFAULT 0,
    `derniere_tentative` DATETIME(0) NULL,
    `prochaine_tentative` DATETIME(0) NULL,
    `date_envoi` DATETIME(0) NULL,
    `erreur` TEXT NULL,
    `created_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_delivery_status`(`statut` ASC, `prochaine_tentative` ASC),
    UNIQUE INDEX `uk_notification_device`(`id_notification` ASC, `id_subscription` ASC),
    PRIMARY KEY (`id_delivery` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `push_subscriptions` (
    `id_subscription` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_user` INTEGER NOT NULL,
    `endpoint` TEXT NOT NULL,
    `endpoint_hash` CHAR(64) NOT NULL,
    `p256dh` VARCHAR(255) NOT NULL,
    `auth` VARCHAR(255) NOT NULL,
    `session_hash` CHAR(64) NOT NULL,
    `appareil` VARCHAR(255) NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_push_session`(`session_hash` ASC),
    INDEX `idx_push_user`(`id_user` ASC, `actif` ASC),
    UNIQUE INDEX `uk_endpoint_hash`(`endpoint_hash` ASC),
    PRIMARY KEY (`id_subscription` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reservation` (
    `id_reservation` INTEGER NOT NULL AUTO_INCREMENT,
    `id_client` INTEGER NOT NULL,
    `id_commercial` INTEGER NOT NULL,
    `id_chef_validation` INTEGER NULL,
    `id_chef_commercial` INTEGER NULL,
    `id_superviseur` INTEGER NULL,
    `validation_chef_commercial` BOOLEAN NULL DEFAULT false,
    `validation_superviseur` BOOLEAN NULL DEFAULT false,
    `date_validation_chef` DATETIME(0) NULL,
    `date_validation_superviseur` DATETIME(0) NULL,
    `numero_commande` VARCHAR(100) NOT NULL,
    `date_creation` DATETIME(0) NULL,
    `date_debut_campagne` DATE NULL,
    `date_fin_campagne` DATE NULL,
    `statut` VARCHAR(50) NULL,
    `est_verrouille` BOOLEAN NULL DEFAULT false,
    `date_verrouillage` DATETIME(0) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `date_expiration` DATETIME(0) NULL,
    `photoCampagneUrl` VARCHAR(500) NULL,
    `photo_metadata` LONGTEXT NULL,
    `photo_latitude` DECIMAL(10, 8) NULL,
    `photo_longitude` DECIMAL(11, 8) NULL,
    `date_upload_photo` DATETIME(0) NULL,
    `videoCampagneUrl` VARCHAR(500) NULL,

    INDEX `idx_client`(`id_client` ASC),
    INDEX `idx_commercial`(`id_commercial` ASC),
    INDEX `idx_date_expiration`(`date_expiration` ASC),
    INDEX `idx_id_chef_commercial`(`id_chef_commercial` ASC),
    INDEX `idx_id_superviseur`(`id_superviseur` ASC),
    INDEX `idx_validation_chef`(`validation_chef_commercial` ASC),
    INDEX `idx_validation_superviseur`(`validation_superviseur` ASC),
    INDEX `reservation_id_chef_validation_fkey`(`id_chef_validation` ASC),
    UNIQUE INDEX `reservation_numero_commande_key`(`numero_commande` ASC),
    PRIMARY KEY (`id_reservation` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `server_access` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `service_type` ENUM('ssh', 'coolify', 'hosting_panel', 'database', 'cdn', 'dns') NOT NULL,
    `service_name` VARCHAR(150) NOT NULL,
    `url` VARCHAR(500) NULL,
    `host` VARCHAR(255) NULL,
    `port` INTEGER NULL,
    `username` VARCHAR(150) NULL,
    `email` VARCHAR(255) NULL,
    `provider` VARCHAR(100) NULL,
    `notes` TEXT NULL,
    `admin_email` VARCHAR(255) NULL,
    `is_active` BOOLEAN NULL DEFAULT true,
    `created_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `type_face` (
    `id_type_face` INTEGER NOT NULL AUTO_INCREMENT,
    `libelle` VARCHAR(255) NOT NULL,
    `hauteur_cm` INTEGER NULL,
    `largeur_cm` INTEGER NULL,
    `est_scroller` BOOLEAN NULL DEFAULT false,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `type_face_libelle_key`(`libelle` ASC),
    PRIMARY KEY (`id_type_face` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `update_history` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `deployment_id` INTEGER NULL,
    `action` ENUM('initiated', 'approved', 'rejected', 'deployed', 'rolled_back', 'failed') NOT NULL,
    `performed_by` VARCHAR(255) NULL,
    `performed_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `details` TEXT NULL,

    INDEX `idx_deployment`(`deployment_id` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user` (
    `id_user` INTEGER NOT NULL AUTO_INCREMENT,
    `id_profil` INTEGER NOT NULL,
    `id_manager` INTEGER NULL,
    `nom` VARCHAR(255) NULL,
    `prenom` VARCHAR(255) NULL,
    `sexe` VARCHAR(20) NULL,
    `adresse` VARCHAR(500) NULL,
    `code_postal` VARCHAR(20) NULL,
    `telephone` VARCHAR(50) NULL,
    `departement` VARCHAR(255) NULL,
    `fonction` VARCHAR(255) NULL,
    `email` VARCHAR(255) NOT NULL,
    `mot_de_passe_hash` VARCHAR(255) NOT NULL,
    `actif` BOOLEAN NOT NULL DEFAULT true,
    `derniere_connexion` DATETIME(0) NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `commune_id` INTEGER NULL,
    `province_id` INTEGER NULL,
    `ville_id` INTEGER NULL,
    `zone_niveau` VARCHAR(50) NULL,
    `zone_travail` VARCHAR(255) NULL,
    `ville_nom` VARCHAR(255) NULL,

    UNIQUE INDEX `USER_email_key`(`email` ASC),
    INDEX `idx_manager`(`id_manager` ASC),
    INDEX `user_commune_id_fkey`(`commune_id` ASC),
    INDEX `user_id_profil_fkey`(`id_profil` ASC),
    INDEX `user_province_id_fkey`(`province_id` ASC),
    INDEX `user_ville_id_fkey`(`ville_id` ASC),
    PRIMARY KEY (`id_user` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_login_history` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `id_user` INTEGER NOT NULL,
    `ip_address` VARCHAR(50) NULL,
    `user_agent` VARCHAR(500) NULL,
    `logged_at` DATETIME(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `idx_user`(`id_user` ASC),
    PRIMARY KEY (`id` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `user_presence` (
    `id_presence` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `id_user` BIGINT NOT NULL,
    `session_id` CHAR(64) NOT NULL,
    `connected_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `last_activity` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `disconnected_at` DATETIME(3) NULL,
    `last_interaction` DATETIME(3) NULL,

    INDEX `idx_presence_activity`(`last_activity` ASC),
    INDEX `idx_presence_user`(`id_user` ASC),
    UNIQUE INDEX `uk_presence_session`(`session_id` ASC),
    PRIMARY KEY (`id_presence` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ville` (
    `id_ville` INTEGER NOT NULL AUTO_INCREMENT,
    `province_id` INTEGER NOT NULL,
    `code` VARCHAR(50) NULL,
    `nom` VARCHAR(255) NOT NULL,
    `created_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),

    UNIQUE INDEX `ville_code_key`(`code` ASC),
    INDEX `ville_province_id_fkey`(`province_id` ASC),
    PRIMARY KEY (`id_ville` ASC)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `commune` ADD CONSTRAINT `commune_district_id_fkey` FOREIGN KEY (`district_id`) REFERENCES `districts`(`id_district`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `commune` ADD CONSTRAINT `commune_ville_id_fkey` FOREIGN KEY (`ville_id`) REFERENCES `ville`(`id_ville`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `districts` ADD CONSTRAINT `districts_province_id_fkey` FOREIGN KEY (`province_id`) REFERENCES `province`(`id_province`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `face` ADD CONSTRAINT `face_id_panneau_fkey` FOREIGN KEY (`id_panneau`) REFERENCES `panneau`(`id_panneau`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `face` ADD CONSTRAINT `face_id_type_face_fkey` FOREIGN KEY (`id_type_face`) REFERENCES `type_face`(`id_type_face`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `facture` ADD CONSTRAINT `fk_facture_id_client` FOREIGN KEY (`id_client`) REFERENCES `client`(`id_client`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `facture` ADD CONSTRAINT `fk_facture_id_commercial` FOREIGN KEY (`id_commercial`) REFERENCES `user`(`id_user`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `facture_historique` ADD CONSTRAINT `fk_facture_historique_id_facture` FOREIGN KEY (`id_facture`) REFERENCES `facture`(`id_facture`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `facture_ligne` ADD CONSTRAINT `fk_facture_ligne_id_face` FOREIGN KEY (`id_face`) REFERENCES `face`(`id_face`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `facture_ligne` ADD CONSTRAINT `fk_facture_ligne_id_facture` FOREIGN KEY (`id_facture`) REFERENCES `facture`(`id_facture`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `facture_ligne` ADD CONSTRAINT `fk_facture_ligne_id_panneau` FOREIGN KEY (`id_panneau`) REFERENCES `panneau`(`id_panneau`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `facture_tranche` ADD CONSTRAINT `fk_facture_tranche_id_facture` FOREIGN KEY (`id_facture`) REFERENCES `facture`(`id_facture`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `gdp_facturation_operation` ADD CONSTRAINT `fk_gdp_billing_reservation` FOREIGN KEY (`id_reservation`) REFERENCES `reservation`(`id_reservation`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `ligne_reservation` ADD CONSTRAINT `ligne_reservation_id_face_fkey` FOREIGN KEY (`id_face`) REFERENCES `face`(`id_face`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `ligne_reservation` ADD CONSTRAINT `ligne_reservation_id_reservation_fkey` FOREIGN KEY (`id_reservation`) REFERENCES `reservation`(`id_reservation`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_id_user_fkey` FOREIGN KEY (`id_utilisateur`) REFERENCES `user`(`id_user`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_ibfk_1` FOREIGN KEY (`id_user`) REFERENCES `user`(`id_user`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `province` ADD CONSTRAINT `province_pays_id_fkey` FOREIGN KEY (`pays_id`) REFERENCES `pays`(`id_pays`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `reservation` ADD CONSTRAINT `reservation_id_chef_validation_fkey` FOREIGN KEY (`id_chef_validation`) REFERENCES `user`(`id_user`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `reservation` ADD CONSTRAINT `reservation_id_client_fkey` FOREIGN KEY (`id_client`) REFERENCES `client`(`id_client`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `reservation` ADD CONSTRAINT `reservation_id_commercial_fkey` FOREIGN KEY (`id_commercial`) REFERENCES `user`(`id_user`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `update_history` ADD CONSTRAINT `fk_update_history_deployment` FOREIGN KEY (`deployment_id`) REFERENCES `deployments`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `user` ADD CONSTRAINT `user_commune_id_fkey` FOREIGN KEY (`commune_id`) REFERENCES `commune`(`id_commune`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `user` ADD CONSTRAINT `user_id_manager_fkey` FOREIGN KEY (`id_manager`) REFERENCES `user`(`id_user`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `user` ADD CONSTRAINT `user_id_profil_fkey` FOREIGN KEY (`id_profil`) REFERENCES `profil`(`id_profil`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `user` ADD CONSTRAINT `user_province_id_fkey` FOREIGN KEY (`province_id`) REFERENCES `province`(`id_province`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `user` ADD CONSTRAINT `user_ville_id_fkey` FOREIGN KEY (`ville_id`) REFERENCES `ville`(`id_ville`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `user_login_history` ADD CONSTRAINT `user_login_history_ibfk_1` FOREIGN KEY (`id_user`) REFERENCES `user`(`id_user`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `ville` ADD CONSTRAINT `ville_province_id_fkey` FOREIGN KEY (`province_id`) REFERENCES `province`(`id_province`) ON DELETE RESTRICT ON UPDATE RESTRICT;
