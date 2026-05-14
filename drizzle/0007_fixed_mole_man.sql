CREATE TABLE `deliverable_attachments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`deliverableId` int NOT NULL,
	`uploadedByUserId` int NOT NULL,
	`filename` varchar(512) NOT NULL,
	`mimeType` varchar(255) NOT NULL,
	`fileKey` varchar(1024) NOT NULL,
	`fileSize` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `deliverable_attachments_id` PRIMARY KEY(`id`)
);
