ALTER TABLE `schedule_blocks` MODIFY COLUMN `deliverableId` int;--> statement-breakpoint
ALTER TABLE `schedule_blocks` ADD `blockType` varchar(20) DEFAULT 'project' NOT NULL;--> statement-breakpoint
ALTER TABLE `schedule_blocks` ADD `activityType` varchar(50);--> statement-breakpoint
ALTER TABLE `schedule_blocks` ADD `activityNote` text;