"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { requestData, isRecord } from "@/components/ui/api";
import { formatMoney } from "@/components/ui/utils";
import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";
import "../premium/premium.css";

interface Tariff {
  id: string;
  name: string;
  description: string;
  priceKopecks: string | null;
  billingPeriod: "MONTH" | "YEAR";
  active: boolean;
}

function parseTariff(value: unknown): Tariff | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== "string" ||
    typeof value.name !== "string" ||
    typeof value.description !== "string" ||
    (value.priceKopecks !== null && typeof value.priceKopecks !== "string") ||
    (value.billingPeriod !== "MONTH" && value.billingPeriod !== "YEAR") ||
    typeof value.active !== "boolean"
  ) return null;
  return {
    id: value.id,
    name: value.name,
    description: value.description,
    priceKopecks: value.priceKopecks,
    billingPeriod: value.billingPeriod,
    active: value.active,
  };
}

const FEATURES = [
  "Приоритетная сдача отправлений",
  "Онлайн-оформление отправлений",
  "Электронная запись в отделение",
  "Цифровые сервисы партнёров",
  "Бонусная программа",
  "История платежей",
];

export default function TariffsPage() {
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    requestData<{ tariffs: unknown[] }>("/api/tariffs")
      .then((data) => {
        const list = Array.isArray(data.tariffs) ? data.tariffs.map(parseTariff).filter((t): t is Tariff => t !== null) : [];
        setTariffs(list.filter((t) => t.active));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Ошибка загрузки тарифов."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <SiteNav />
      <main>
        {/* Page hero */}
        <section style={{ background: "var(--sand)", padding: "72px 0 60px" }}>
          <div className="p-container">
            <span className="eyebrow"><i /> Выберите план</span>
            <h1 style={{ fontFamily: "Georgia,serif", fontSize: "clamp(36px,5vw,56px)", fontWeight: 500, color: "#14365e", letterSpacing: "-1.5px", lineHeight: 1.08, margin: "16px 0 14px", maxWidth: 560 }}>
              Тарифы<br />Почты Премиум
            </h1>
            <p style={{ color: "#74808b", fontSize: 15, lineHeight: 1.75, maxWidth: 480, margin: 0 }}>
              Прозрачные условия, без скрытых платежей. Выберите подходящий тариф и подключите подписку в личном кабинете.
            </p>
          </div>
        </section>

        {/* Tariffs grid */}
        <section className="section" style={{ background: "white", padding: "72px 0" }}>
          <div className="p-container">
            {error && (
              <p style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: "12px 16px", color: "#b91c1c", fontSize: 13, marginBottom: 32 }} role="alert">{error}</p>
            )}
            {loading ? (
              <div style={{ textAlign: "center", padding: "60px 0", color: "#9aa2a8" }}>Загружаем тарифы…</div>
            ) : tariffs.length === 0 ? (
              <div style={{ textAlign: "center", padding: "60px 0" }}>
                <p style={{ color: "#74808b", fontSize: 15, marginBottom: 20 }}>Тарифы пока не опубликованы.</p>
                <p style={{ color: "#9aa2a8", fontSize: 12 }}>Вернитесь позже или свяжитесь с нами через форму на <Link href="/premium" style={{ color: "#1928dc" }}>странице Почта Премиум</Link>.</p>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
                {tariffs.map((tariff, index) => (
                  <article key={tariff.id} style={{
                    border: index === 0 ? "2px solid #1928dc" : "1px solid #e8e6df",
                    borderRadius: 14,
                    padding: "28px 26px",
                    background: index === 0 ? "#f4f7ff" : "white",
                    position: "relative",
                    boxShadow: index === 0 ? "0 20px 50px rgba(25,40,220,.1)" : "none",
                  }}>
                    {index === 0 && (
                      <span style={{ position: "absolute", top: -12, left: 24, background: "#1928dc", color: "white", fontSize: 9, fontWeight: 700, letterSpacing: "1px", padding: "4px 10px", borderRadius: 20 }}>
                        ПОПУЛЯРНЫЙ
                      </span>
                    )}
                    <small style={{ color: "#9aa2a8", fontSize: 10, fontWeight: 700, letterSpacing: "1.3px", textTransform: "uppercase" }}>
                      {tariff.billingPeriod === "YEAR" ? "Годовой" : "Месячный"}
                    </small>
                    <h2 style={{ margin: "10px 0 6px", fontFamily: "Georgia,serif", fontSize: 22, fontWeight: 500, color: "#14365e" }}>
                      {tariff.name}
                    </h2>
                    <p style={{ margin: "0 0 20px", color: "#74808b", fontSize: 13, lineHeight: 1.6 }}>
                      {tariff.description}
                    </p>
                    <div style={{ marginBottom: 24 }}>
                      <span style={{ fontFamily: "Georgia,serif", fontSize: 36, fontWeight: 500, color: "#1928dc" }}>
                        {tariff.priceKopecks ? formatMoney(tariff.priceKopecks) : "—"}
                      </span>
                      {tariff.priceKopecks && (
                        <span style={{ color: "#9aa2a8", fontSize: 12, marginLeft: 6 }}>
                          / {tariff.billingPeriod === "YEAR" ? "год" : "месяц"}
                        </span>
                      )}
                    </div>
                    <ul style={{ padding: 0, margin: "0 0 24px", listStyle: "none", display: "grid", gap: 8 }}>
                      {FEATURES.map((feature) => (
                        <li key={feature} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 12, color: "#4d6274" }}>
                          <span style={{ color: "#2a805f", fontSize: 14, flexShrink: 0 }}>✓</span>
                          {feature}
                        </li>
                      ))}
                    </ul>
                    <Link
                      href="/dashboard/subscription"
                      className="button"
                      style={{
                        display: "block",
                        textAlign: "center",
                        background: index === 0 ? "#1928dc" : "transparent",
                        color: index === 0 ? "white" : "#1928dc",
                        border: index === 0 ? "none" : "1px solid #1928dc",
                        fontSize: 13,
                        minHeight: 44,
                      }}
                    >
                      Подключить
                    </Link>
                  </article>
                ))}
              </div>
            )}

            <p style={{ marginTop: 32, color: "#9aa2a8", fontSize: 10, lineHeight: 1.6, textAlign: "center" }}>
              Демонстрационная концепция. Условия не подтверждены. Не является публичной офертой.
            </p>
          </div>
        </section>

        {/* FAQ */}
        <section className="section faq-section" style={{ padding: "72px 0" }}>
          <div className="p-container">
            <div className="section-heading">
              <span className="eyebrow">Вопросы и ответы</span>
              <h2>Часто задают</h2>
            </div>
            <div className="faq-list" style={{ maxWidth: 640 }}>
              {[
                { q: "Как подключить подписку?", a: "Зарегистрируйтесь или войдите в личный кабинет, перейдите в раздел «Подписка» и выберите тариф. Подключение выполняется демонстрационно." },
                { q: "Можно ли отменить подписку?", a: "Да. В личном кабинете в разделе «Подписка» нажмите «Отменить». Отмена действует немедленно в демонстрационном режиме." },
                { q: "Как работают бонусы?", a: "После подключения подписки в разделе «Бонусы» появятся доступные предложения. Нажмите «Активировать», чтобы использовать бонус." },
                { q: "Есть ли корпоративные тарифы?", a: "Да, для компаний доступны корпоративные тарифы. Перейдите в раздел «Корпоративный аккаунт» в личном кабинете для управления." },
              ].map(({ q, a }) => (
                <details key={q}>
                  <summary>{q}<b>+</b></summary>
                  <p>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
