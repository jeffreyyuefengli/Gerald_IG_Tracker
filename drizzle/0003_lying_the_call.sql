ALTER TABLE `project_deliverables` MODIFY COLUMN `deadline` varchar(20);--> statement-breakpoint
ALTER TABLE `projects` MODIFY COLUMN `startDate` varchar(20);--> statement-breakpoint
ALTER TABLE `projects` MODIFY COLUMN `endDate` varchar(20);