"use client";

import { useCallback, useEffect, useState } from "react";
import { requestData, isRecord, ApiError } from "@/components/ui/api";
import { formatDate } from "@/components/ui/utils";

interface Bonus {
  id: string;
  title: string;
  description: string;
  terms: string;
  category: string;
  demoOnly: boolean;
}

interface Activation {
  id: string;
  bonusTitle: string;
  status: string;
  activatedAt: string;
  expiresAt: string | null;
}

function parseBonus(v: unknown): Bonus | null {
  if (!isRecord(v) || typeof v.id !== "string" || typeof v.title !== "string" || typeof v.description !== "string" || typeof v.terms !== "string" || typeof v.category !== "string" || typeof v.demoOnly !== "boolean") return null;
  return { id: v.id, title: v.title, description: v.description, terms: v.terms, category: v.category, demoOnly: v.demoOnly };
}

const CATEGORY_ICONS: Record<string, string> = {
  "DIGITAL": "◉", "POST": "↗", "SHOP": "✳", "COMFORT": "⌂",
};

export default function BonusesPage() {
  const [bonuses, setBonuses] = useState<Bonus[]>([]);
  const [activations, setActivations] = useState<Activation[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    const [availableData, historyData] = await Promise.all([
      requestData<{ bonuses: unknown[] }>("/api/bonuses/available"),
      requestData<{ activations: unknown[] }>("/api/bonuses/history").catch(() => ({ activations: [] })),
    ]);
    setBonuses(Array.isArray(availableData.bonuses) ? availableData.bonuses.map(parseBonus).filter((b): b is Bonus => b !== null) : []);
    setActivations(
      Array.isArray(historyData.activations)
        ? historyData.activations.filter(isRecord).map((a) => {
            const rec = a as Record<string, unknown>;
            return {
              id: String(rec.id ?? ""),
              bonusTitle: isRecord(rec.bonus) ? String(rec.bonus.title ?? "Бонус") : "Бонус",
              status: String(rec.status ?? ""),
              activatedAt: String(rec.activatedAt ?? ""),
              expiresAt: typeof rec.expiresAt === "string" ? rec.expiresAt : null,
            };
          })
        : [],
    );
  }, []);

  useEffect(() => {
    refresh()
      .catch((e) => setError(e instanceof Error ? e.message : "Ошибка загрузки."))
      .finally(() => setLoading(false));
  }, [refresh]);

  async function activate(id: string) {
    setBusy(id); setError(""); setNotice("");
    try {
      await requestData(`/api/bonuses/${id}/activate`, { method: "POST" });
      setNotice("Бонус активирован.");
      await refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setError("Для активации бонусов войдите в аккаунт.");
      } else {
        setError(e instanceof Error ? e.message : "Не удалось активировать бонус.");
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="dash-page">
      <h1>Бонусы</h1>
      <p className="dash-page-sub">Специальные предложения для подписчиков Почты Премиум.</p>

      {error && <p className="dash-error" role="alert" style={{ marginBottom: 16 }}>{error}</p>}
      {notice && <p className="dash-notice" role="status" style={{ marginBottom: 16 }}>{notice}</p>}

      {loading ? (
        <div className="dash-loading">Загружаем бонусы…</div>
      ) : (
        <>
          {/* Available */}
          <div className="dash-panel">
            <h2>Доступные предложения</h2>
            {bonuses.length === 0 ? (
              <div className="dash-empty">Для активации бонусов нужна действующая подписка; доступных предложений сейчас нет.</div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 16 }}>
                {bonuses.map((bonus) => (
                  <article key={bonus.id} style={{ display: "grid", gap: 10, padding: "20px", border: "1px solid #e9e6df", borderRadius: 12, background: "#faf8f0" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ width: 38, height: 38, display: "grid", placeItems: "center", borderRadius: 10, background: "#eef1ff", color: "#1928dc", fontSize: 18 }}>◈</span>
                      <div>
                        <small style={{ color: "#9aa2a8", fontSize: 9, fontWeight: 700, letterSpacing: "1px", textTransform: "uppercase" }}>{bonus.category}</small>
                        <p style={{ margin: "2px 0 0", fontWeight: 650, fontSize: 14 }}>{bonus.title}</p>
                      </div>
                      {bonus.demoOnly && <span style={{ marginLeft: "auto", padding: "3px 8px", borderRadius: 20, background: "#f6f0e4", color: "#a77642", fontSize: 8, fontWeight: 700 }}>DEMO</span>}
                    </div>
                    <p style={{ margin: 0, fontSize: 12, color: "#5b6772", lineHeight: 1.6 }}>{bonus.description}</p>
                    <p style={{ margin: 0, fontSize: 10, color: "#9aa2a8", lineHeight: 1.5 }}>{bonus.terms}</p>
                    <button
                      className="dash-btn"
                      style={{ marginTop: "auto" }}
                      disabled={busy === bonus.id}
                      onClick={() => void activate(bonus.id)}
                      type="button"
                    >
                      {busy === bonus.id ? "Активируем…" : "Активировать"}
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>

          {/* History */}
          <div className="dash-panel">
            <h2>Активированные бонусы</h2>
            {activations.length === 0 ? (
              <div className="dash-empty">Вы пока не активировали бонусы.</div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table">
                  <thead>
                    <tr>
                      <th>Бонус</th>
                      <th>Активирован</th>
                      <th>Действует до</th>
                      <th>Статус</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activations.map((a) => (
                      <tr key={a.id}>
                        <td style={{ fontWeight: 650 }}>{a.bonusTitle}</td>
                        <td>{formatDate(a.activatedAt)}</td>
                        <td>{formatDate(a.expiresAt)}</td>
                        <td>
                          <span className={`dash-badge-status ${a.status === "ACTIVE" ? "is-active" : ""}`}>
                            <i />
                            {a.status === "ACTIVE" ? "Активен" : a.status === "EXPIRED" ? "Истёк" : a.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
