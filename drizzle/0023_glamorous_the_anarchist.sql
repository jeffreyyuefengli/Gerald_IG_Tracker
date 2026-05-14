CREATE TABLE `change_requests` (
	`id` int AUTO_INCREMENT NOT NULL,
	`requestType` enum('status_change','deletion') NOT NULL,
	`targetType` enum('project','deliverable') NOT NULL,
	`targetId` int NOT NULL,
	`proposedStatus` varchar(50),
	`reason` text,
	`status` enum('pending','approved','rejected','withdrawn') NOT NULL DEFAULT 'pending',
	`rejectionReason` text,
	`requestedBy` int NOT NULL,
	`reviewedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `change_requests_id` PRIMARY KEY(`id`)
);
