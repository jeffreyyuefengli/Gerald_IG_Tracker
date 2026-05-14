CREATE TABLE `deliverables` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`submissionDate` timestamp NOT NULL,
	`name` text NOT NULL,
	`status` enum('In Progress','Completed','Blocked') NOT NULL,
	`deadline` timestamp,
	`hoursSpent` decimal(5,1) NOT NULL,
	`notes` text,
	`submittedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `deliverables_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `password` varchar(255);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_email_unique` UNIQUE(`email`);