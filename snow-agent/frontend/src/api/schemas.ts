import { z } from "zod";
import type { components } from "./schema";

// Runtime validators for every response the UI depends on. Each is checked against the
// types generated from the backend's OpenAPI schema (see `Contract` below), so a backend
// model change fails the TypeScript build here instead of breaking the UI at runtime.

const nullableString = z.string().nullable();
const mode = z.enum(["sports", "tourism"]);

export const sessionInfoSchema = z.object({
  user_id: z.string(),
  is_admin: z.boolean(),
  csrf_token: nullableString,
});

export const runtimeConfigSchema = z.object({
  features: z.object({ booking_enabled: z.boolean() }),
  telegram_bot_username: nullableString,
});

export const telegramLinkSchema = z.object({ code: z.string(), expires_in_seconds: z.number().int() });

export const prefsSchema = z.object({
  residence_city: z.string(),
  residence_country: z.string(),
  preferred_airports: z.array(z.string()),
  origin_airport: z.string(),
  excluded_airlines: z.array(z.string()),
  mode,
  budget_total_gbp: nullableString,
  email: nullableString,
  telegram_chat_id: nullableString,
  onboarded: z.boolean(),
});

export const citySchema = z.object({
  city: z.string(),
  country: z.string(),
  airports: z.array(z.string()),
});

export const planSchema = z.object({
  id: z.string(),
  plan_number: z.number().int().nullable(),
  forked_from_id: nullableString,
  session_id: z.string(),
  resort_id: z.string(),
  resort_name: nullableString,
  outbound_date: z.string(),
  return_date: z.string(),
  flight_option: z.record(z.string(), z.unknown()).nullable(),
  hotel_option: z.record(z.string(), z.unknown()).nullable(),
  flight_total_gbp: nullableString,
  hotel_total_gbp: nullableString,
  total_estimated_gbp: nullableString,
  session_notes: nullableString,
  status: z.enum(["draft", "booked", "cancelled"]),
  delivery_errors: z.record(z.string(), z.string()).nullable(),
  created_at: nullableString,
  updated_at: nullableString,
});

export const planComparisonSchema = z.object({
  plans: z.array(planSchema),
  differing_fields: z.array(z.string()),
});

export const chatTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});

const nullableNumber = z.number().nullable();

export const runSummarySchema = z.object({
  id: z.string(),
  status: z.enum(["running", "complete", "failed"]),
  mode,
  run_date: z.string(),
  started_at: nullableString,
  completed_at: nullableString,
  resorts_checked: z.number().int().nullable(),
  resorts_passed: z.number().int().nullable(),
  resorts_total: z.number().int().nullish(),
});

export const forecastDaySchema = z.object({
  date: z.string(),
  temp_max_c: nullableNumber.optional(),
  rain_sum_mm: nullableNumber.optional(),
  snowfall_sum_cm: nullableNumber.optional(),
});

export const weeklyResortSchema = z.object({
  rank: z.number().int().nullable(),
  resort_id: z.string(),
  name: z.string(),
  country: z.string(),
  region: nullableString,
  altitude_base_m: z.number().int(),
  nearest_airports: z.array(z.string()),
  depth_cm: z.number().int().nullable(),
  temperature_c: nullableNumber,
  forecast_stable: z.boolean().nullable(),
  historical_reliability_pct: nullableNumber,
  forecast_days: z.array(forecastDaySchema),
  score: z.object({
    total: z.number().int().nullable(),
    depth: z.number().int().nullable(),
    forecast: z.number().int().nullable(),
    historical: z.number().int().nullable(),
    qualitative: z.number().int().nullable(),
  }),
  qualitative: z
    .object({
      summary: nullableString,
      sentiment: nullableString,
      negative_keywords: z.array(z.string()),
    })
    .nullable(),
  webcam: z
    .object({
      classification: z.enum(["snow_good", "snow_poor", "no_snow", "camera_offline"]),
      description: nullableString,
      captured_at: nullableString,
      image_url: nullableString,
    })
    .nullable(),
});

export const excludedResortSchema = z.object({
  resort_id: z.string(),
  name: z.string(),
  country: z.string(),
  reason: nullableString,
  reason_label: z.string(),
  depth_cm: z.number().int().nullable(),
  temperature_c: nullableNumber,
});

export const weeklySchema = z.object({
  mode,
  residence_city: z.string(),
  origin_airports: z.array(z.string()),
  budget_total_gbp: nullableString,
  run: runSummarySchema.nullable(),
  last_updated: nullableString,
  latest_attempt: runSummarySchema.nullable(),
  partial_failure: z.boolean(),
  errors: z.record(z.string(), z.unknown()),
  resorts: z.array(weeklyResortSchema),
  excluded: z.array(excludedResortSchema),
});

const resortInfoSchema = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
  region: nullableString,
  mode: z.string(),
  altitude_base_m: z.number().int(),
  altitude_peak_m: z.number().int().nullable(),
  piste_count: z.number().int().nullable(),
  lift_count: z.number().int().nullable(),
  nearest_airports: z.array(z.string()),
  has_webcam: z.boolean(),
});

const webcamInfoSchema = z.object({
  classification: z.enum(["snow_good", "snow_poor", "no_snow", "camera_offline"]),
  description: nullableString,
  captured_at: nullableString,
  image_url: nullableString,
});

export const resortDetailSchema = z.object({
  resort: resortInfoSchema,
  run: runSummarySchema.nullable(),
  outcome: z.enum(["ranked", "excluded", "not_scored"]),
  rank: z.number().int().nullable(),
  depth_cm: z.number().int().nullable(),
  temperature_c: nullableNumber,
  forecast_stable: z.boolean().nullable(),
  historical_reliability_pct: nullableNumber,
  score: z
    .object({
      total: z.number().int().nullable(),
      depth: z.number().int().nullable(),
      forecast: z.number().int().nullable(),
      historical: z.number().int().nullable(),
      qualitative: z.number().int().nullable(),
    })
    .nullable(),
  forecast_days: z.array(forecastDaySchema),
  reliability_by_year: z.record(z.string(), z.number()),
  excluded_reason: nullableString,
  excluded_reason_label: nullableString,
  qualitative_sources: z.array(
    z.object({
      source_type: z.string(),
      summary: nullableString,
      sentiment: nullableString,
      negative_keywords: z.array(z.string()),
      created_at: nullableString,
    }),
  ),
  webcam_history: z.array(webcamInfoSchema),
});

// Compile-time contract: the validator output and the generated type must be assignable
// both ways. A mismatch makes `Same<...>` false and the assignment below fails to compile.
type Schemas = components["schemas"];
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Contract = {
  session: Same<z.infer<typeof sessionInfoSchema>, Schemas["SessionInfo"]>;
  config: Same<z.infer<typeof runtimeConfigSchema>, Schemas["RuntimeConfig"]>;
  prefs: Same<z.infer<typeof prefsSchema>, Schemas["Prefs"]>;
  city: Same<z.infer<typeof citySchema>, Schemas["City"]>;
  plan: Same<z.infer<typeof planSchema>, Schemas["Plan"]>;
  comparison: Same<z.infer<typeof planComparisonSchema>, Schemas["PlanComparison"]>;
  chatTurn: Same<z.infer<typeof chatTurnSchema>, Schemas["ChatTurn"]>;
  weekly: Same<z.infer<typeof weeklySchema>, Schemas["Weekly"]>;
  telegramLink: Same<z.infer<typeof telegramLinkSchema>, Schemas["TelegramLink"]>;
  resortDetail: Same<z.infer<typeof resortDetailSchema>, Schemas["ResortDetail"]>;
};
export const contractHolds: { [K in keyof Contract]: true } = {
  session: true as Contract["session"],
  config: true as Contract["config"],
  prefs: true as Contract["prefs"],
  city: true as Contract["city"],
  plan: true as Contract["plan"],
  comparison: true as Contract["comparison"],
  chatTurn: true as Contract["chatTurn"],
  weekly: true as Contract["weekly"],
  telegramLink: true as Contract["telegramLink"],
  resortDetail: true as Contract["resortDetail"],
};
