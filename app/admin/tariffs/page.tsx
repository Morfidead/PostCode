"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { requestData, requestApi, isRecord } from "@/components/ui/api";
import { formatMoney } from "@/components/ui/utils";

interface AdminTariff {
  id: string;
  name: string;
  description: string;
  priceKopecks: string | null;
  billingPeriod: string;
  active: boolean;
  scope?: string;
}

function parseTariff(v: unknown, scope: string): AdminTariff | null {
  if (!isRecord(v) || typeof v.id !== "string" || typeof v.name !== "string") return null;
  return {
    id: v.id,
    name: String(v.name),
    description: String(v.description ?? ""),
    priceKopecks: typeof v.priceKopecks === "string" ? v.priceKopecks : null,
    billingPeriod: String(v.billingPeriod ?? "MONTH"),
    active: Boolean(v.active),
    scope,
  };
}

export default function AdminTariffsPage() {
  const [personalTariffs, setPersonalTariffs] = useState<AdminTariff[]>([]);
  const [companyTariffs, setCompanyTariffs] = useState<AdminTariff[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  const refresh = useCallback(async () => {
    const [personalData, companyData] = await Promise.all([
      requestData<{ tariffs: unknown[] }>("/api/admin/tariffs"),
      requestData<{ tariffs: unknown[] }>("/api/admin/company-tariffs"),
    ]);
    setPersonalTariffs(Array.isArray(personalData.tariffs) ? personalData.tariffs.map((t) => parseTariff(t, "personal")).filter((t): t is AdminTariff => t !== null) : []);
    setCompanyTariffs(Array.isArray(companyData.tariffs) ? companyData.tariffs.map((t) => parseTariff(t, "company")).filter((t): t is AdminTariff => t !== null) : []);
  }, []);

  useEffect(() => {
    refresh()
      .catch((e) => setError(e instanceof Error ? e.message : "Ошибка загрузки."))
      .finally(() => setLoading(false));
  }, [refresh]);

  async function toggleActive(tariff: AdminTariff) {
    const ep = tariff.scope === "company" ? "/api/admin/company-tariffs" : "/api/admin/tariffs";
    setBusy(tariff.id); setError(""); setNotice("");
    try {
      await requestApi(`${ep}/${encodeURIComponent(tariff.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !tariff.active }),
      });
      setNotice(`Тариф "${tariff.name}" ${!tariff.active ? "активирован" : "деактивирован"}.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка.");
    } finally {
      setBusy(null);
    }
  }

  async function updatePrice(e: FormEvent<HTMLFormElement>, tariff: AdminTariff) {
    e.preventDefault();
    const ep = tariff.scope === "company" ? "/api/admin/company-tariffs" : "/api/admin/tariffs";
    const price = priceDrafts[tariff.id] ?? tariff.priceKopecks ?? "";
    if (price && !/^\d{1,19}$/.test(price)) { setError("Цена должна быть целым числом копеек."); return; }
    setBusy(tariff.id); setError(""); setNotice("");
    try {
      await requestApi(`${ep}/${encodeURIComponent(tariff.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceKopecks: price || null }),
      });
      setNotice(`Цена тарифа "${tariff.name}" обновлена.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ошибка.");
    } finally {
      setBusy(null);
    }
  }

  function TariffList({ tariffs, label }: { tariffs: AdminTariff[]; label: string }) {
    return (
      <div className="dash-panel" style={{ marginBottom: 20 }}>
        <h2>{label}</h2>
        {tariffs.length === 0 ? (
          <div className="dash-empty">Тарифов нет.</div>
        ) : (
          <div style={{ display: "grid", gap: 16 }}>
            {tariffs.map((t) => (
              <article key={t.id} style={{ padding: "16px 20px", border: "1px solid #e9e6df", borderRadius: 10, background: t.active ? "white" : "#f8f7f3" }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start", justifyContent: "space-between" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                      <p style={{ margin: 0, fontWeight: 650, fontSize: 15 }}>{t.name}</p>
                      <span style={{ padding: "2px 8px", borderRadius: 20, background: t.active ? "#e8f3eb" : "#f0f1ef", color: t.active ? "#2a805f" : "#747884", fontSize: 10, fontWeight: 700 }}>
                        {t.active ? "Активен" : "Неактивен"}
                      </span>
                      <span style={{ padding: "2px 8px", borderRadius: 20, background: "#eef1ff", color: "#1928dc", fontSize: 10 }}>{t.billingPeriod === "YEAR" ? "Год" : "Месяц"}</span>
                    </div>
                    <p style={{ margin: "0 0 6px", color: "#747884", fontSize: 12 }}>{t.description}</p>
                    <p style={{ margin: 0, fontFamily: "Georgia,serif", fontSize: 22, color: "#1928dc" }}>
                      {t.priceKopecks ? formatMoney(t.priceKopecks) : <span style={{ fontSize: 14, color: "#b94f45" }}>Цена не задана</span>}
                    </p>
                  </div>
                  <button
                    className={`dash-btn ${t.active ? "dash-btn--danger" : ""}`}
                    disabled={busy === t.id || (!t.active && !t.priceKopecks)}
                    title={!t.active && !t.priceKopecks ? "Перед активацией укажите цену." : undefined}
                    onClick={() => void toggleActive(t)}
                    type="button"
                  >
                    {busy === t.id ? "…" : t.active ? "Деактивировать" : "Активировать"}
                  </button>
                </div>
                <form onSubmit={(e) => void updatePrice(e, t)} style={{ display: "flex", gap: 10, alignItems: "flex-end", marginTop: 14, paddingTop: 14, borderTop: "1px solid #e9e6df" }}>
                  <label style={{ display: "grid", gap: 4, fontSize: 11, color: "#66737e" }}>
                    Цена (копейки)
                    <input
                      inputMode="numeric"
                      pattern="[0-9]{1,19}"
                      style={{ minHeight: 36, padding: "6px 10px", border: "1px solid #e1e4e3", borderRadius: 7, fontSize: 13, width: 160 }}
                      value={priceDrafts[t.id] ?? (t.priceKopecks ?? "")}
                      onChange={(e) => setPriceDrafts((d) => ({ ...d, [t.id]: e.target.value }))}
                    />
                  </label>
                  <button className="dash-btn dash-btn--secondary" disabled={busy === t.id} style={{ minHeight: 36 }} type="submit">
                    Сохранить
                  </button>
                </form>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="dash-page">
      <h1>Тарифы</h1>
      <p className="dash-page-sub">Управление личными и корпоративными тарифами.</p>
      {error && <p className="dash-error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}
      {notice && <p className="dash-notice" role="status" style={{ marginBottom: 14 }}>{notice}</p>}
      {loading ? (
        <div className="dash-loading">Загружаем тарифы…</div>
      ) : (
        <>
          <TariffList tariffs={personalTariffs} label="Личные тарифы" />
          <TariffList tariffs={companyTariffs} label="Корпоративные тарифы" />
        </>
      )}
    </div>
  );
}
