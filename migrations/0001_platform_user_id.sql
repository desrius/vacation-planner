ALTER TABLE `user` ADD `platform_user_id` text;
--> statement-breakpoint
CREATE UNIQUE INDEX `user_platform_user_id_unique` ON `user` (`platform_user_id`);
