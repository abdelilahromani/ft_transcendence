import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { TeamUiApiError } from "./TeamUiApi";

const teamUiQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => {
        if (error instanceof TeamUiApiError && error.status < 500) {
          return false;
        }

        return failureCount < 1;
      },
      staleTime: 30_000,
    },
  },
});

type TeamUiQueryProviderProps = {
  children: ReactNode;
};

export default function TeamUiQueryProvider({
  children,
}: TeamUiQueryProviderProps) {
  return (
    <QueryClientProvider client={teamUiQueryClient}>
      {children}
    </QueryClientProvider>
  );
}
