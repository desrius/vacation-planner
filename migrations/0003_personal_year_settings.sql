CREATE TABLE `personal_year_settings` (
  `user_id` text NOT NULL,
  `year` integer NOT NULL,
  `unpaid_daily_cost_cents` integer NOT NULL,
  PRIMARY KEY (`user_id`, `year`),
  FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
