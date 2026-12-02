import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiJson } from "./client";
import {
  citySchema,
  planComparisonSchema,
  planSchema,
  prefsSchema,
  resortDetailSchema,
  runtimeConfigSchema,
  telegramLinkSchema,
  weeklySchema,
} from "./schemas";
import type { PrefsPatch } from "./types";

export const usePrefs = () =>
  useQuery({ queryKey: ["prefs"], queryFn: () => apiJson("/api/user/prefs", prefsSchema) });

export const useCities = () =>
  useQuery({
    queryKey: ["cities"],
    queryFn: () => apiJson("/api/user/cities", z.array(citySchema)),
    staleTime: Infinity,
  });

export const useWeekly = () =>
  useQuery({
    queryKey: ["dashboard", "weekly"],
    queryFn: () => apiJson("/api/dashboard/weekly", weeklySchema),
    // Poll while a run is in progress so the dashboard updates when it finishes.
    refetchInterval: (query) => (query.state.data?.latest_attempt?.status === "running" ? 5000 : false),
  });

export const useConfig = () =>
  useQuery({
    queryKey: ["config"],
    queryFn: () => apiJson("/api/config", runtimeConfigSchema),
    staleTime: 5 * 60_000,
  });

export const usePlans = () =>
  useQuery({ queryKey: ["plans"], queryFn: () => apiJson("/api/plans", z.array(planSchema)) });

export const usePlan = (id: string | undefined) =>
  useQuery({
    queryKey: ["plans", id],
    queryFn: () => apiJson(`/api/plans/${id}`, planSchema),
    enabled: !!id,
  });

export const useResortDetail = (id: string | undefined) =>
  useQuery({
    queryKey: ["dashboard", "resort", id],
    queryFn: () => apiJson(`/api/dashboard/resorts/${id}`, resortDetailSchema),
    enabled: !!id,
  });

export const useTelegramLink = () =>
  useMutation({
    mutationFn: () => apiJson("/api/user/telegram-link", telegramLinkSchema, { method: "POST" }),
  });

export const usePlanComparison = (ids: string[]) =>
  useQuery({
    queryKey: ["plans", "compare", ids],
    queryFn: () =>
      apiJson(`/api/plans/compare?${ids.map((id) => `ids=${encodeURIComponent(id)}`).join("&")}`, planComparisonSchema),
    enabled: ids.length >= 2 && ids.length <= 3,
  });

export function usePatchPrefs() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: PrefsPatch) =>
      apiJson("/api/user/prefs", prefsSchema, { method: "PATCH", body: JSON.stringify(patch) }),
    onSuccess: (prefs) => {
      queryClient.setQueryData(["prefs"], prefs);
      // Mode, city and budget all change what the dashboard shows.
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
}

export function useForkPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (planId: string) => apiJson(`/api/plans/${planId}/fork`, planSchema, { method: "POST" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["plans"] }),
  });
}

export function useCancelPlan() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (planId: string) => apiJson(`/api/plans/${planId}`, planSchema, { method: "DELETE" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["plans"] }),
  });
}

const refreshSchema = z.object({ run_id: z.string(), estimated_completion_at: z.string() });

export function useRefresh() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiJson("/api/dashboard/refresh", refreshSchema, { method: "POST" }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });
}
