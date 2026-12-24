-- CreateTable
CREATE TABLE `click_summaries` (
    `user_id` INTEGER UNSIGNED NOT NULL,
    `dimension` VARCHAR(8) NOT NULL,
    `link_id` INTEGER UNSIGNED NOT NULL,
    `day` CHAR(10) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `clicks` INTEGER UNSIGNED NOT NULL,
    `visitors` INTEGER UNSIGNED NOT NULL,

    INDEX `click_summaries_day_idx`(`day`),
    PRIMARY KEY (`user_id`, `dimension`, `link_id`, `day`, `name`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `summarized_days` (
    `day` CHAR(10) NOT NULL,
    `last_click_id` BIGINT UNSIGNED NOT NULL,

    PRIMARY KEY (`day`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

