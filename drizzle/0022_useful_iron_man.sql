ALTER TABLE `projects` ADD `closureRequestStatus` enum('pending','approved','rejected');--> statement-breakpoint
ALTER TABLE `projects` ADD `closureRequestedBy` int;--> statement-breakpoint
ALTER TABLE `projects` ADD `closureReason` text;