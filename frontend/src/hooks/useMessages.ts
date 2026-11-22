import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  CreateMessageInput,
  Message,
  MessageHistoryResponse,
} from "../types/message";

import {
  getMessageHistory,
  sendMessage,
} from "../utils/messageApi";


const MESSAGE_PAGE_SIZE = 50;

export const messageKeys = {
  all: ["messages"] as const,
  history: (conversationId: string) =>
    [...messageKeys.all, "history", conversationId] as const,
};

export function useMessageHistory(
  conversationId: string,
) {
  return useInfiniteQuery({
    queryKey: messageKeys.history(conversationId),

    queryFn: ({ pageParam }) =>
      getMessageHistory(conversationId, {
        cursor: pageParam ?? undefined,
        limit: MESSAGE_PAGE_SIZE,
      }),

    initialPageParam: null as string | null,

    getNextPageParam: (lastPage) =>
      lastPage.nextCursor,

    enabled: Boolean(conversationId),
  });
}

export function addMessageToHistory(
  queryClient: QueryClient,
  message: Message,
) {
  queryClient.setQueryData<
    InfiniteData<MessageHistoryResponse, string | null>
  >(
    messageKeys.history(message.conversationId),
    (current) => {
      if (!current) {
        return current;
      }

      const alreadyExists = current.pages.some((page) =>
        page.messages.some(
          (currentMessage) =>
            currentMessage.id === message.id,
        ),
      );

      if (alreadyExists) {
        return current;
      }

      return {
        ...current,
        pages: current.pages.map((page, index) =>
          index === 0
            ? {
                ...page,
                messages: [...page.messages, message],
              }
            : page,
        ),
      };
    },
  );
}

export function useSendMessage(
  conversationId: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateMessageInput) =>
      sendMessage(conversationId, data),

    onSuccess: (message) => {
      addMessageToHistory(queryClient, message);
    },
  });
}
