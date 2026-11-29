const API_URL = import.meta.env.VITE_API_URL ?? "/api";

type ApiErrorBody = {
  message?: string;
  error?: string;
  errors?: unknown;
  details?: unknown;
};

export type ApiFieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  status: number;
  errors?: unknown;
  details?: unknown;
  fieldErrors: ApiFieldErrors;
  formErrors: string[];

  constructor(status: number, body: ApiErrorBody) {
    super(getErrorBodyMessage(body));
    this.name = "ApiError";
    this.status = status;
    this.errors = body.errors;
    this.details = body.details;
    this.fieldErrors = collectFieldErrors(body);
    this.formErrors = collectFormErrors(body);
  }
}

function getErrorBodyMessage(body: ApiErrorBody) {
  const message =
    typeof body.message === "string" && body.message.trim().length > 0
      ? body.message
      : undefined;
  const error =
    typeof body.error === "string" && body.error.trim().length > 0
      ? body.error
      : undefined;

  return message ?? error ?? "Something went wrong";
}

export function getApiFieldErrors(error: unknown) {
  if (!(error instanceof ApiError)) {
    return {} as Record<string, string>;
  }

  return Object.fromEntries(
    Object.entries(error.fieldErrors).map(([field, messages]) => [
      field,
      messages.join(" "),
    ]),
  );
}

export function getApiFieldError(error: unknown, field: string) {
  return getApiFieldErrors(error)[field];
}

export function getApiErrorMessage(
  error: unknown,
  fallback = "Something went wrong",
) {
  return error instanceof Error ? error.message : fallback;
}

export function getApiFormError(
  error: unknown,
  fallback = "Something went wrong",
) {
  if (error instanceof ApiError) {
    if (error.formErrors.length > 0) {
      return error.formErrors.join(" ");
    }

    if (Object.keys(error.fieldErrors).length > 0) {
      return undefined;
    }
  }

  return getApiErrorMessage(error, fallback);
}

function collectFieldErrors(body: ApiErrorBody) {
  return [body.errors, body.details].reduce<ApiFieldErrors>(
    (fieldErrors, source) => ({
      ...fieldErrors,
      ...extractFieldErrors(source),
    }),
    {},
  );
}

function collectFormErrors(body: ApiErrorBody) {
  return [body.errors, body.details].flatMap((source) => {
    const record = asRecord(source);
    return record ? stringArray(record.formErrors) : [];
  });
}

function extractFieldErrors(source: unknown) {
  const record = asRecord(source);

  if (!record) {
    return {};
  }

  const nestedFieldErrors = asRecord(record.fieldErrors);
  return normalizeFieldErrors(nestedFieldErrors ?? record);
}

function normalizeFieldErrors(record: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(record).flatMap(([field, messages]) => {
      if (field === "fieldErrors" || field === "formErrors") {
        return [];
      }

      const normalizedMessages = stringArray(messages);
      return normalizedMessages.length > 0 ? [[field, normalizedMessages]] : [];
    }),
  );
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }

  return value as Record<string, unknown>;
}

function stringArray(value: unknown) {
  if (typeof value === "string") {
    return [value];
  }

  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export async function apiRequest<T>(path: string, options: RequestInit = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
    throw new ApiError(response.status, body);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}
