"use client";
import type { ReactNode } from "react";
import "./premium.css";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { PersonalAccountPanel } from "@/components/personal-account-panel";
import { CorporateAccountPanel } from "@/components/corporate-account-panel";
import {
  calculateBusinessMetrics,
  calculateSavings,
  DEFAULT_CONDITIONAL_SAVINGS,
  formatMoney,
  formatMoneyString,
  type BenefitUsage,
  type ConditionalSavingsAssumptions,
} from "@/lib/finance";

/* ── constants ── */
const DEMO_USERS = calculateBusinessMetrics(12_480, 3_820, 0);

const INITIAL_USAGE: Record<keyof BenefitUsage, string> = {
  shipments: "0", parcels: "0", additionalServices: "0",
};
const INITIAL_ASSUMPTIONS: Record<keyof ConditionalSavingsAssumptions, string> = {
  shipmentKopecks: (DEFAULT_CONDITIONAL_SAVINGS.shipmentKopecks / 100).toFixed(2),
  parcelKopecks: (DEFAULT_CONDITIONAL_SAVINGS.parcelKopecks / 100).toFixed(2),
  additionalServiceKopecks: (DEFAULT_CONDITIONAL_SAVINGS.additionalServiceKopecks / 100).toFixed(2),
};

const NAV = [
  { href: "#advantages", label: "Преимущества" },
  { href: "#partners", label: "Партнёры" },
  { href: "#calculator", label: "Калькулятор" },
  { href: "#business", label: "Бизнесу" },
  { href: "#faq", label: "Вопросы" },
];

/* ── helpers ── */
interface ParsedField<T> { value: T; error: string | null; }

function parseCount(raw: string, label: string): ParsedField<number> {
  if (raw === "") return { value: 0, error: null };
  if (!/^\d+$/.test(raw)) return { value: 0, error: `${label}: укажите целое число от 0 до 99.` };
  const v = Number(raw);
  if (!Number.isSafeInteger(v) || v > 99) return { value: 0, error: `${label}: укажите значение от 0 до 99.` };
  return { value: v, error: null };
}

function parseRubles(raw: string, label: string): ParsedField<number> {
  if (raw === "") return { value: 0, error: null };
  const m = /^(?:(\d+)(?:\.(\d{0,2}))?|\.(\d{1,2}))$/.exec(raw);
  if (!m) return { value: 0, error: `${label}: укажите сумму с точностью до копеек.` };
  const rubles = BigInt(m[1] ?? "0");
  const frac = m[3] ?? m[2] ?? "";
  const kopecks = rubles * 100n + BigInt(frac.padEnd(2, "0") || "0");
  if (kopecks > 100_000_000n) return { value: 0, error: `${label}: максимальная сумма — 1 000 000 ₽.` };
  return { value: Number(kopecks), error: null };
}

function safeKopecks(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const n = BigInt(value);
  return n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : null;
}

function recordEvent(type: "SITE_VISIT" | "TARIFF_VIEW", page: "/" | "/premium") {
  void fetch("/api/analytics/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventType: type, properties: { page } }),
    keepalive: true,
  }).catch(() => {});
}

/* ── micro-components ── */
function Btn({
  children, href, onClick, secondary = false,
}: { children: ReactNode; href?: string; onClick?: () => void; secondary?: boolean; }) {
  const cls = `button${secondary ? " button-secondary" : ""}`;
  if (href) return <a className={cls} href={href} onClick={onClick}>{children}</a>;
  return <button className={cls} onClick={onClick} type="button">{children}</button>;
}

function Money({ amount }: { amount: number }) {
  return <>{formatMoney(amount)}</>;
}

/* ═══════════════════════════════════════════════
   PAGE COMPONENT
   ═══════════════════════════════════════════════ */
export default function PremiumPage() {
  const [usageInputs, setUsageInputs] = useState(INITIAL_USAGE);
  const [assumptionInputs, setAssumptionInputs] = useState(INITIAL_ASSUMPTIONS);
  const [employees, setEmployees] = useState(12);
  const [subStatus, setSubStatus] = useState<"inactive" | "pending" | "active" | "paused">("inactive");
  const [tariffPriceKopecks, setTariffPriceKopecks] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [leadBusy, setLeadBusy] = useState(false);
  const [leadError, setLeadError] = useState("");
  const [leadNotice, setLeadNotice] = useState("");

  /* analytics */
  useEffect(() => {
    recordEvent("SITE_VISIT", "/premium");
    const el = document.getElementById("account");
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { recordEvent("TARIFF_VIEW", "/premium"); obs.disconnect(); }
    }, { threshold: 0.25 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  /* derived state */
  const priceKopecks = safeKopecks(tariffPriceKopecks);
  const priceLabel = tariffPriceKopecks === null ? "Тариф уточняется" : formatMoneyString(tariffPriceKopecks);

  const parsed = useMemo(() => {
    const s = parseCount(usageInputs.shipments, "Отправления");
    const p = parseCount(usageInputs.parcels, "Полученные посылки");
    const a = parseCount(usageInputs.additionalServices, "Дополнительные услуги");
    const sk = parseRubles(assumptionInputs.shipmentKopecks, "Отправление");
    const pk = parseRubles(assumptionInputs.parcelKopecks, "Полученная посылка");
    const ak = parseRubles(assumptionInputs.additionalServiceKopecks, "Дополнительная услуга");
    const errors = [s.error, p.error, a.error, sk.error, pk.error, ak.error].filter((e): e is string => e !== null);
    return {
      usage: { shipments: s.value, parcels: p.value, additionalServices: a.value },
      assumptions: { shipmentKopecks: sk.value, parcelKopecks: pk.value, additionalServiceKopecks: ak.value },
      errors,
      fieldErrors: { shipments: s.error, parcels: p.error, additionalServices: a.error, shipmentKopecks: sk.error, parcelKopecks: pk.error, additionalServiceKopecks: ak.error },
    };
  }, [usageInputs, assumptionInputs]);

  const { usage, assumptions } = parsed;
  const estimate = useMemo(
    () => parsed.errors.length === 0 ? calculateSavings(usage, priceKopecks, assumptions) : null,
    [parsed, usage, assumptions, priceKopecks],
  );
  const teamEstimate = useMemo(
    () => parsed.errors.length === 0
      ? calculateSavings({ shipments: usage.shipments * employees, parcels: usage.parcels * employees, additionalServices: usage.additionalServices * employees }, priceKopecks, assumptions)
      : null,
    [employees, usage, assumptions, priceKopecks, parsed],
  );
  const metrics = calculateBusinessMetrics(
    DEMO_USERS.registeredUsers + (subStatus === "inactive" ? 0 : 1),
    DEMO_USERS.payingUsers + (subStatus === "active" ? 1 : 0),
    priceKopecks ?? 0,
  );
  const projections = [1_000, 10_000, 100_000].map((u) => ({
    users: u, ...calculateBusinessMetrics(u, Math.round(u * DEMO_USERS.conversionRate), priceKopecks ?? 0),
  }));
  const maxRevenue = Math.max(...projections.map((x) => x.monthlyRevenueKopecks));

  /* handlers */
  function setUsage(key: keyof BenefitUsage, raw: string) {
    setUsageInputs((c) => ({ ...c, [key]: raw }));
  }
  function setAssumption(key: keyof ConditionalSavingsAssumptions, raw: string) {
    setAssumptionInputs((c) => ({ ...c, [key]: raw }));
  }

  async function submitLead(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setLeadBusy(true); setLeadError(""); setLeadNotice("");
    const fd = new FormData(form);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name: String(fd.get("name") ?? ""),
          contact: String(fd.get("contact") ?? ""),
          source: "company-page",
          tariffInterest: "Корпоративные условия",
          frequency: employees * usage.shipments,
          consentAccepted: fd.get("consentAccepted") === "on",
        }),
      });
      let payload: unknown;
      try { payload = await res.json(); } catch { throw new Error("Сервер вернул некорректный ответ."); }
      if (!res.ok) {
        const err = typeof payload === "object" && payload !== null && "error" in payload && typeof (payload as Record<string, unknown>).error === "object" ? (payload as Record<string, { message?: string }>).error : null;
        throw new Error(typeof err?.message === "string" ? err.message : "Не удалось отправить заявку.");
      }
      form.reset();
      setLeadNotice("Заявка отправлена. С вами свяжутся по указанному контакту.");
    } catch (err) {
      setLeadError(err instanceof Error ? err.message : "Не удалось отправить заявку.");
    } finally {
      setLeadBusy(false);
    }
  }

  /* ── render ── */
  return (
    <>
      {/* ════ HEADER ════ */}
      <header className="site-header">
        <div className="p-container header-inner">
          <a className="brand" href="#home" onClick={() => setMenuOpen(false)}>
            <span className="brand-mark" aria-hidden="true">П</span>
            <span>почта<strong>премиум</strong></span>
          </a>

          <button
            className="mobile-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
            onClick={() => setMenuOpen((v) => !v)}
            type="button"
          >
            {menuOpen ? "Закрыть ✕" : "Меню ☰"}
          </button>

          <nav
            id="main-nav"
            aria-label="Основная навигация"
            className={`primary-navigation${menuOpen ? " is-open" : ""}`}
          >
            {NAV.map((item) => (
              <a key={item.href} href={item.href} onClick={() => setMenuOpen(false)}>{item.label}</a>
            ))}
          </nav>

          <Link
            href="/dashboard"
            className="button button-secondary"
            onClick={() => setMenuOpen(false)}
            style={{ minHeight: 40, fontSize: 13, padding: "0 18px" }}
          >
            Личный кабинет
          </Link>
        </div>
      </header>

      <main>
        {/* ════ HERO ════ */}
        <section className="hero" id="home">
          <div className="p-container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow"><i />Единая подписка</span>
              <h1>Почта и сервисы.<br /><em>В одном месте.</em></h1>
              <p>Почтовые услуги, цифровые предложения и бонусы партнёров — всё в одной подписке с понятными условиями.</p>
              <div className="hero-actions">
                <Link href="/dashboard" className="button">
                  {tariffPriceKopecks === null ? "Начать бесплатно" : <>Подключить за {priceLabel}</>}
                </Link>
                <a className="plain-link" href="#calculator">Посчитать выгоду ↓</a>
              </div>
              <small className="hero-reassurance">◈ Демо-режим. Без реального списания.</small>
            </div>

            <div className="hero-visual" aria-label="Карточка Почта Премиум">
              <div className="hero-deco-circle c1" aria-hidden="true" />
              <div className="hero-deco-circle c2" aria-hidden="true" />
              <div className="hero-card">
                <span className="hero-card-label">Почта Премиум</span>
                <div className="hero-card-icon" aria-hidden="true">✳</div>
                <h2>Почта и сервисы.<br />В одной подписке.</h2>
                <div className="hero-card-rule" />
                <div className="hero-card-price">
                  <small>цена тарифа</small>
                  <b>{priceLabel}</b>
                </div>
              </div>
              <div className="hero-float" aria-label="Статус подписки">
                <span className="hero-float-check" aria-hidden="true">✓</span>
                <span>
                  <b>Экономия рядом</b>
                  <small>каждый день</small>
                </span>
              </div>
            </div>
          </div>

          <div className="p-container hero-caption">
            <span>Почтовые услуги</span><i />
            <span>Цифровые сервисы</span><i />
            <span>Бонусы</span><i />
            <span>Условия каждого предложения прозрачны</span>
          </div>
        </section>

        {/* ════ ADVANTAGES ════ */}
        <section className="section advantages" id="advantages">
          <div className="p-container">
            <div className="section-heading">
              <span className="eyebrow">Возможности подписки</span>
              <h2>Почта и сервисы<br />на каждый день</h2>
              <p>Собрали повседневные почтовые услуги, цифровые предложения, комфорт в отделении и бонусы.</p>
            </div>
            <div className="benefit-grid">
              <article className="benefit">
                <span className="benefit-icon blue" aria-hidden="true">↗</span>
                <small>Почтовые услуги</small>
                <h3>Отправлять проще</h3>
                <p>Приоритетная сдача после онлайн-оформления, предложения на упаковку, вызов курьера — в рамках условий конкретной услуги.</p>
              </article>
              <article className="benefit">
                <span className="benefit-icon sand" aria-hidden="true">◉</span>
                <small>Цифровые сервисы</small>
                <h3>Больше читать и смотреть</h3>
                <p>Яндекс Плюс, Литрес и специальные предложения на цифровые подписки. Доступность и условия могут различаться.</p>
              </article>
              <article className="benefit">
                <span className="benefit-icon coral" aria-hidden="true">⌂</span>
                <small>Комфорт</small>
                <h3>Забота в отделении</h3>
                <p>Электронная запись, помощь с Госуслугами, печать и сканирование в доступных отделениях.</p>
              </article>
              <article className="benefit">
                <span className="benefit-icon bonus" aria-hidden="true">✳</span>
                <small>Покупки и бонусы</small>
                <h3>Приятные дополнения</h3>
                <p>Бонусная программа, партнёрские скидки и купоны — по опубликованным правилам.</p>
              </article>
            </div>
            <p className="disclaimer">Наличие услуги, размер выгоды и ограничения зависят от опубликованных условий и доступности в конкретном отделении.</p>
          </div>
        </section>

        {/* ════ PARTNERS ════ */}
        <section className="section partners-section" id="partners">
          <div className="p-container">
            <div className="section-heading">
              <span className="eyebrow">Экосистема предложений</span>
              <h2>Партнёры и сервисы</h2>
              <p>Отделяем упомянутые в справочных материалах предложения от возможных направлений сотрудничества.</p>
            </div>
            <div className="partner-group">
              <div className="partner-group-heading">
                <h3>Упомянуты в предоставленных материалах</h3>
                <span>условия подключения уточняются</span>
              </div>
              <div className="partner-grid">
                <article className="partner-card">
                  <span className="partner-mark yandex-mark" aria-hidden="true">Я</span>
                  <div>
                    <h4>Яндекс Плюс</h4>
                    <p>Упомянут в материалах как цифровой сервис. Состав и условия предложения необходимо подтвердить.</p>
                  </div>
                  <span className="partner-status">Уточняется</span>
                </article>
                <article className="partner-card">
                  <span className="partner-mark litres-mark" aria-hidden="true">Л</span>
                  <div>
                    <h4>Литрес</h4>
                    <p>Упомянут в материалах как цифровой сервис. Не предполагаем бесплатный или безлимитный доступ.</p>
                  </div>
                  <span className="partner-status">Уточняется</span>
                </article>
                <article className="partner-card">
                  <span className="partner-mark post-mark" aria-hidden="true">П</span>
                  <div>
                    <h4>Сервисы Почты России</h4>
                    <p>Онлайн-оформление, электронная запись и другие сервисы — с учётом фактической доступности.</p>
                  </div>
                  <span className="partner-status">Существующие</span>
                </article>
              </div>
              <p className="partner-disclaimer">Упоминание сервиса в справке не означает, что он уже включён в подписку. Проверяйте условия до подключения.</p>
            </div>
            <div className="partner-group potential-group">
              <div className="partner-group-heading">
                <h3>Возможные направления сотрудничества</h3>
                <span>не действующие соглашения</span>
              </div>
              <p>VK · Сбер Прайм · ivi · Okko · Skillbox · Нетология · СберЗдоровье · другие сервисы</p>
              <p className="partner-disclaimer">Это идеи для будущих партнёрств. Не заявляем о действующих контрактах или доступных скидках.</p>
            </div>
          </div>
        </section>

        {/* ════ CALCULATOR ════ */}
        <section className="calculator-section section" id="calculator">
          <div className="p-container calculator-layout">
            <div className="calculator-intro">
              <span className="eyebrow light">Выгода в цифрах</span>
              <h2>Пусть подписка<br />работает на вас.</h2>
              <p>Укажите частоту использования. Для расчёта экономии добавьте собственные условные суммы преимуществ.</p>
              <div className="calc-note">
                <span>◈</span>
                <span>Подтверждённых денежных ставок нет. Значения для сценария по умолчанию нулевые.</span>
              </div>
            </div>

            <div className="calculator-card">
              <div className="calc-heading">
                <div>
                  <small>Ваша оценка</small>
                  <h3>Обычный месяц</h3>
                </div>
                <span className="demo-pill">✳ Демо-калькулятор</span>
              </div>

              <div className="calc-inputs">
                <label>
                  <span><i className="input-icon blue">↗</i>Отправляю посылки</span>
                  <span className="input-value">
                    <input type="number" min="0" max="99" step="1" aria-invalid={parsed.fieldErrors.shipments !== null} aria-label="Количество отправлений в месяц" value={usageInputs.shipments} onInput={(e) => setUsage("shipments", e.currentTarget.value)} />
                    <small>в месяц</small>
                  </span>
                </label>
                <label>
                  <span><i className="input-icon sand">▣</i>Получаю посылки</span>
                  <span className="input-value">
                    <input type="number" min="0" max="99" step="1" aria-invalid={parsed.fieldErrors.parcels !== null} aria-label="Количество получаемых посылок в месяц" value={usageInputs.parcels} onInput={(e) => setUsage("parcels", e.currentTarget.value)} />
                    <small>в месяц</small>
                  </span>
                </label>
                <label>
                  <span><i className="input-icon coral">✳</i>Дополнительные услуги</span>
                  <span className="input-value">
                    <input type="number" min="0" max="99" step="1" aria-invalid={parsed.fieldErrors.additionalServices !== null} aria-label="Частота дополнительных услуг в месяц" value={usageInputs.additionalServices} onInput={(e) => setUsage("additionalServices", e.currentTarget.value)} />
                    <small>раз в месяц</small>
                  </span>
                </label>
              </div>

              <details className="assumptions-panel">
                <summary>Добавить условные суммы выгоды</summary>
                <p>Подтверждённых денежных ставок в материалах нет. Эти значения задаёте вы для сценария; по умолчанию они нулевые.</p>
                <label>На одно отправление, ₽
                  <input aria-label="Условная выгода на одно отправление в рублях" aria-invalid={parsed.fieldErrors.shipmentKopecks !== null} min="0" max="1000000" step="0.01" type="number" value={assumptionInputs.shipmentKopecks} onInput={(e) => setAssumption("shipmentKopecks", e.currentTarget.value)} />
                </label>
                <label>На одну полученную посылку, ₽
                  <input aria-label="Условная выгода на одну полученную посылку в рублях" aria-invalid={parsed.fieldErrors.parcelKopecks !== null} min="0" max="1000000" step="0.01" type="number" value={assumptionInputs.parcelKopecks} onInput={(e) => setAssumption("parcelKopecks", e.currentTarget.value)} />
                </label>
                <label>На одну дополнительную услугу, ₽
                  <input aria-label="Условная выгода на одну дополнительную услугу в рублях" aria-invalid={parsed.fieldErrors.additionalServiceKopecks !== null} min="0" max="1000000" step="0.01" type="number" value={assumptionInputs.additionalServiceKopecks} onInput={(e) => setAssumption("additionalServiceKopecks", e.currentTarget.value)} />
                </label>
              </details>

              <div className="estimate">
                <div className="confirmed-estimate">
                  <span>Подтверждённая денежная экономия</span>
                  <b>нет опубликованных ставок</b>
                </div>
                <div>
                  <span>Условная экономия по вашим ставкам</span>
                  <b>{estimate ? <Money amount={estimate.grossSavingsKopecks} /> : "—"}</b>
                </div>
                <div className="muted">
                  <span>Подписка</span>
                  <span>{priceKopecks === null ? "тариф уточняется" : <>− <Money amount={priceKopecks} /></>}</span>
                </div>
                <div className="estimate-total">
                  <span>Условный результат в месяц</span>
                  <strong className={!estimate || estimate.netMonthlyKopecks === null ? "" : estimate.netMonthlyKopecks >= 0 ? "positive" : "negative"}>
                    {!estimate || estimate.netMonthlyKopecks === null ? "—" : <Money amount={estimate.netMonthlyKopecks} />}
                  </strong>
                </div>
                <div className="annual">
                  <span>Условный результат за год</span>
                  <b className={!estimate || estimate.netAnnualKopecks === null ? "" : estimate.netAnnualKopecks >= 0 ? "positive" : "negative"}>
                    {!estimate || estimate.netAnnualKopecks === null ? "—" : <Money amount={estimate.netAnnualKopecks} />}
                  </b>
                </div>
              </div>

              <div className="break-even">
                <span>◷ Условная точка безубыточности</span>
                <b>
                  {!estimate
                    ? "исправьте значения полей"
                    : estimate.breakEvenActions === null
                      ? priceKopecks === null ? "тариф уточняется" : "укажите ненулевые ставки"
                      : `${estimate.breakEvenActions} действий в месяц`}
                </b>
              </div>

              <small className="calc-disclaimer" role={parsed.errors.length > 0 ? "alert" : undefined}>
                {parsed.errors[0] ?? "Сценарная оценка не является реальным тарифом, скидкой или обещанием экономии."}
              </small>
            </div>
          </div>
        </section>

        {/* ════ PERSONAL ACCOUNT ════ */}
        <section className="account-section" id="account">
          <div className="p-container">
            <div className="section-heading">
              <span className="eyebrow">Всё под контролем</span>
              <h2>Ваш личный кабинет</h2>
              <p>
                Управляйте подпиской, смотрите историю и активируйте бонусы. Или&nbsp;
                <Link href="/dashboard" style={{ color: "var(--blue)", fontWeight: 600 }}>
                  откройте полный кабинет ↗
                </Link>
              </p>
            </div>
            <div className="account-grid">
              <PersonalAccountPanel
                onPriceChange={setTariffPriceKopecks}
                onSubscriptionStatusChange={setSubStatus}
              />
            </div>
          </div>
        </section>

        {/* ════ BUSINESS ════ */}
        <section className="section business-section" id="business">
          <div className="p-container business-grid">
            <div>
              <span className="eyebrow">Почта для компаний</span>
              <h2>Почтовые сервисы<br />для ваших задач.</h2>
              <p>Варианты для компаний и продавцов, которые отправляют заказы или хотят упростить работу сотрудников с услугами Почты России.</p>
              <div className="business-tiers" id="business-tariffs">
                <article>
                  <span>Для продавцов</span>
                  <b>Отправка заказов и курьерские услуги</b>
                  <small>Состав, цена и доступность преимуществ уточняются.</small>
                </article>
                <article>
                  <span>Для компаний</span>
                  <b>Почтовые и цифровые сервисы для команды</b>
                  <small>Корпоративные условия и лимиты требуют согласования.</small>
                </article>
              </div>
              <a className="business-link" href="#business-tariffs">Посмотреть варианты для бизнеса ↓</a>
            </div>

            <article className="business-card">
              <div className="business-title">
                <span aria-hidden="true">◉</span>
                <span>
                  <b>Оценка для команды</b>
                  <small>Сценарий, не корпоративный тариф</small>
                </span>
              </div>
              <div className="business-price">
                <b>Цена обсуждается</b>
                <span>тариф и лимиты не опубликованы</span>
              </div>

              <label htmlFor="employees">Количество сотрудников</label>
              <div className="employee-control">
                <button aria-label="Уменьшить количество сотрудников" onClick={() => setEmployees((n) => Math.max(1, n - 1))} type="button">−</button>
                <input id="employees" type="number" min="1" max="500" value={employees} onChange={(e) => setEmployees(Math.min(500, Math.max(1, Number(e.target.value) || 1)))} />
                <button aria-label="Увеличить количество сотрудников" onClick={() => setEmployees((n) => Math.min(500, n + 1))} type="button">+</button>
                <small>человек</small>
              </div>
              <p className="business-input-note">Частота услуг на сотрудника берётся из введённых выше значений калькулятора.</p>

              <div className="limits">
                <div><span>Отправлений по сценарию</span><b>{parsed.errors.length === 0 ? `${usage.shipments * employees} / месяц` : "—"}</b></div>
                <div><span>Получений по сценарию</span><b>{parsed.errors.length === 0 ? `${usage.parcels * employees} / месяц` : "—"}</b></div>
                <div><span>Доп. услуг по сценарию</span><b>{parsed.errors.length === 0 ? `${usage.additionalServices * employees} / месяц` : "—"}</b></div>
              </div>

              <div className="team-savings">
                <span>Условная экономия до тарифа</span>
                <b>{teamEstimate ? <><Money amount={teamEstimate.grossSavingsKopecks} /><small> / месяц</small></> : "—"}</b>
                <small>Рассчитано только по вашим суммам сценария.</small>
              </div>
              <div className="business-total">
                Чистая выгода <b>не рассчитывается без B2B-цены</b>
              </div>
              <hr style={{ margin: "16px 0", border: "none", borderTop: "1px solid var(--line)" }} />

              <h3 style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600 }}>Запросить корпоративные условия</h3>
              <p style={{ margin: "0 0 4px", color: "var(--ink-2)", fontSize: 12, lineHeight: 1.5 }}>Это заявка для обратной связи, а не подключение тарифа. Условия и цены не подтверждены.</p>
              <form className="business-lead-form" onSubmit={submitLead}>
                <label>Имя<input name="name" autoComplete="name" required maxLength={160} /></label>
                <label>Email или телефон<input name="contact" autoComplete="email" required maxLength={320} /></label>
                <label className="auth-consent"><input name="consentAccepted" type="checkbox" required />Согласен(на) на связь по заявке и обработку данных для этой цели.</label>
                <small>Заявка отправляется только при настроенной версии текста согласия.</small>
                <button className="button" type="submit" disabled={leadBusy}>{leadBusy ? "Отправляем…" : "Отправить заявку"}</button>
              </form>
              {leadNotice && <p className="auth-message" role="status">{leadNotice}</p>}
              {leadError && <p className="auth-error" role="alert">{leadError}</p>}
            </article>
          </div>

          <div className="p-container corporate-account-container">
            <div className="section-heading">
              <span className="eyebrow">Управление компанией</span>
              <h2>Корпоративный кабинет</h2>
              <p>Сотрудники, тарифы, лимиты и счета доступны только участникам компании; административные операции — только её администраторам.</p>
            </div>
            <CorporateAccountPanel />
          </div>
        </section>

        {/* ════ ADMIN METRICS (demo) ════ */}
        <section className="section admin-section" id="dashboard">
          <div className="p-container">
            <div className="admin-heading">
              <div>
                <span className="eyebrow">Цифры за сценой</span>
                <h2>Панель администратора</h2>
                <p>Демонстрационные метрики проекта и сценарии роста.</p>
                <Link href="/admin" style={{ color: "var(--blue)", fontSize: 12, fontWeight: 700 }}>Открыть реальные данные администратора ↗</Link>
              </div>
              <span className="demo-label"><i />ДЕМО-ДАННЫЕ</span>
            </div>

            <div className="metrics-grid">
              <article>
                <small>Зарегистрированные</small>
                <b>{metrics.registeredUsers.toLocaleString("ru-RU")}</b>
                <span>пользователей</span>
              </article>
              <article>
                <small>Платящие подписчики</small>
                <b>{metrics.payingUsers.toLocaleString("ru-RU")}</b>
                <span>из зарегистрированных</span>
              </article>
              <article>
                <small>Выручка за месяц</small>
                <b>{(metrics.monthlyRevenueKopecks / 100).toLocaleString("ru-RU")} ₽</b>
                <span>при тарифе {priceLabel}</span>
              </article>
              <article>
                <small>Доход на регистрацию</small>
                <b><Money amount={metrics.revenuePerRegisteredUserKopecks} /></b>
                <span>средний доход / пользователь</span>
              </article>
            </div>

            <div className="forecast">
              <div className="forecast-head">
                <div>
                  <small>Сценарии роста</small>
                  <h3>Как может расти выручка</h3>
                </div>
                <span>Тариф {priceLabel}</span>
              </div>
              <div className="chart" role="img" aria-label="Прогноз выручки по трём сценариям">
                {projections.map((p) => (
                  <div className="chart-column" key={p.users}>
                    <div className="bar-area">
                      <div className="bar" style={{ height: `${Math.max(8, p.monthlyRevenueKopecks / maxRevenue * 100)}%` }}>
                        <span>{(p.monthlyRevenueKopecks / 100).toLocaleString("ru-RU")} ₽</span>
                      </div>
                    </div>
                    <b>{p.users.toLocaleString("ru-RU")}</b>
                    <small>пользователей</small>
                    <span>{p.payingUsers.toLocaleString("ru-RU")} платящих</span>
                  </div>
                ))}
              </div>
              <p className="forecast-note">Условный прогноз при сохранении демо-конверсии ({(DEMO_USERS.conversionRate * 100).toFixed(1)}%). Не является финансовым прогнозом.</p>
            </div>
          </div>
        </section>

        {/* ════ FAQ ════ */}
        <section className="section faq-section" id="faq">
          <div className="p-container faq-grid">
            <div>
              <span className="eyebrow">Хороший вопрос</span>
              <h2>Всё просто.<br />Вот почему.</h2>
              <p>Проверьте категории предложений и ограничения до подключения.</p>
              <a href="#partners">К предложениям партнёров ↗</a>
            </div>
            <div className="faq-list">
              <details open>
                <summary>Что такое «Почта Премиум»?<b>+</b></summary>
                <p>Концепция единой подписки на преимущества Почты России и предложения цифровых и других партнёрских сервисов. Фактический состав будет зависеть от опубликованных условий.</p>
              </details>
              <details>
                <summary>Сколько стоит подписка?<b>+</b></summary>
                <p>Стоимость определяется опубликованным активным тарифом ({priceLabel}); любые демонстрационные условия не являются офертой.</p>
              </details>
              <details>
                <summary>Партнёрские сервисы уже подключены?<b>+</b></summary>
                <p>Яндекс Плюс и Литрес перечислены в предоставленной справке; фактическое включение в подписку и условия не подтверждены. Остальные перечисленные сервисы — возможные направления, не действующие соглашения.</p>
              </details>
              <details>
                <summary>Как считается экономия?<b>+</b></summary>
                <p>Подтверждённые денежные ставки не указаны. Можно ввести собственные условные значения для сценария; результат не является тарифом, скидкой или обещанием экономии.</p>
              </details>
              <details>
                <summary>Можно ли отменить демо-подписку?<b>+</b></summary>
                <p>Да. В <Link href="/dashboard" style={{ color: "var(--blue)" }}>личном кабинете</Link> можно подключить, приостановить, отменить и возобновить симулированную подписку. Реальные списания не выполняются.</p>
              </details>
            </div>
          </div>
        </section>

        {/* ════ CTA ════ */}
        <section className="closing">
          <div className="p-container closing-inner">
            <div>
              <small>Пусть будет проще.</small>
              <h2>Почта рядом.<br /><em>И выгода тоже.</em></h2>
            </div>
            <div>
              <Link href="/dashboard" className="button">
                {tariffPriceKopecks === null ? "Выбрать тариф" : `Попробовать за ${priceLabel}`}
              </Link>
              <small>Demo-подписка. Без реального списания.</small>
            </div>
            <span className="closing-mark" aria-hidden="true">П</span>
          </div>
        </section>
      </main>

      {/* ════ FOOTER ════ */}
      <footer className="footer">
        <div className="p-container">
          <a className="brand" href="#home">
            <span className="brand-mark" aria-hidden="true">П</span>
            <span>почта<strong>премиум</strong></span>
          </a>
          <p>Демонстрационный проект для хакатона. Не является официальным предложением Почты России.</p>
          <a href="#home">Наверх ↑</a>
        </div>
      </footer>
    </>
  );
}
