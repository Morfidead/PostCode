"use client";

import { useCallback, useEffect, useState } from "react";

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Reads response, throws ApiError with server message on failure. */
export async function requestApi<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "same-origin", cache: "no-store" });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) return {} as T;
    throw new ApiError(response.status, "Сервер вернул некорректный ответ.");
  }
  if (!response.ok) {
    const body = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
    const message = typeof body?.message === "string" ? body.message : "Не удалось выполнить запрос.";
    throw new ApiError(response.status, message);
  }
  return payload as T;
}

/** Returns parsed `data` object from a standard API envelope `{ data: ... }`. */
export async function requestData<T = Record<string, unknown>>(url: string, init?: RequestInit): Promise<T> {
  const payload = await requestApi<Record<string, unknown>>(url, init);
  if (!isRecord(payload) || !isRecord(payload.data)) {
    throw new Error("Сервер вернул данные неожиданного формата.");
  }
  return payload.data as T;
}

export function jsonInit(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  role: "USER" | "ADMIN";
  createdAt: string;
}

export function parseSessionUser(value: unknown): SessionUser | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.email !== "string" ||
    typeof value.fullName !== "string" ||
    (value.role !== "USER" && value.role !== "ADMIN") ||
    typeof value.createdAt !== "string"
  ) return null;
  return {
    id: value.id,
    email: value.email,
    fullName: value.fullName,
    firstName: typeof value.firstName === "string" ? value.firstName : null,
    lastName: typeof value.lastName === "string" ? value.lastName : null,
    role: value.role,
    createdAt: value.createdAt,
  };
}

/** Session state: `null` while checking, `false` when unauthenticated. */
export function useSession() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [state, setState] = useState<"loading" | "authenticated" | "anonymous">("loading");

  const reload = useCallback(async () => {
    try {
      const payload = await requestApi<Record<string, unknown>>("/api/auth/me");
      const data = isRecord(payload) ? isRecord(payload.data) ? payload.data : payload : null;
      const parsed = parseSessionUser(isRecord(data) ? data.user : null);
      if (parsed) {
        setUser(parsed);
        setState("authenticated");
      } else {
        setUser(null);
        setState("anonymous");
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        setState("anonymous");
      } else {
        setUser(null);
        setState("anonymous");
      }
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { user, state, reload, setUser: (user: SessionUser | null) => {
    setUser(user);
    setState(user ? "authenticated" : "anonymous");
  } };
}

export function signOut(path: "/api/auth/logout" | "/api/auth/logout-all" = "/api/auth/logout") {
  return requestApi(path, { method: "POST" });
}
