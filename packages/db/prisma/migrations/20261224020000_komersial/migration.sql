-- AlterTable
ALTER TABLE `links` ADD COLUMN `blocked_reason` VARCHAR(200) NULL,
    ADD COLUMN `checked_at` DATETIME(3) NULL;

-- AlterTable
ALTER TABLE `user_tokens` MODIFY `type` ENUM('INVITE', 'SIGNUP', 'RESET_PASSWORD') NOT NULL;

-- AlterTable
ALTER TABLE `users` ADD COLUMN `plan` ENUM('FREE', 'PRO', 'BISNIS') NOT NULL DEFAULT 'FREE',
    ADD COLUMN `plan_expires_at` DATETIME(3) NULL,
    ADD COLUMN `terms_accepted_at` DATETIME(3) NULL;

-- CreateTable
CREATE TABLE `orders` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER UNSIGNED NOT NULL,
    `plan` ENUM('FREE', 'PRO', 'BISNIS') NOT NULL,
    `months` TINYINT UNSIGNED NOT NULL,
    `amount` INTEGER UNSIGNED NOT NULL,
    `unique_code` SMALLINT UNSIGNED NOT NULL,
    `status` ENUM('PENDING', 'WAITING', 'PAID', 'REJECTED', 'CANCELED') NOT NULL DEFAULT 'PENDING',
    `sender_name` VARCHAR(100) NULL,
    `note` VARCHAR(300) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `paid_at` DATETIME(3) NULL,
    `approved_by_id` INTEGER UNSIGNED NULL,

    INDEX `orders_user_id_created_at_idx`(`user_id`, `created_at`),
    INDEX `orders_status_created_at_idx`(`status`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `reports` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `link_id` INTEGER UNSIGNED NOT NULL,
    `reason` ENUM('PHISHING', 'MALWARE', 'SPAM', 'ILLEGAL', 'OTHER') NOT NULL,
    `note` VARCHAR(1000) NULL,
    `reporter_email` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resolved_at` DATETIME(3) NULL,

    INDEX `reports_resolved_at_created_at_idx`(`resolved_at`, `created_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `links_status_checked_at_idx` ON `links`(`status`, `checked_at`);

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_approved_by_id_fkey` FOREIGN KEY (`approved_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `reports` ADD CONSTRAINT `reports_link_id_fkey` FOREIGN KEY (`link_id`) REFERENCES `links`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

