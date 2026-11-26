import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { TaskFilters } from "../types/task";
import { getTasks } from "../utils/taskApi";

export function useTasks(filters: TaskFilters = {}) {
  return useQuery({
    queryKey: ["tasks", filters],
    queryFn: () => getTasks(filters),
    placeholderData: keepPreviousData,
  });
}
