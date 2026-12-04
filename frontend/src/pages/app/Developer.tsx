import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, Plus, RefreshCw, Trash2 } from "lucide-react";
import { apiRequest, getApiErrorMessage } from "../../utils/apiClient";
import ConfirmModal from "../../components/ConfirmModal";
import EndpointCard from "../../components/EndpointCard";
import { useState } from "react";

const API_KEY_URL = "/api-key";

const BASE_URL = window.location.origin;

const endpoints = [
  {
    method: "GET",
    path: "/api/public/tasks",
    description: "List, search, filter and paginate tasks.",
    inputs: [
      "search: string",
      "teamId: UUID",
      "assigneeId: UUID",
      "status: TODO | IN_PROGRESS | DONE",
      "deadlineFrom: ISO date",
      "deadlineTo: ISO date",
      "sort: deadline | createdAt | updatedAt | title",
      "order: asc | desc",
      "page: number",
      "limit: number (max 100)",
    ],
    curl: `curl "${BASE_URL}/api/public/tasks?page=1&limit=10" \\
 -H "Authorization: Bearer YOUR_API_KEY"`,
    response: `{
  "tasks": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "title": "Fix login",
      "description": "Update validation",
      "status": "TODO",
      "deadline": null,
      "teamId": "22222222-2222-4222-8222-222222222222",
      "assigneeId": "33333333-3333-4333-8333-333333333333",
      "createdById": "44444444-4444-4444-8444-444444444444",
      "createdAt": "2026-12-01T10:00:00.000Z",
      "updatedAt": "2026-12-01T10:00:00.000Z",
      "team": {
        "id": "22222222-2222-4222-8222-222222222222",
        "name": "Development"
      },
      "assignee": {
        "id": "33333333-3333-4333-8333-333333333333",
        "username": "alex",
        "avatarUrl": null
      }
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 1,
    "totalPages": 1
  },
  "filters": {
    "teams": [
      {
        "id": "22222222-2222-4222-8222-222222222222",
        "name": "Development",
        "role": null,
        "isTeamAdmin": true
      }
    ],
    "assignees": [
      {
        "id": "33333333-3333-4333-8333-333333333333",
        "username": "alex",
        "avatarUrl": null,
        "memberships": [
          {
            "teamId": "22222222-2222-4222-8222-222222222222"
          }
        ]
      }
    ]
  }
}`,
  },
  {
    method: "GET",
    path: "/api/public/tasks/:id",
    description: "Get a task by ID.",
    inputs: ["id: UUID (required)"],
    curl: `curl "${BASE_URL}/api/public/tasks/TASK_UUID" \\
 -H "Authorization: Bearer YOUR_API_KEY"`,
    response: `{
  "task": {
    "id": "11111111-1111-4111-8111-111111111111",
    "title": "Fix login",
    "description": "Update validation",
    "status": "TODO",
    "deadline": null,
    "teamId": "22222222-2222-4222-8222-222222222222",
    "assigneeId": "33333333-3333-4333-8333-333333333333",
    "createdById": "44444444-4444-4444-8444-444444444444",
    "createdAt": "2026-12-01T10:00:00.000Z",
    "updatedAt": "2026-12-01T10:00:00.000Z",
    "team": {
      "id": "22222222-2222-4222-8222-222222222222",
      "name": "Development"
    },
    "assignee": {
      "id": "33333333-3333-4333-8333-333333333333",
      "username": "alex",
      "avatarUrl": null
    }
  }
}`,
  },
  {
    method: "POST",
    path: "/api/public/tasks",
    description: "Create a task.",
    inputs: [
      "title: string (required)",
      "teamId: UUID (required)",
      "description: string",
      "status: TODO | IN_PROGRESS | DONE",
      "assigneeId: UUID | null",
      "deadline: ISO date | null",
    ],
    curl: `curl -X POST "${BASE_URL}/api/public/tasks" \\
 -H "Authorization: Bearer YOUR_API_KEY" \\
 -H "Content-Type: application/json" \\
 -d '{"title":"Fix login","teamId":"TEAM_UUID"}'`,
    response: `{
  "task": {
    "id": "TASK_UUID",
    "title": "Fix login",
    "status": "TODO",
    "teamId": "TEAM_UUID",
    "assigneeId": null,
    "deadline": null
  }
}`,
  },
  {
    method: "PUT",
    path: "/api/public/tasks/:id",
    description: "Update an existing task.",
    inputs: [
      "id: UUID (required)",
      "title: string",
      "description: string",
      "status: TODO | IN_PROGRESS | DONE",
      "assigneeId: UUID | null",
      "deadline: ISO date | null",
    ],
    curl: `curl -X PUT "${BASE_URL}/api/public/tasks/TASK_UUID" \\
 -H "Authorization: Bearer YOUR_API_KEY" \\
 -H "Content-Type: application/json" \\
 -d '{"status":"IN_PROGRESS"}'`,
    response: `{
  "task": {
    "id": "TASK_UUID",
    "title": "Fix login",
    "status": "IN_PROGRESS",
    "teamId": "TEAM_UUID"
  }
}`,
  },
  {
    method: "DELETE",
    path: "/api/public/tasks/:id",
    description: "Delete a task.",
    inputs: ["id: UUID (required)"],
    curl: `curl -X DELETE "${BASE_URL}/api/public/tasks/TASK_UUID" \\
 -H "Authorization: Bearer YOUR_API_KEY"`,
    response: `{
  "message": "Task deleted successfully"
}`,
  },
];

export default function Developer() {
  const queryClient = useQueryClient();

  const [newKey, setNewKey] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<"regenerate" | "revoke" | null>(null);

  const {
    data,
    isPending,
    isError,
    error: keyError,
  } = useQuery<{
    hasKey: boolean;
  }>({
    queryKey: ["api-key"],
    queryFn: () => apiRequest<{ hasKey: boolean }>(API_KEY_URL),
  });

  const saveKey = useMutation({
    mutationFn: (method: "POST" | "PUT") =>
      apiRequest<{ apiKey: string }>(API_KEY_URL, { method }),
    onSuccess: (result) => {
      setNewKey(result.apiKey);
      setCopied(false);
      setConfirm(null);
      queryClient.invalidateQueries({ queryKey: ["api-key"] });
    },
  });

  const revokeKey = useMutation({
    mutationFn: () => apiRequest<void>(API_KEY_URL, { method: "DELETE" }),
    onSuccess: () => {
      setNewKey("");
      setCopied(false);
      setConfirm(null);
      queryClient.invalidateQueries({ queryKey: ["api-key"] });
    },
  });

  const busy = saveKey.isPending || revokeKey.isPending;

  function confirmAction() {
    if (confirm === "regenerate") {
      saveKey.mutate("PUT");
    } else if (confirm === "revoke") {
      revokeKey.mutate();
    }
  }

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(newKey);
      setCopied(true);

      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function openConfirmation(action: "regenerate" | "revoke") {
    saveKey.reset();
    revokeKey.reset();
    setConfirm(action);
  }

  return (
    <div className="mx-auto max-w-5xl px-5 py-8">
      <p className="font-mono text-xs tracking-widest text-ink-500">MANAGE</p>

      <h1 className="mt-2 text-2xl font-bold text-ink-900">Developer</h1>

      <p className="mt-2 text-sm text-ink-600">
        Connect your applications to TeamRoom using the public API.
      </p>

      <div className="my-6 border-t border-ink-200" />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-lg border border-ink-200 bg-white">
          <div className="border-b border-ink-200 px-5 py-4">
            <h2 className="font-bold">API keys</h2>
          </div>

          <div className="space-y-4 p-5">
            {isPending ? (
              <p className="text-sm text-ink-500">Loading...</p>
            ) : isError ? (
              <p className="text-sm text-red-600">
                {getApiErrorMessage(
                  keyError,
                  "Failed to load API key information",
                )}
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <KeyRound size={20} className="text-ink-500" />

                  <div>
                    <p className="text-sm font-semibold">
                      {data?.hasKey ? "Active API key" : "No API key"}
                    </p>

                    {data?.hasKey ? (
                      <p className="mt-1 font-mono text-xs text-ink-500">
                        tr_XXXXXXXXXXXXXXX
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-ink-500">
                        Create a key to access the public API.
                      </p>
                    )}
                  </div>
                </div>

                {!data?.hasKey ? (
                  <button
                    onClick={() => {
                      saveKey.reset();
                      saveKey.mutate("POST");
                    }}
                    disabled={busy}
                    className="flex cursor-pointer items-center gap-2 rounded-md bg-brand-500 px-3 py-2 text-sm font-semibold text-ink-900 disabled:opacity-50"
                  >
                    <Plus size={15} />
                    {saveKey.isPending ? "Creating..." : "Create API key"}
                  </button>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => openConfirmation("regenerate")}
                      disabled={busy}
                      className="flex cursor-pointer items-center gap-2 rounded-md border border-ink-300 px-3 py-2 text-sm hover:bg-ink-50 disabled:opacity-50"
                    >
                      <RefreshCw size={15} />
                      Regenerate
                    </button>

                    <button
                      onClick={() => openConfirmation("revoke")}
                      disabled={busy}
                      className="flex cursor-pointer items-center gap-2 rounded-md border border-red-200 px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      <Trash2 size={15} />
                      Revoke
                    </button>
                  </div>
                )}
              </div>
            )}

            {newKey && (
              <div className="rounded-md border border-brand-200 bg-brand-50 p-3">
                <p className="text-sm font-semibold">Copy your API key</p>

                <p className="mt-1 text-xs text-ink-600">
                  This is the only time the full key will be displayed.
                </p>

                <div className="mt-3 flex gap-2">
                  <input
                    readOnly
                    value={newKey}
                    className="min-w-0 flex-1 rounded-md border border-ink-300 bg-white px-2 py-2 font-mono text-xs"
                  />

                  <button
                    onClick={copyKey}
                    className="flex cursor-pointer items-center gap-2 rounded-md bg-ink-900 px-3 py-2 text-sm text-white"
                  >
                    <Copy size={15} />
                    {copied ? "Copied!" : "Copy"}
                  </button>
                </div>
              </div>
            )}

            {(saveKey.isError || revokeKey.isError) && !confirm && (
              <p className="text-sm text-red-600">
                {getApiErrorMessage(
                  saveKey.error || revokeKey.error,
                  "Failed to update API key",
                )}
              </p>
            )}
          </div>
        </section>

        <section className="rounded-lg border border-ink-200 bg-white">
          <div className="border-b border-ink-200 px-5 py-4">
            <h2 className="font-bold">Rate limits</h2>
          </div>

          <div className="grid grid-cols-2">
            <div className="border-r border-b border-ink-200 p-5">
              <p className="text-xs text-ink-500">REQUEST LIMIT</p>
              <p className="mt-2 text-xl font-bold">60</p>
              <p className="mt-1 text-xs text-ink-500">Requests per minute</p>
            </div>

            <div className="border-b border-ink-200 p-5">
              <p className="text-xs text-ink-500">TIME WINDOW</p>
              <p className="mt-2 text-xl font-bold">60s</p>
              <p className="mt-1 text-xs text-ink-500">Per rate-limit window</p>
            </div>

            <div className="border-r border-ink-200 p-5">
              <p className="text-xs text-ink-500">LIMIT EXCEEDED</p>
              <p className="mt-2 text-xl font-bold">429</p>
              <p className="mt-1 text-xs text-ink-500">Too Many Requests</p>
            </div>

            <div className="p-5">
              <p className="text-xs text-ink-500">RESPONSE HEADERS</p>
              <p className="mt-2 font-mono text-xs font-semibold">RateLimit</p>
              <p className="mt-1 font-mono text-xs text-ink-500">
                RateLimit-Policy
              </p>
            </div>
          </div>

          <p className="border-t border-ink-200 p-4 text-xs text-ink-500">
            Based on the public API rate-limit headers. Limits may change with
            backend configuration.
          </p>
        </section>
      </div>

      <section className="mt-5 rounded-lg border border-ink-200 bg-white">
        <div className="border-b border-ink-200 px-5 py-4">
          <h2 className="font-bold">Authentication</h2>
        </div>

        <div className="space-y-3 p-5">
          <p className="text-sm text-ink-600">
            Include your API key in the Authorization header.
          </p>

          <pre className="overflow-x-auto rounded-md bg-ink-900 p-4 text-sm text-white">
            Authorization: Bearer YOUR_API_KEY
          </pre>

          <p className="text-xs text-ink-500">
            Keep your key private. Don't put it in frontend code or public
            repositories.
          </p>
        </div>
      </section>

      <section className="mt-8">
        <h2 className="mb-2 text-xl font-bold">Endpoint examples</h2>

        <p className="mb-4 text-sm text-ink-500">
          Click an endpoint to see its parameters, cURL request and JSON
          response. Replace placeholder IDs with real UUIDs.
        </p>

        <div className="space-y-2">
          {endpoints.map((endpoint) => (
            <EndpointCard
              key={`${endpoint.method}-${endpoint.path}`}
              {...endpoint}
            />
          ))}
        </div>
      </section>

      {confirm && (
        <ConfirmModal
          title={
            confirm === "regenerate" ? "Regenerate API key?" : "Revoke API key?"
          }
          message={
            confirm === "regenerate"
              ? "Your old API key will stop working. Applications using it will need the new key."
              : "Applications using this API key will lose access."
          }
          confirmText={confirm === "regenerate" ? "Regenerate" : "Revoke"}
          danger={confirm === "revoke"}
          loading={busy}
          error={
            saveKey.isError || revokeKey.isError
              ? getApiErrorMessage(saveKey.error || revokeKey.error)
              : undefined
          }
          onConfirm={confirmAction}
          onClose={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
