import { z } from "zod";
import { hhmmToMinutes, isDateKey } from "./time";

const email = z.string().trim().toLowerCase().max(254).email("Enter a valid email address.");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(80, "Use 80 characters or fewer."),
  email,
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[+()\d\s-]*$/, "Use digits, spaces, +, - or brackets only.")
    .optional()
    .or(z.literal("")),
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(128, "Use 128 characters or fewer.")
    .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Include at least one letter and one number."),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(128),
});

export const dateKeySchema = z.string().refine(isDateKey, "Use a valid date (YYYY-MM-DD).");
const isoInstant = z.string().datetime({ offset: true, message: "Use an ISO date-time." });

export const createBookingSchema = z.object({
  serviceId: z.string().uuid("Choose a service."),
  startsAt: isoInstant,
  notes: z.string().trim().max(500, "Keep notes under 500 characters.").optional().default(""),
});

export const updateBookingSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel"), reason: z.string().trim().max(300).optional().default("") }),
  z.object({ action: z.literal("reschedule"), startsAt: isoInstant }),
  z.object({ action: z.literal("status"), status: z.enum(["completed", "no_show", "confirmed"]) }),
]);

export const serviceSchema = z.object({
  name: z.string().trim().min(2, "Enter a service name.").max(60),
  description: z.string().trim().max(240).default(""),
  durationMinutes: z.coerce.number().int().min(10, "At least 10 minutes.").max(480, "At most 8 hours."),
  bufferMinutes: z.coerce.number().int().min(0).max(120, "At most 120 minutes."),
  priceCents: z.coerce.number().int().min(0).max(10_000_00),
  color: z.enum(["harbor", "marigold", "fern", "plum", "coral"]).default("harbor"),
  isActive: z.boolean().default(true),
});

const hhmm = z.string().refine((v) => hhmmToMinutes(v) !== null, "Use HH:MM.");

export const weeklyHoursSchema = z
  .object({
    days: z
      .array(
        z.object({
          weekday: z.number().int().min(0).max(6),
          intervals: z.array(z.object({ start: hhmm, end: hhmm })).max(4),
        }),
      )
      .length(7),
  })
  .superRefine((value, ctx) => {
    value.days.forEach((day, di) => {
      const mins = day.intervals
        .map((iv) => ({ s: hhmmToMinutes(iv.start)!, e: hhmmToMinutes(iv.end)! }))
        .sort((a, b) => a.s - b.s);
      mins.forEach((iv, i) => {
        if (iv.e <= iv.s) ctx.addIssue({ code: "custom", path: ["days", di], message: "End time must be after start time." });
        if (i > 0 && iv.s < mins[i - 1].e)
          ctx.addIssue({ code: "custom", path: ["days", di], message: "Time ranges on the same day can't overlap." });
      });
    });
  });

export const settingsSchema = z.object({
  slotStepMinutes: z.coerce
    .number()
    .int()
    .refine((v) => [5, 10, 15, 20, 30, 60].includes(v), "Choose 5, 10, 15, 20, 30 or 60 minutes."),
  minNoticeMinutes: z.coerce.number().int().min(0).max(10080),
  maxDaysAhead: z.coerce.number().int().min(1).max(365),
  maxActiveBookings: z.coerce.number().int().min(1).max(50),
});

export const timeOffSchema = z
  .object({
    date: dateKeySchema,
    allDay: z.boolean(),
    start: hhmm.optional(),
    end: hhmm.optional(),
    reason: z.string().trim().max(120).default(""),
  })
  .refine((v) => v.allDay || (v.start && v.end && hhmmToMinutes(v.end)! > hhmmToMinutes(v.start)!), {
    message: "End time must be after start time.",
    path: ["end"],
  });
