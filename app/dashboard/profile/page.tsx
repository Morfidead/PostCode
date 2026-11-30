"use client";

import { type FormEvent, useEffect, useState } from "react";
import { requestApi, requestData, isRecord, useSession } from "@/components/ui/api";
import { formatDate } from "@/components/ui/utils";

export default function ProfilePage() {
  const { user, reload } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleUpdateProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError(""); setNotice("");
    const data = new FormData(e.currentTarget);
    try {
      await requestApi("/api/users/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: String(data.get("firstName") ?? ""),
          lastName: String(data.get("lastName") ?? ""),
        }),
      });
      await reload();
      setNotice("Профиль обновлён.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка обновления профиля.");
    } finally {
      setBusy(false);
    }
  }

  async function handleChangePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setError(""); setNotice("");
    const data = new FormData(form);
    try {
      await requestApi("/api/users/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: String(data.get("currentPassword") ?? ""),
          newPassword: String(data.get("newPassword") ?? ""),
        }),
      });
      form.reset();
      setNotice("Пароль изменён. Остальные сеансы завершены.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка смены пароля.");
    } finally {
      setBusy(false);
    }
  }

  async function handleLogoutAll() {
    setBusy(true); setError(""); setNotice("");
    try {
      await requestApi("/api/auth/logout-all", { method: "POST" });
      setNotice("Все сеансы завершены.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка.");
    } finally {
      setBusy(false);
    }
  }

  const initials = user
    ? `${user.firstName?.[0] ?? user.fullName[0] ?? "П"}${user.lastName?.[0] ?? ""}`.toLocaleUpperCase("ru-RU")
    : "П";

  return (
    <div className="dash-page">
      <h1>Профиль</h1>
      <p className="dash-page-sub">Управляйте личными данными и настройками безопасности.</p>

      {error && <p className="dash-error" role="alert" style={{ marginBottom: 16 }}>{error}</p>}
      {notice && <p className="dash-notice" role="status" style={{ marginBottom: 16 }}>{notice}</p>}

      {/* Profile card */}
      <div className="dash-panel" style={{ marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20 }}>
          <div style={{ width: 60, height: 60, display: "grid", placeItems: "center", borderRadius: "50%", background: "#eef1ff", color: "#1928dc", fontFamily: "Georgia,serif", fontSize: 22 }}>
            {initials}
          </div>
          <div>
            <p style={{ margin: "0 0 4px", fontFamily: "Georgia,serif", fontSize: 20, fontWeight: 500, color: "#14365e" }}>{user?.fullName ?? "…"}</p>
            <p style={{ margin: "0 0 6px", color: "#747884", fontSize: 12 }}>{user?.email}</p>
            <div style={{ display: "flex", gap: 8 }}>
              <span style={{ padding: "3px 10px", borderRadius: 20, background: user?.role === "ADMIN" ? "#1928dc" : "#e9e6df", color: user?.role === "ADMIN" ? "white" : "#747884", fontSize: 10, fontWeight: 700, letterSpacing: ".5px" }}>
                {user?.role === "ADMIN" ? "ADMIN" : "USER"}
              </span>
              <span style={{ padding: "3px 10px", borderRadius: 20, background: "#f0f1ef", color: "#747884", fontSize: 10 }}>
                С {formatDate(user?.createdAt)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 20 }}>
        {/* Edit profile */}
        <div className="dash-panel">
          <h2>Редактировать профиль</h2>
          <form className="dash-form" onSubmit={handleUpdateProfile} key={user?.id}>
            <label>
              Имя
              <input name="firstName" defaultValue={user?.firstName ?? ""} required maxLength={79} autoComplete="given-name" />
            </label>
            <label>
              Фамилия
              <input name="lastName" defaultValue={user?.lastName ?? ""} required maxLength={79} autoComplete="family-name" />
            </label>
            <label>
              Email
              <input value={user?.email ?? ""} disabled style={{ background: "#f8f8f7", color: "#9aa2a8" }} readOnly />
            </label>
            <button className="dash-btn" disabled={busy} type="submit">{busy ? "Сохраняем…" : "Сохранить"}</button>
          </form>
        </div>

        {/* Change password */}
        <div className="dash-panel">
          <h2>Смена пароля</h2>
          <form className="dash-form" onSubmit={handleChangePassword}>
            <label>
              Текущий пароль
              <input name="currentPassword" type="password" autoComplete="current-password" required maxLength={128} />
            </label>
            <label>
              Новый пароль
              <input name="newPassword" type="password" autoComplete="new-password" required minLength={12} maxLength={128} />
            </label>
            <p className="dash-hint">Не менее 12 символов: заглавная и строчная буквы, цифра и специальный символ.</p>
            <button className="dash-btn" disabled={busy} type="submit">{busy ? "Сохраняем…" : "Изменить пароль"}</button>
          </form>
        </div>
      </div>

      {/* Security */}
      <div className="dash-panel" style={{ marginTop: 20 }}>
        <h2>Безопасность</h2>
        <p style={{ color: "#747884", fontSize: 13, marginBottom: 16 }}>Завершение всех активных сеансов выходит из аккаунта на всех устройствах.</p>
        <button className="dash-btn dash-btn--danger" disabled={busy} onClick={() => void handleLogoutAll()} type="button">
          Завершить все сеансы
        </button>
      </div>
    </div>
  );
}
