import { integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  platformUserId: text("platform_user_id").unique(),
  image: text("image"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" })
});

export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
  scope: text("scope"),
  password: text("password"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export type BookingType = "vacation" | "overtime" | "unpaid";
export type BookingDuration = 0.5 | 1;
export type Booking = {
  type: BookingType;
  duration: BookingDuration;
};
export type BookingValue = BookingType | Booking;
export type DayNote = {
  title: string;
  text: string;
};
export type CalendarRole = "owner" | "editor" | "viewer";

export type VacationPlanState = {
  vacationTotal: number;
  overtimeTotal: number;
  dailyHours: number;
  holidayRegion: "nrw" | "nds" | "both";
  schoolVacationRegion: "nrw" | "nds" | "both";
  view: "year-list" | "all-months" | "single-month";
  mode: BookingType | "remove";
  bookingDuration: BookingDuration;
  month: number;
  bookings: Record<string, BookingValue>;
  notes: Record<string, DayNote>;
};

export const vacationPlan = sqliteTable(
  "vacation_plan",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    state: text("state", { mode: "json" }).$type<VacationPlanState>().notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date())
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.year] }),
    uniqueIndex("vacation_plan_user_year").on(table.userId, table.year)
  ]
);

export const personalYearSettings = sqliteTable(
  "personal_year_settings",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    unpaidDailyCostCents: integer("unpaid_daily_cost_cents").notNull()
  },
  (table) => [primaryKey({ columns: [table.userId, table.year] })]
);

export const calendar = sqliteTable("calendar", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  personal: integer("personal", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
});

export const calendarMember = sqliteTable(
  "calendar_member",
  {
    calendarId: text("calendar_id")
      .notNull()
      .references(() => calendar.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").$type<CalendarRole>().notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [
    primaryKey({ columns: [table.calendarId, table.userId] }),
    uniqueIndex("calendar_member_calendar_user").on(table.calendarId, table.userId)
  ]
);

export const calendarInvitation = sqliteTable("calendar_invitation", {
  id: text("id").primaryKey(),
  calendarId: text("calendar_id")
    .notNull()
    .references(() => calendar.id, { onDelete: "cascade" }),
  invitedByUserId: text("invited_by_user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role").$type<Exclude<CalendarRole, "owner">>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  acceptedAt: integer("accepted_at", { mode: "timestamp_ms" }),
  revokedAt: integer("revoked_at", { mode: "timestamp_ms" })
});

export const calendarYear = sqliteTable(
  "calendar_year",
  {
    calendarId: text("calendar_id")
      .notNull()
      .references(() => calendar.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    state: text("state", { mode: "json" }).$type<VacationPlanState>().notNull(),
    revision: integer("revision").notNull().default(0),
    updatedByUserId: text("updated_by_user_id")
      .notNull()
      .references(() => user.id),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull()
  },
  (table) => [
    primaryKey({ columns: [table.calendarId, table.year] }),
    uniqueIndex("calendar_year_calendar_year").on(table.calendarId, table.year)
  ]
);

export const calendarAudit = sqliteTable("calendar_audit", {
  id: text("id").primaryKey(),
  calendarId: text("calendar_id")
    .notNull()
    .references(() => calendar.id, { onDelete: "cascade" }),
  year: integer("year").notNull(),
  actorUserId: text("actor_user_id")
    .notNull()
    .references(() => user.id),
  revision: integer("revision").notNull(),
  changedDates: text("changed_dates", { mode: "json" }).$type<string[]>().notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull()
});

export const schema = {
  user,
  session,
  account,
  verification,
  vacationPlan,
  personalYearSettings,
  calendar,
  calendarMember,
  calendarInvitation,
  calendarYear,
  calendarAudit
};
