type ValidationErrors = {
  fieldErrors?: Record<string, string[]>;
  formErrors?: string[];
};

type ApiErrorBody = {
  error?: string;
  message?: string;
  details?: ValidationErrors;
  errors?: ValidationErrors;
};

export type ApiFieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  status: number;
  fieldErrors: ApiFieldErrors;
  formErrors: string[];

  constructor(status: number, body: ApiErrorBody) {
    super(body.message || body.error || "Something went wrong");

    this.name = "ApiError";
    this.status = status;

    const validation = body.details ?? body.errors;

    this.fieldErrors = validation?.fieldErrors ?? {};
    this.formErrors = validation?.formErrors ?? [];
  }
}

export function shouldVerifyMutationResult(error: unknown) {
  return !(error instanceof ApiError) || error.status === 408 || error.status >= 500;
}

export function getApiFieldErrors(error: unknown) {
  if (!(error instanceof ApiError)) return {};

  return Object.fromEntries(
    Object.entries(error.fieldErrors).map(([field, messages]) => [
      field,
      messages.join(" "),
    ]),
  ) as Record<string, string>;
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
    if (error.formErrors.length) return error.formErrors.join(" ");
    if (Object.keys(error.fieldErrors).length) return undefined;
  }

  return getApiErrorMessage(error, fallback);
}

export async function apiRequest<T>(path: string, options: RequestInit = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, body);
  }

  if (response.status === 204) return undefined as T;

  return response.json() as Promise<T>;
}
