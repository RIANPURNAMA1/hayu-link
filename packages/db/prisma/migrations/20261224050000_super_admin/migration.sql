-- AlterTable
ALTER TABLE `users` MODIFY `role` ENUM('USER', 'ADMIN', 'SUPER_ADMIN') NOT NULL DEFAULT 'USER';

-- AlterTable
ALTER TABLE `user_tokens` MODIFY `role` ENUM('USER', 'ADMIN', 'SUPER_ADMIN') NOT NULL DEFAULT 'USER';

-- Admin pertama adalah pemilik.
UPDATE `users` SET `role` = 'SUPER_ADMIN' WHERE `role` = 'ADMIN' ORDER BY (`status` = 'ACTIVE') DESC, `id` LIMIT 1;

-- CreateTable
CREATE TABLE `plan_settings` (
    `code` ENUM('FREE', 'PRO', 'BISNIS') NOT NULL,
    `monthly` INTEGER UNSIGNED NOT NULL,
    `yearly` INTEGER UNSIGNED NOT NULL,
    `links_per_day` INTEGER UNSIGNED NOT NULL,
    `history_days` INTEGER UNSIGNED NOT NULL,
    `csv` BOOLEAN NOT NULL,

    PRIMARY KEY (`code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payment_settings` (
    `id` INTEGER UNSIGNED NOT NULL DEFAULT 1,
    `bank_name` VARCHAR(50) NOT NULL,
    `bank_account` VARCHAR(50) NOT NULL,
    `bank_holder` VARCHAR(100) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `setting_changes` (
    `id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` INTEGER UNSIGNED NOT NULL,
    `field` VARCHAR(50) NOT NULL,
    `old_value` VARCHAR(300) NOT NULL,
    `new_value` VARCHAR(300) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `orders_status_paid_at_idx` ON `orders`(`status`, `paid_at`);

-- AddForeignKey
ALTER TABLE `setting_changes` ADD CONSTRAINT `setting_changes_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
