-- CreateTable
CREATE TABLE `links` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER UNSIGNED NOT NULL,
    `slug` VARCHAR(50) NOT NULL,
    `target_url` VARCHAR(2048) NOT NULL,
    `title` VARCHAR(200) NULL,
    `password_hash` VARCHAR(255) NULL,
    `starts_at` DATETIME(3) NULL,
    `expires_at` DATETIME(3) NULL,
    `status` ENUM('ACTIVE', 'DISABLED', 'ARCHIVED', 'BLOCKED') NOT NULL DEFAULT 'ACTIVE',
    `click_count` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `links_slug_key`(`slug`),
    INDEX `links_user_id_status_created_at_idx`(`user_id`, `status`, `created_at`),
    INDEX `links_user_id_created_at_idx`(`user_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `link_changes` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `link_id` INTEGER UNSIGNED NOT NULL,
    `user_id` INTEGER UNSIGNED NOT NULL,
    `old_url` VARCHAR(2048) NOT NULL,
    `new_url` VARCHAR(2048) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `link_changes_link_id_created_at_idx`(`link_id`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `clicks` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `link_id` INTEGER UNSIGNED NOT NULL,
    `clicked_at` DATETIME(3) NOT NULL,
    `visitor_hash` CHAR(32) NOT NULL,
    `referrer_host` VARCHAR(191) NULL,
    `utm_source` VARCHAR(100) NULL,
    `country` CHAR(2) NULL,
    `city` VARCHAR(100) NULL,
    `device` VARCHAR(20) NOT NULL,
    `os` VARCHAR(40) NULL,
    `browser` VARCHAR(40) NULL,
    `is_bot` BOOLEAN NOT NULL,

    INDEX `clicks_link_id_clicked_at_idx`(`link_id`, `clicked_at`),
    INDEX `clicks_clicked_at_idx`(`clicked_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `daily_salts` (
    `day` CHAR(10) NOT NULL,
    `salt` CHAR(64) NOT NULL,

    PRIMARY KEY (`day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `links` ADD CONSTRAINT `links_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `link_changes` ADD CONSTRAINT `link_changes_link_id_fkey` FOREIGN KEY (`link_id`) REFERENCES `links`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `link_changes` ADD CONSTRAINT `link_changes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

