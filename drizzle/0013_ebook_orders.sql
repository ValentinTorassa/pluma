CREATE TABLE IF NOT EXISTS `ebook_orders` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`email` text NOT NULL,
	`currency` text NOT NULL,
	`amount` text NOT NULL,
	`ref` text DEFAULT 'directo' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`provider_order_id` text,
	`provider_payment_id` text,
	`created_at` integer NOT NULL,
	`paid_at` integer,
	`sending_since` integer,
	`sent_at` integer,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_error` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `ebook_orders_provider_payment` ON `ebook_orders` (`provider`,`provider_payment_id`);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `ebook_orders_provider_order` ON `ebook_orders` (`provider`,`provider_order_id`);