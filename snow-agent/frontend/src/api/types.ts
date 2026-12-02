import type { z } from "zod";
import type {
  citySchema,
  excludedResortSchema,
  forecastDaySchema,
  planSchema,
  prefsSchema,
  resortDetailSchema,
  runSummarySchema,
  weeklyResortSchema,
  weeklySchema,
} from "./schemas";

export type Mode = "sports" | "tourism";

export type Prefs = z.infer<typeof prefsSchema>;
export type City = z.infer<typeof citySchema>;
export type Plan = z.infer<typeof planSchema>;
export type Weekly = z.infer<typeof weeklySchema>;
export type WeeklyResort = z.infer<typeof weeklyResortSchema>;
export type RunSummary = z.infer<typeof runSummarySchema>;
export type ForecastDay = z.infer<typeof forecastDaySchema>;
export type ExcludedResort = z.infer<typeof excludedResortSchema>;
export type ResortDetail = z.infer<typeof resortDetailSchema>;
export type WebcamClass = NonNullable<WeeklyResort["webcam"]>["classification"];

export type PrefsPatch = Partial<
  Pick<
    Prefs,
    | "residence_city"
    | "preferred_airports"
    | "excluded_airlines"
    | "mode"
    | "budget_total_gbp"
    | "email"
    | "telegram_chat_id"
    | "onboarded"
  >
>;
