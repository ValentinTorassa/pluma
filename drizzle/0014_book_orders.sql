CREATE TABLE `book_orders` (
	`code` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`payer` text,
	`currency` text NOT NULL,
	`cents` integer NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `book_orders_created_idx` ON `book_orders` (`created_at`);