"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { requestApi, ApiError, parseSessionUser, isRecord } from "@/components/ui/api";
import "../premium/premium.css";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Redirect if already signed in
  useEffect(() => {
    requestApi<Record<string, unknown>>("/api/auth/me")
      .then((payload) => {
        const data = isRecord(payload.data) ? payload.data : payload;
        const user = parseSessionUser(isRecord(data) && "user" in data ? data.user : data);
        if (user) router.replace("/dashboard");
      })
      .catch(() => {/* not signed in */});
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    const formData = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    };

    if (mode === "register") {
      body.firstName = String(formData.get("firstName") ?? "");
      body.lastName = String(formData.get("lastName") ?? "");
      body.consentAccepted = formData.get("consentAccepted") === "on";
    }

    try {
      await requestApi(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось выполнить запрос.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* Minimal header */}
      <header className="site-header">
        <div className="p-container header-inner">
          <Link className="brand" href="/">
            <span className="brand-mark" aria-hidden="true">П</span>
            <span>почта<strong>премиум</strong></span>
          </Link>
          <nav className="primary-navigation" aria-label="Навигация">
            <Link href="/">Главная</Link>
            <Link href="/premium">Почта Премиум</Link>
            <Link href="/tariffs">Тарифы</Link>
          </nav>
        </div>
      </header>

      <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "60px 20px", background: "var(--sand)" }}>
        <div style={{ width: "100%", maxWidth: 420 }}>
          {/* Card */}
          <article style={{ background: "white", borderRadius: 14, border: "1px solid #e8e6df", padding: "36px 32px", boxShadow: "0 20px 50px rgba(0,0,0,.08)" }}>
            <div style={{ marginBottom: 28 }}>
              <span className="eyebrow"><i /> {mode === "login" ? "С возвращением" : "Регистрация"}</span>
              <h1 style={{ marginTop: 12, fontFamily: "Georgia,serif", fontSize: 28, fontWeight: 500, color: "#14365e", letterSpacing: "-0.5px", lineHeight: 1.2 }}>
                {mode === "login" ? "Войдите в кабинет" : "Создайте аккаунт"}
              </h1>
            </div>

            {/* Mode switcher */}
            <div className="auth-switch" role="group" aria-label="Режим авторизации" style={{ marginBottom: 20 }}>
              <button type="button" aria-pressed={mode === "login"} onClick={() => { setMode("login"); setError(""); }}>
                Вход
              </button>
              <button type="button" aria-pressed={mode === "register"} onClick={() => { setMode("register"); setError(""); }}>
                Регистрация
              </button>
            </div>

            <form className="auth-panel" onSubmit={handleSubmit} style={{ gap: 14 }}>
              {mode === "register" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <label>
                    Имя
                    <input name="firstName" autoComplete="given-name" required maxLength={79} />
                  </label>
                  <label>
                    Фамилия
                    <input name="lastName" autoComplete="family-name" required maxLength={79} />
                  </label>
                </div>
              )}
              <label>
                Email
                <input name="email" type="email" autoComplete="email" required maxLength={320} />
              </label>
              <label>
                Пароль
                <input
                  name="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "register" ? 12 : 1}
                  maxLength={128}
                />
              </label>
              {mode === "register" && (
                <>
                  <small className="auth-hint">
                    Не менее 12 символов: заглавная и строчная буквы, цифра и специальный символ.
                  </small>
                  <label className="auth-consent">
                    <input name="consentAccepted" type="checkbox" required />
                    Я даю согласие на обработку персональных данных.
                  </label>
                </>
              )}

              {error && <p className="auth-error" role="alert" style={{ margin: 0 }}>{error}</p>}
              {notice && <p className="auth-message" role="status" style={{ margin: 0 }}>{notice}</p>}

              <button className="button" type="submit" disabled={busy} style={{ marginTop: 4 }}>
                {busy ? "Подождите…" : mode === "login" ? "Войти" : "Создать аккаунт"}
              </button>
            </form>

            <p style={{ marginTop: 20, textAlign: "center", color: "#9aa2a8", fontSize: 11 }}>
              {mode === "login" ? (
                <>Нет аккаунта? <button type="button" onClick={() => setMode("register")} style={{ border: 0, background: "none", color: "#1928dc", fontSize: 11, cursor: "pointer", fontWeight: 700 }}>Зарегистрироваться</button></>
              ) : (
                <>Уже есть аккаунт? <button type="button" onClick={() => setMode("login")} style={{ border: 0, background: "none", color: "#1928dc", fontSize: 11, cursor: "pointer", fontWeight: 700 }}>Войти</button></>
              )}
            </p>
          </article>

          <p style={{ marginTop: 20, textAlign: "center", color: "#9aa2a8", fontSize: 10, lineHeight: 1.5 }}>
            Демонстрационная система. Реальных платежей нет.
          </p>
        </div>
      </main>
    </>
  );
}
