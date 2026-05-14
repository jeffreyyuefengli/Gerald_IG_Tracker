ALTER TABLE `project_deliverables` ADD `approvalStatus` enum('approved','pending','rejected') DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE `project_deliverables` ADD `rejectionReason` text;--> statement-breakpoint
ALTER TABLE `project_deliverables` ADD `submittedBy` int;--> statement-breakpoint
ALTER TABLE `projects` ADD `approvalStatus` enum('approved','pending','rejected') DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE `projects` ADD `rejectionReason` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `submittedBy` int;