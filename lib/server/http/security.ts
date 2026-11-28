import { ApiError } from "./api";

export function assertSameOrigin(request: Request): void {
  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    throw new ApiError(403, "ORIGIN_REQUIRED", "Источник запроса не подтверждён.");
  }

  const configuredOrigin = process.env.APP_ORIGIN?.trim();
  if (process.env.NODE_ENV === "production" && !configuredOrigin) {
    throw new ApiError(500, "ORIGIN_CONFIG_REQUIRED", "Не настроен публичный origin приложения.");
  }

  let requestOrigin: string;
  try {
    requestOrigin = new URL(configuredOrigin || request.url).origin;
  } catch {
    throw new ApiError(500, "INVALID_ORIGIN_CONFIG", "Некорректная конфигурация источника приложения.");
  }

  let suppliedOrigin: string;
  try {
    suppliedOrigin = new URL(originHeader).origin;
  } catch {
    throw new ApiError(403, "ORIGIN_MISMATCH", "Источник запроса не подтверждён.");
  }

  if (suppliedOrigin !== requestOrigin) {
    throw new ApiError(403, "ORIGIN_MISMATCH", "Источник запроса не подтверждён.");
  }
}
