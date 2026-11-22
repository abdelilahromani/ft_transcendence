import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  createDirectConversation,
  createTeamConversation,
  getConversations,
} from "../utils/conversationApi";
import type {
  CreateDirectConversationInput,
  CreateTeamConversationInput,
} from "../types/conversation";

export const conversationKeys = {
  all: ["conversations"] as const,
  list: () => [...conversationKeys.all, "list"] as const,
};

export function useConversations() {
  return useQuery({
    queryKey: conversationKeys.list(),
    queryFn: getConversations,
  });
}

export function useCreateDirectConversation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDirectConversationInput) =>
      createDirectConversation(data),

    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.list(),
      });
    },
  });
}

export function useCreateTeamConversation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateTeamConversationInput) =>
      createTeamConversation(data),

    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: conversationKeys.list(),
      });
    },
  });
}
