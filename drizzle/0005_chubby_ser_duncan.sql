CREATE TABLE `project_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`eventType` enum('project_initiated','deliverable_added','status_changed','deliverable_completed','deliverable_deleted','note_added','project_updated','assignee_added') NOT NULL,
	`description` text NOT NULL,
	`userId` int,
	`deliverableId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `project_events_id` PRIMARY KEY(`id`)
);
