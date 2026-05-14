CREATE TABLE `recurring_task_exceptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`recurringTaskId` int NOT NULL,
	`exceptionDate` varchar(10) NOT NULL,
	`type` varchar(10) NOT NULL DEFAULT 'skip',
	`overrideStartTime` varchar(5),
	`overrideEndTime` varchar(5),
	`overrideNote` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `recurring_task_exceptions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `recurring_tasks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`name` varchar(200) NOT NULL,
	`blockType` varchar(20) NOT NULL DEFAULT 'non_project',
	`deliverableId` int,
	`activityType` varchar(50),
	`activityNote` text,
	`startTime` varchar(5) NOT NULL,
	`endTime` varchar(5) NOT NULL,
	`frequency` varchar(20) NOT NULL,
	`customDays` text,
	`startDate` varchar(10) NOT NULL,
	`endDate` varchar(10),
	`isPaused` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `recurring_tasks_id` PRIMARY KEY(`id`)
);
