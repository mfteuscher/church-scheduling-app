CREATE TABLE `cancellation_notices` (
	`id` text PRIMARY KEY NOT NULL,
	`interview_id` text NOT NULL,
	`member_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`contacted_at` integer,
	FOREIGN KEY (`interview_id`) REFERENCES `interviews`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`position` integer NOT NULL,
	`email` text NOT NULL,
	`token_hash` text NOT NULL,
	`outgoing_id` text,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`claimed_user_id` text,
	`draft` text,
	FOREIGN KEY (`outgoing_id`) REFERENCES `members`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`claimed_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "invitation_position" CHECK("invitations"."position" BETWEEN 0 AND 2)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invitations_token_hash_unique` ON `invitations` (`token_hash`);--> statement-breakpoint
CREATE INDEX `invitation_user` ON `invitations` (`claimed_user_id`);--> statement-breakpoint
ALTER TABLE `interviews` ADD `host_name` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `interviews` ADD `host_title` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `interviews` ADD `approved_outside_availability` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `members` ADD `active` integer DEFAULT true NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `active_position_unique` ON `members` (`sort_order`) WHERE "members"."active" = 1;
--> statement-breakpoint
UPDATE interviews SET host_name = COALESCE((SELECT name FROM members WHERE members.id = interviews.member_id), ''), host_title = COALESCE((SELECT CASE sort_order WHEN 0 THEN 'President' WHEN 1 THEN '1st Counselor' ELSE '2nd Counselor' END FROM members WHERE members.id = interviews.member_id), '');
--> statement-breakpoint
UPDATE members SET title = CASE sort_order WHEN 0 THEN 'President' WHEN 1 THEN '1st Counselor' ELSE '2nd Counselor' END;
