"use client";

import { useEffect, useState, type FormEvent } from "react";

interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  firstName: string | null;
  lastName: string | null;
  role: "USER" | "ADMIN";
  createdAt: string;
}

interface ApiErrorBody {
  error?: { message?: string };
  data?: { user?: unknown };
}

class AuthRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "AuthRequestError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function parseUser(value: unknown): AuthUser | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.email !== "string" ||
    typeof value.fullName !== "string" ||
    (value.role !== "USER" && value.role !== "ADMIN") ||
    typeof value.createdAt !== "string"
  ) {
    return null;
  }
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

async function sendApiRequest(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { ...init, credentials: "same-origin" });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new AuthRequestError(response.status, "Сервер вернул некорректный ответ.");
  }
  if (!response.ok) {
    const body = isRecord(payload) ? payload as ApiErrorBody : null;
    throw new AuthRequestError(
      response.status,
      body?.error?.message ?? "Не удалось выполнить запрос.",
    );
  }
  return payload;
}

function userFromPayload(payload: unknown): AuthUser {
  if (isRecord(payload) && isRecord(payload.data)) {
    const user = parseUser(payload.data.user);
    if (user) return user;
  }
  throw new Error("Не удалось получить профиль пользователя.");
}

interface AuthPanelProps {
  onAuthChange?: () => void;
}

export function AuthPanel({ onAuthChange }: AuthPanelProps) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function loadCurrentUser() {
      try {
        const payload = await sendApiRequest("/api/auth/me", {
          signal: controller.signal,
        });
        setUser(userFromPayload(payload));
      } catch (loadError) {
        if (loadError instanceof AuthRequestError && loadError.status === 401) {
          setUser(null);
          return;
        }
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить профиль.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void loadCurrentUser();
    return () => controller.abort();
  }, []);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const formData = new FormData(event.currentTarget);
    const payload: Record<string, string | boolean> = {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    };
    if (mode === "register") {
      payload.firstName = String(formData.get("firstName") ?? "");
      payload.lastName = String(formData.get("lastName") ?? "");
      payload.consentAccepted = formData.get("consentAccepted") === "on";
    }

    try {
      const result = await sendApiRequest(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      setUser(userFromPayload(result));
      onAuthChange?.();
      setNotice(mode === "register" ? "Аккаунт создан." : "Вы вошли в аккаунт.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось выполнить запрос.");
    } finally {
      setBusy(false);
    }
  }

  async function endSessions(path: "/api/auth/logout" | "/api/auth/logout-all") {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await sendApiRequest(path, { method: "POST" });
      setUser(null);
      setMode("login");
      onAuthChange?.();
      setNotice(path.endsWith("logout-all") ? "Все сеансы завершены." : "Вы вышли из аккаунта.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось завершить сеанс.");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    try {
      const result = await sendApiRequest("/api/users/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: String(formData.get("currentPassword") ?? ""),
          newPassword: String(formData.get("newPassword") ?? ""),
        }),
      });
      setUser(userFromPayload(result));
      form.reset();
      setNotice("Пароль изменён. Остальные сеансы завершены.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось изменить пароль.");
    } finally {
      setBusy(false);
    }
  }

  async function changeProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    const formData = new FormData(event.currentTarget);
    try {
      const result = await sendApiRequest("/api/users/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: String(formData.get("firstName") ?? ""),
          lastName: String(formData.get("lastName") ?? ""),
        }),
      });
      setUser(userFromPayload(result));
      setNotice("Профиль обновлён.");
      onAuthChange?.();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Не удалось обновить профиль.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="auth-panel" role="status">Загружаем профиль…</div>;
  }

  if (user) {
    const initials = `${user.firstName?.[0] ?? user.fullName[0] ?? "П"}${user.lastName?.[0] ?? ""}`.toLocaleUpperCase("ru-RU");
    return (
      <div className="auth-panel">
        <div className="profile">
          <div className="avatar" aria-hidden="true">{initials}</div>
          <div><small>АККАУНТ</small><h3>{user.fullName}</h3><span>{user.email}</span></div>
        </div>
        <div className="auth-actions">
          <button className="auth-link" type="button" disabled={busy} onClick={() => void endSessions("/api/auth/logout")}>Выйти</button>
          <button className="auth-link" type="button" disabled={busy} onClick={() => void endSessions("/api/auth/logout-all")}>Завершить все сеансы</button>
        </div>
        <details className="auth-password">
          <summary>Изменить имя</summary>
          <form onSubmit={changeProfile}>
            <label>Имя<input name="firstName" autoComplete="given-name" defaultValue={user.firstName ?? ""} required maxLength={79} /></label>
            <label>Фамилия<input name="lastName" autoComplete="family-name" defaultValue={user.lastName ?? ""} required maxLength={79} /></label>
            <button className="button" type="submit" disabled={busy}>{busy ? "Сохраняем…" : "Сохранить профиль"}</button>
          </form>
        </details>
        <details className="auth-password">
          <summary>Сменить пароль</summary>
          <form onSubmit={changePassword}>
            <label>Текущий пароль<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} /></label>
            <label>Новый пароль<input name="newPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
            <small>Не менее 12 символов: заглавная и строчная буквы, цифра и специальный символ.</small>
            <button className="button" type="submit" disabled={busy}>{busy ? "Сохраняем…" : "Изменить пароль"}</button>
          </form>
        </details>
        {notice && <p className="auth-message" role="status">{notice}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="auth-panel">
      <div className="auth-switch" role="group" aria-label="Действие с аккаунтом">
        <button type="button" aria-pressed={mode === "login"} onClick={() => { setMode("login"); setError(""); }}>Вход</button>
        <button type="button" aria-pressed={mode === "register"} onClick={() => { setMode("register"); setError(""); }}>Регистрация</button>
      </div>
      <form onSubmit={submitAuth}>
        {mode === "register" && <>
          <label>Имя<input name="firstName" autoComplete="given-name" required maxLength={79} /></label>
          <label>Фамилия<input name="lastName" autoComplete="family-name" required maxLength={79} /></label>
        </>}
        <label>Email<input name="email" type="email" autoComplete="email" required maxLength={320} /></label>
        <label>Пароль<input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={mode === "register" ? 12 : 1} maxLength={128} /></label>
        {mode === "register" && <>
          <small className="auth-hint">Не менее 12 символов: заглавная и строчная буквы, цифра и специальный символ.</small>
          <label className="auth-consent"><input name="consentAccepted" type="checkbox" required />Я даю согласие на обработку персональных данных.</label>
          <small className="auth-hint">Согласие на рекламные рассылки не включено. Регистрация доступна после настройки утверждённой версии согласия.</small>
        </>}
        <button className="button" type="submit" disabled={busy}>{busy ? "Подождите…" : mode === "login" ? "Войти" : "Создать аккаунт"}</button>
      </form>
      {notice && <p className="auth-message" role="status">{notice}</p>}
      {error && <p className="auth-error" role="alert">{error}</p>}
    </div>
  );
}
