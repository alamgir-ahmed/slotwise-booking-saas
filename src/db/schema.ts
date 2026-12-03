// Drizzle table definitions. They mirror src/db/migrations/*.sql, which is the source of truth
// (the SQL also holds the overlap exclusion constraint that Drizzle cannot express).
import { bigserial, boolean, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

const tz = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["customer", "admin"] }).notNull().default("customer"),
  phone: text("phone"),
  isDemo: boolean("is_demo").notNull().default(false),
  createdAt: tz("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: tz("expires_at").notNull(),
  createdAt: tz("created_at").notNull().defaultNow(),
});

export const authAttempts = pgTable("auth_attempts", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  email: text("email").notNull(),
  success: boolean("success").notNull(),
  createdAt: tz("created_at").notNull().defaultNow(),
});

export const businessSettings = pgTable("business_settings", {
  id: integer("id").primaryKey().default(1),
  name: text("name").notNull(),
  timezone: text("timezone").notNull(),
  slotStepMinutes: integer("slot_step_minutes").notNull().default(15),
  minNoticeMinutes: integer("min_notice_minutes").notNull().default(120),
  maxDaysAhead: integer("max_days_ahead").notNull().default(60),
  maxActiveBookings: integer("max_active_bookings").notNull().default(5),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});

export const services = pgTable("services", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  durationMinutes: integer("duration_minutes").notNull(),
  bufferMinutes: integer("buffer_minutes").notNull().default(0),
  priceCents: integer("price_cents").notNull().default(0),
  color: text("color").notNull().default("harbor"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: tz("created_at").notNull().defaultNow(),
});

export const weeklyHours = pgTable("weekly_hours", {
  id: uuid("id").primaryKey().defaultRandom(),
  weekday: integer("weekday").notNull(),
  startMinute: integer("start_minute").notNull(),
  endMinute: integer("end_minute").notNull(),
});

export const timeOff = pgTable("time_off", {
  id: uuid("id").primaryKey().defaultRandom(),
  startsAt: tz("starts_at").notNull(),
  endsAt: tz("ends_at").notNull(),
  reason: text("reason").notNull().default(""),
  createdAt: tz("created_at").notNull().defaultNow(),
});

export const APPOINTMENT_STATUSES = ["confirmed", "completed", "no_show", "cancelled"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const appointments = pgTable("appointments", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerId: uuid("customer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  serviceId: uuid("service_id").notNull().references(() => services.id),
  startsAt: tz("starts_at").notNull(),
  endsAt: tz("ends_at").notNull(),
  blockedUntil: tz("blocked_until").notNull(),
  status: text("status", { enum: APPOINTMENT_STATUSES }).notNull().default("confirmed"),
  notes: text("notes").notNull().default(""),
  cancelReason: text("cancel_reason"),
  cancelledBy: text("cancelled_by", { enum: ["customer", "admin"] }),
  createdAt: tz("created_at").notNull().defaultNow(),
  updatedAt: tz("updated_at").notNull().defaultNow(),
});

export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  appointmentId: uuid("appointment_id").references(() => appointments.id, { onDelete: "set null" }),
  readAt: tz("read_at"),
  createdAt: tz("created_at").notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type Service = typeof services.$inferSelect;
export type WeeklyHour = typeof weeklyHours.$inferSelect;
export type TimeOff = typeof timeOff.$inferSelect;
export type Appointment = typeof appointments.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type BusinessSettings = typeof businessSettings.$inferSelect;
