ALTER TABLE `project_deliverables` ADD `aiEstimatedHours` decimal(5,1);--> statement-breakpoint
ALTER TABLE `schedule_blocks` ADD `meetingProjectId` int;