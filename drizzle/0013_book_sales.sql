CREATE TABLE `book_config` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `book_expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`concept` text NOT NULL,
	`category` text,
	`amount` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'previsto' NOT NULL,
	`notes` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `book_expenses_date_idx` ON `book_expenses` (`date`);--> statement-breakpoint
CREATE TABLE `book_sales` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`channel` text NOT NULL,
	`quantity` integer DEFAULT 1 NOT NULL,
	`unit_price` integer DEFAULT 0 NOT NULL,
	`commission` integer DEFAULT 0 NOT NULL,
	`shipping` integer DEFAULT 0 NOT NULL,
	`packaging` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'pagada' NOT NULL,
	`invoiced` integer DEFAULT false NOT NULL,
	`ref` text,
	`customer` text,
	`contact` text,
	`notes` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `book_sales_date_idx` ON `book_sales` (`date`);--> statement-breakpoint
CREATE TABLE `book_stock_moves` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`quantity` integer NOT NULL,
	`cost` integer DEFAULT 0 NOT NULL,
	`destination` text,
	`notes` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `book_stock_moves_date_idx` ON `book_stock_moves` (`date`);