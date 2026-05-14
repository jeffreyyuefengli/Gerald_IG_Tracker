ALTER TABLE `schedule_blocks` ADD `meetingDeliverableId` int;--> statement-breakpoint
ALTER TABLE `users` ADD `timezone` varchar(64) DEFAULT 'UTC';