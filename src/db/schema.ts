import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/sqlite-core";

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  username: text("username").unique(),
  displayUsername: text("display_username"),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (t) => [index("session_user").on(t.userId)],
);
export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", {
      mode: "timestamp_ms",
    }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", {
      mode: "timestamp_ms",
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("account_user").on(t.userId)],
);
export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
export const members = sqliteTable(
  "members",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    title: text("title").notNull(),
    sortOrder: integer("sort_order").notNull(),
    duration: integer("duration").notNull().default(10),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    uniqueIndex("active_position_unique")
      .on(t.sortOrder)
      .where(sql`${t.active} = 1`),
    check("member_duration", sql`${t.duration} >= 10 AND ${t.duration} <= 180`),
  ],
);
export const availability = sqliteTable(
  "availability",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    weekday: integer("weekday").notNull(),
    startMinute: integer("start_minute").notNull(),
    endMinute: integer("end_minute").notNull(),
  },
  (t) => [
    index("availability_member").on(t.memberId),
    check(
      "valid_hours",
      sql`${t.weekday} BETWEEN 0 AND 6 AND ${t.startMinute} >= 0 AND ${t.endMinute} <= 1440 AND ${t.endMinute} > ${t.startMinute}`,
    ),
  ],
);
export const exceptions = sqliteTable(
  "exceptions",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
  },
  (t) => [uniqueIndex("exception_member_date").on(t.memberId, t.date)],
);
export const interviews = sqliteTable(
  "interviews",
  {
    id: text("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => members.id),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    start: integer("start").notNull(),
    end: integer("end").notNull(),
    status: text("status", { enum: ["confirmed", "canceled"] })
      .notNull()
      .default("confirmed"),
    hostName: text("host_name").notNull().default(""),
    hostTitle: text("host_title").notNull().default(""),
    approvedOutsideAvailability: integer("approved_outside_availability", {
      mode: "boolean",
    })
      .notNull()
      .default(false),
    tokenHash: text("token_hash").notNull().unique(),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [
    index("interview_start").on(t.start),
    index("interview_member_time").on(t.memberId, t.start, t.end),
    check("valid_interview_time", sql`${t.end} > ${t.start}`),
  ],
);
export type Member = typeof members.$inferSelect;
export type Interview = typeof interviews.$inferSelect;
export type Availability = typeof availability.$inferSelect;
export type AvailabilityException = typeof exceptions.$inferSelect;
export type PublicMember = Pick<Member, "id" | "name" | "title" | "duration">;

export const invitations = sqliteTable(
  "invitations",
  {
    id: text("id").primaryKey(),
    position: integer("position").notNull(),
    email: text("email").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    outgoingId: text("outgoing_id").references(() => members.id),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
    status: text("status", { enum: ["pending", "completed", "revoked"] })
      .notNull()
      .default("pending"),
    claimedUserId: text("claimed_user_id").references(() => user.id),
    draft: text("draft"),
  },
  (t) => [
    check("invitation_position", sql`${t.position} BETWEEN 0 AND 2`),
    index("invitation_user").on(t.claimedUserId),
  ],
);
export const cancellationNotices = sqliteTable("cancellation_notices", {
  id: text("id").primaryKey(),
  interviewId: text("interview_id")
    .notNull()
    .references(() => interviews.id),
  memberId: text("member_id")
    .notNull()
    .references(() => members.id),
  createdAt: integer("created_at").notNull(),
  contactedAt: integer("contacted_at"),
});
export type Invitation = typeof invitations.$inferSelect;

export const installation = sqliteTable(
  "installation",
  {
    id: integer("id").primaryKey(),
  },
  (t) => [check("installation_singleton", sql`${t.id} = 1`)],
);
