-- AlterTable
ALTER TABLE `users` ADD COLUMN `google_id` VARCHAR(191) NULL,
    MODIFY `password_hash` VARCHAR(255) NULL;

-- CreateIndex
CREATE UNIQUE INDEX `users_google_id_key` ON `users`(`google_id`);
