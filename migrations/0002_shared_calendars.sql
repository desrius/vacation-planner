CREATE TABLE `calendar` (
  `id` text PRIMARY KEY NOT NULL,
  `name` text NOT NULL,
  `owner_id` text NOT NULL,
  `personal` integer DEFAULT false NOT NULL,
  `created_at` integer NOT NULL,
  `updated_at` integer NOT NULL,
  FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `calendar_member` (
  `calendar_id` text NOT NULL,
  `user_id` text NOT NULL,
  `role` text NOT NULL,
  `created_at` integer NOT NULL,
  PRIMARY KEY(`calendar_id`, `user_id`),
  FOREIGN KEY (`calendar_id`) REFERENCES `calendar`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_member_calendar_user` ON `calendar_member` (`calendar_id`,`user_id`);
--> statement-breakpoint
CREATE TABLE `calendar_invitation` (
  `id` text PRIMARY KEY NOT NULL,
  `calendar_id` text NOT NULL,
  `invited_by_user_id` text NOT NULL,
  `email` text NOT NULL,
  `role` text NOT NULL,
  `created_at` integer NOT NULL,
  `expires_at` integer NOT NULL,
  `accepted_at` integer,
  `revoked_at` integer,
  FOREIGN KEY (`calendar_id`) REFERENCES `calendar`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`invited_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `calendar_invitation_email` ON `calendar_invitation` (`email`);
--> statement-breakpoint
CREATE TABLE `calendar_year` (
  `calendar_id` text NOT NULL,
  `year` integer NOT NULL,
  `state` text NOT NULL,
  `revision` integer DEFAULT 0 NOT NULL,
  `updated_by_user_id` text NOT NULL,
  `updated_at` integer NOT NULL,
  PRIMARY KEY(`calendar_id`, `year`),
  FOREIGN KEY (`calendar_id`) REFERENCES `calendar`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`updated_by_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `calendar_year_calendar_year` ON `calendar_year` (`calendar_id`,`year`);
--> statement-breakpoint
CREATE TABLE `calendar_audit` (
  `id` text PRIMARY KEY NOT NULL,
  `calendar_id` text NOT NULL,
  `year` integer NOT NULL,
  `actor_user_id` text NOT NULL,
  `revision` integer NOT NULL,
  `changed_dates` text NOT NULL,
  `created_at` integer NOT NULL,
  FOREIGN KEY (`calendar_id`) REFERENCES `calendar`(`id`) ON UPDATE no action ON DELETE cascade,
  FOREIGN KEY (`actor_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `calendar` (`id`, `name`, `owner_id`, `personal`, `created_at`, `updated_at`)
SELECT 'personal:' || `id`, 'Mein Kalender', `id`, true, unixepoch() * 1000, unixepoch() * 1000
FROM `user`;
--> statement-breakpoint
INSERT INTO `calendar_member` (`calendar_id`, `user_id`, `role`, `created_at`)
SELECT 'personal:' || `id`, `id`, 'owner', unixepoch() * 1000
FROM `user`;
--> statement-breakpoint
INSERT INTO `calendar_year` (`calendar_id`, `year`, `state`, `revision`, `updated_by_user_id`, `updated_at`)
SELECT 'personal:' || `user_id`, `year`, `state`, 1, `user_id`, `updated_at`
FROM `vacation_plan`;
