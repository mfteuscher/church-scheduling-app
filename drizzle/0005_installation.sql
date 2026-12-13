CREATE TABLE `installation` (
	`id` integer PRIMARY KEY NOT NULL,
	CONSTRAINT "installation_singleton" CHECK("installation"."id" = 1)
);
