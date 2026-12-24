-- AlterTable
ALTER TABLE `users` ADD COLUMN `email_verified_at` DATETIME(3) NULL;

-- Semua akun yang sudah ada dibuat lewat link di email atau Google.
UPDATE `users` SET `email_verified_at` = `created_at`;

-- Link pendaftaran model lama diganti verifikasi setelah akun dibuat.
DELETE FROM `user_tokens` WHERE `type` = 'SIGNUP';

-- AlterTable
ALTER TABLE `user_tokens` MODIFY `type` ENUM('INVITE', 'VERIFY_EMAIL', 'RESET_PASSWORD') NOT NULL;
