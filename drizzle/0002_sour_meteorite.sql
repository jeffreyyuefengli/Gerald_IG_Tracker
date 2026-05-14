CREATE TABLE `project_assignees` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`userId` int NOT NULL,
	`role` varchar(64) DEFAULT 'member',
	CONSTRAINT `project_assignees_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `project_deliverables` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`name` text NOT NULL,
	`status` enum('Not Started','In Progress','Completed','Blocked') NOT NULL DEFAULT 'Not Started',
	`deadline` date,
	`assignedUserId` int,
	`hoursSpent` decimal(5,1) DEFAULT '0',
	`notes` text,
	`sortOrder` int DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `project_deliverables_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(512) NOT NULL,
	`portfolio` enum('Marampa','Soremi','Gerald') NOT NULL,
	`category` varchar(255),
	`commodity` varchar(255),
	`status` enum('Active','Hold','Closed') NOT NULL DEFAULT 'Active',
	`startDate` date,
	`endDate` date,
	`strategicConsideration` varchar(255),
	`lead` varchar(255),
	`pastWeekNotes` text,
	`nextWeekNotes` text,
	`description` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	`createdBy` int,
	CONSTRAINT `projects_id` PRIMARY KEY(`id`)
);
