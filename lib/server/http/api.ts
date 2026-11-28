import type { ZodType } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly headers?: Record<string, string>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const NO_STORE = { "Cache-Control": "no-store" };

export function apiSuccess<T>(data: T, status = 200, headers?: HeadersInit): Response {
  const responseHeaders = new Headers(NO_STORE);
  new Headers(headers).forEach((value, key) => responseHeaders.set(key, value));
  return Response.json({ data }, { status, headers: responseHeaders });
}

export function withApiErrors(
  handler: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return async (request) => {
    try {
      return await handler(request);
    } catch (error) {
      if (error instanceof ApiError) {
        return apiFailure(error);
      }

      console.error(
        "Unhandled API error",
        request.method,
        redactedPathname(request.url),
        error instanceof Error ? error.name : "UnknownError",
      );
      return apiFailure(new ApiError(500, "INTERNAL_ERROR", "Произошла внутренняя ошибка."));
    }
  };
}

export async function parseJsonBody<T>(request: Request, schema: ZodType<T>): Promise<T> {
  const maxBytes = 16 * 1024;
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    throw new ApiError(413, "BODY_TOO_LARGE", "Размер запроса превышает допустимый.");
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new ApiError(400, "INVALID_JSON", "Ожидалось JSON-тело запроса.");
  }

  const decoder = new TextDecoder();
  let text = "";
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new ApiError(413, "BODY_TOO_LARGE", "Размер запроса превышает допустимый.");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Некорректный JSON.");
  }

  const result = schema.safeParse(json);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message,
    }));
    throw new ApiError(400, "VALIDATION_ERROR", "Проверьте введённые данные.", details);
  }

  return result.data;
}

function redactedPathname(requestUrl: string): string {
  const pathname = new URL(requestUrl).pathname;
  return pathname.replace(
    /^\/api\/invitations\/[^/]+\/accept$/,
    "/api/invitations/[redacted]/accept",
  );
}

function apiFailure(error: ApiError): Response {
  const headers = new Headers(NO_STORE);
  for (const [name, value] of Object.entries(error.headers ?? {})) {
    headers.set(name, value);
  }
  return Response.json(
    {
      error: {
        code: error.code,
        message: error.message,
        ...(error.details === undefined ? {} : { details: error.details }),
      },
    },
    { status: error.status, headers },
  );
}
