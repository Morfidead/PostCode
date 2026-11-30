"use client";

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { PersonalAccountPanel } from "./personal-account-panel";
import { CorporateAccountPanel } from "./corporate-account-panel";
import {
  calculateBusinessMetrics,
  calculateSavings,
  DEFAULT_CONDITIONAL_SAVINGS,
  formatMoney,
  formatMoneyString,
  type BenefitUsage,
  type ConditionalSavingsAssumptions,
} from "@/lib/finance";

const DEMO_USERS = calculateBusinessMetrics(12_480, 3_820, 0);
const NAV_ITEMS = [
  { href: "#advantages", label: "Преимущества" },
  { href: "#partners", label: "Партнёры" },
  { href: "#calculator", label: "Калькулятор" },
  { href: "#account", label: "Кабинет" },
  { href: "#business", label: "Бизнесу" },
  { href: "#dashboard", label: "Админка" },
  { href: "#faq", label: "Вопросы" },
];
const INITIAL_USAGE_INPUTS: Record<keyof BenefitUsage, string> = {
  shipments: "0",
  parcels: "0",
  additionalServices: "0",
};
const INITIAL_ASSUMPTION_INPUTS: Record<keyof ConditionalSavingsAssumptions, string> = {
  shipmentKopecks: (DEFAULT_CONDITIONAL_SAVINGS.shipmentKopecks / 100).toFixed(2),
  parcelKopecks: (DEFAULT_CONDITIONAL_SAVINGS.parcelKopecks / 100).toFixed(2),
  additionalServiceKopecks: (DEFAULT_CONDITIONAL_SAVINGS.additionalServiceKopecks / 100).toFixed(2),
};

interface ParsedField<T> {
  value: T;
  error: string | null;
}

function parseUsageCount(raw: string, label: string): ParsedField<number> {
  if (raw === "") return { value: 0, error: null };
  if (!/^\d+$/.test(raw)) {
    return { value: 0, error: `${label}: укажите целое число от 0 до 99.` };
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value > 99) {
    return { value: 0, error: `${label}: укажите значение от 0 до 99.` };
  }
  return { value, error: null };
}

function parseRubles(raw: string, label: string): ParsedField<number> {
  if (raw === "") return { value: 0, error: null };
  const match = /^(?:(\d+)(?:\.(\d{0,2}))?|\.(\d{1,2}))$/.exec(raw);
  if (!match) {
    return { value: 0, error: `${label}: укажите сумму с точностью до копеек.` };
  }
  const rubles = BigInt(match[1] ?? "0");
  const fractionalKopecks = match[3] ?? match[2] ?? "";
  const kopecks = rubles * 100n + BigInt(fractionalKopecks.padEnd(2, "0") || "0");
  if (kopecks > 100_000_000n) {
    return { value: 0, error: `${label}: максимальная сумма — 1 000 000 ₽.` };
  }
  return { value: Number(kopecks), error: null };
}

function recordAnalyticsEvent(eventType: "SITE_VISIT" | "TARIFF_VIEW", page: "/" | "/premium") {
  void fetch("/api/analytics/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventType, properties: { page } }),
    keepalive: true,
  }).catch((error: unknown) => {
    console.error("Analytics request failed", error instanceof Error ? error.name : "UnknownError");
  });
}

function Button({
  children,
  href,
  onClick,
  secondary = false,
}: {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  secondary?: boolean;
}) {
  const className = `button${secondary ? " button-secondary" : ""}`;
  return href ? (
    <a className={className} href={href} onClick={onClick}>{children}</a>
  ) : (
    <button className={className} onClick={onClick} type="button">{children}</button>
  );
}

function Heading({ label, title, copy }: { label: string; title: string; copy: string }) {
  return <div className="section-heading"><span className="eyebrow">{label}</span><h2>{title}</h2><p>{copy}</p></div>;
}

function Money({ amount }: { amount: number }) {
  return <>{formatMoney(amount)}</>;
}

function safeKopecksForCalculation(value: string | null): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const amount = BigInt(value);
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : null;
}

export default function PostcodeApp() {
  const [usageInputs, setUsageInputs] = useState(INITIAL_USAGE_INPUTS);
  const [assumptionInputs, setAssumptionInputs] = useState(INITIAL_ASSUMPTION_INPUTS);
  const [employees, setEmployees] = useState(12);
  const [subscriptionStatus, setSubscriptionStatus] = useState<"inactive" | "pending" | "active" | "paused">("inactive");
  const [tariffPriceKopecks, setTariffPriceKopecks] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [leadBusy, setLeadBusy] = useState(false);
  const [leadError, setLeadError] = useState("");
  const [leadNotice, setLeadNotice] = useState("");
  useEffect(() => {
    recordAnalyticsEvent("SITE_VISIT", "/premium");
    const accountSection = document.getElementById("account");
    if (!accountSection) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        recordAnalyticsEvent("TARIFF_VIEW", "/premium");
        observer.disconnect();
      }
    }, { threshold: 0.25 });
    observer.observe(accountSection);
    return () => observer.disconnect();
  }, []);
  const subscriptionPriceKopecks = tariffPriceKopecks === null
    ? null
    : safeKopecksForCalculation(tariffPriceKopecks);
  const tariffPriceLabel = tariffPriceKopecks === null
    ? "Тариф уточняется"
    : formatMoneyString(tariffPriceKopecks);
  const parsedInputs = useMemo(() => {
    const shipments = parseUsageCount(usageInputs.shipments, "Отправления");
    const parcels = parseUsageCount(usageInputs.parcels, "Полученные посылки");
    const additionalServices = parseUsageCount(usageInputs.additionalServices, "Дополнительные услуги");
    const shipmentKopecks = parseRubles(assumptionInputs.shipmentKopecks, "Отправление");
    const parcelKopecks = parseRubles(assumptionInputs.parcelKopecks, "Полученная посылка");
    const additionalServiceKopecks = parseRubles(assumptionInputs.additionalServiceKopecks, "Дополнительная услуга");
    const errors = [
      shipments.error,
      parcels.error,
      additionalServices.error,
      shipmentKopecks.error,
      parcelKopecks.error,
      additionalServiceKopecks.error,
    ].filter((error): error is string => error !== null);
    return {
      usage: {
        shipments: shipments.value,
        parcels: parcels.value,
        additionalServices: additionalServices.value,
      },
      assumptions: {
        shipmentKopecks: shipmentKopecks.value,
        parcelKopecks: parcelKopecks.value,
        additionalServiceKopecks: additionalServiceKopecks.value,
      },
      errors,
      fieldErrors: {
        shipments: shipments.error,
        parcels: parcels.error,
        additionalServices: additionalServices.error,
        shipmentKopecks: shipmentKopecks.error,
        parcelKopecks: parcelKopecks.error,
        additionalServiceKopecks: additionalServiceKopecks.error,
      },
    };
  }, [usageInputs, assumptionInputs]);
  const usage = parsedInputs.usage;
  const assumptions = parsedInputs.assumptions;
  const estimate = useMemo(
    () => parsedInputs.errors.length === 0
      ? calculateSavings(usage, subscriptionPriceKopecks, assumptions)
      : null,
    [parsedInputs, usage, assumptions, subscriptionPriceKopecks],
  );
  const teamUsage = useMemo(
    () => parsedInputs.errors.length === 0
      ? calculateSavings({
        shipments: usage.shipments * employees,
        parcels: usage.parcels * employees,
        additionalServices: usage.additionalServices * employees,
      }, subscriptionPriceKopecks, assumptions)
      : null,
    [employees, usage, assumptions, subscriptionPriceKopecks, parsedInputs],
  );
  const metrics = calculateBusinessMetrics(
    DEMO_USERS.registeredUsers + (subscriptionStatus === "inactive" ? 0 : 1),
    DEMO_USERS.payingUsers + (subscriptionStatus === "active" ? 1 : 0),
    subscriptionPriceKopecks ?? 0,
  );
  const projections = [1_000, 10_000, 100_000].map((users) => ({
    users,
    ...calculateBusinessMetrics(users, Math.round(users * DEMO_USERS.conversionRate), subscriptionPriceKopecks ?? 0),
  }));
  const maxRevenue = Math.max(...projections.map((item) => item.monthlyRevenueKopecks));

  function updateUsage(key: keyof BenefitUsage, raw: string) {
    setUsageInputs((current) => ({ ...current, [key]: raw }));
  }

  function updateAssumption(key: keyof ConditionalSavingsAssumptions, raw: string) {
    setAssumptionInputs((current) => ({ ...current, [key]: raw }));
  }

  async function submitBusinessLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setLeadBusy(true);
    setLeadError("");
    setLeadNotice("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          name: String(formData.get("name") ?? ""),
          contact: String(formData.get("contact") ?? ""),
          source: "company-page",
          tariffInterest: "Корпоративные условия",
          frequency: employees * usage.shipments,
          consentAccepted: formData.get("consentAccepted") === "on",
        }),
      });
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new Error("Сервер вернул некорректный ответ.");
      }
      if (!response.ok) {
        const errorBody = typeof payload === "object" && payload !== null && "error" in payload
          ? payload.error
          : null;
        const message = typeof errorBody === "object" && errorBody !== null && "message" in errorBody
          && typeof errorBody.message === "string"
          ? errorBody.message
          : "Не удалось отправить заявку.";
        throw new Error(message);
      }
      form.reset();
      setLeadNotice("Заявка отправлена. С вами свяжутся по указанному контакту.");
    } catch (requestError) {
      setLeadError(requestError instanceof Error ? requestError.message : "Не удалось отправить заявку.");
    } finally {
      setLeadBusy(false);
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="#home" onClick={() => setMobileMenuOpen(false)}><span className="brand-mark">П</span><span>почта<strong>премиум</strong></span></a>
          <button
            aria-controls="primary-navigation"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? "Закрыть меню" : "Открыть меню"}
            className="mobile-menu-toggle"
            onClick={() => setMobileMenuOpen((open) => !open)}
            type="button"
          >
            {mobileMenuOpen ? "Закрыть" : "Меню"} <span aria-hidden="true">{mobileMenuOpen ? "−" : "+"}</span>
          </button>
          <nav
            aria-label="Основная навигация"
            className={mobileMenuOpen ? "primary-navigation is-open" : "primary-navigation"}
            id="primary-navigation"
          >
            {NAV_ITEMS.map((item) => (
              <a href={item.href} key={item.href} onClick={() => setMobileMenuOpen(false)}>
                {item.label}
              </a>
            ))}
          </nav>
          <Button href="#account" onClick={() => setMobileMenuOpen(false)} secondary>Личный кабинет</Button>
        </div>
      </header>

      <main>
        <section className="hero" id="home">
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow"><i /> Одна подписка — больше возможностей</span>
              <h1>Всё важное<br /><em>рядом с Почтой.</em></h1>
              <p>Почтовые услуги, цифровые сервисы и предложения партнёров в одной подписке — с понятными условиями каждой возможности.</p>
              <div className="hero-actions"><Button href="#account">{tariffPriceKopecks === null ? "Посмотреть тарифы" : <>Подключить за {tariffPriceLabel} <span>↗</span></>}</Button><a className="plain-link" href="#calculator">Посчитать выгоду ↓</a></div>
              <small className="hero-reassurance">◈ Без обязательств. Отмена в любой момент.</small>
            </div>
            <div className="hero-art" aria-label="Демонстрационная карточка подписки">
              <div className="art-sun" /><div className="art-orbit" />
              <div className="stamp">ПОЧТА<br />РОССИИ</div>
              <div className="premium-card"><span>ПОЧТА ПРЕМИУМ</span><div className="card-spark">✳</div><h2>Почта и сервисы.<br />В одной подписке.</h2><div className="card-rule" /><div className="price-row"><small>цена тарифа</small><b>{tariffPriceLabel}</b></div></div>
              <div className="float-card"><span className="float-check">✓</span><span><b>Экономия рядом</b><small>каждый день</small></span></div>
              <span className="art-star">✳</span>
            </div>
          </div>
          <div className="container hero-caption"><span>ПОЧТОВЫЕ УСЛУГИ · ЦИФРОВЫЕ СЕРВИСЫ · БОНУСЫ</span><i /><span>Условия каждого предложения прозрачны.</span></div>
        </section>

        <section className="section advantages" id="advantages">
          <div className="container">
            <Heading label="Возможности подписки" title="Почта и сервисы на каждый день" copy="Собрали повседневные почтовые услуги, цифровые предложения, комфорт в отделении и бонусы." />
            <div className="benefit-grid">
              <article className="benefit"><span className="benefit-icon blue">↗</span><small>ПОЧТОВЫЕ УСЛУГИ</small><h3>Отправлять проще</h3><p>Приоритетная сдача после онлайн-оформления, предложения на упаковку, вызов курьера и доставку — в рамках условий конкретной услуги.</p></article>
              <article className="benefit"><span className="benefit-icon sand">◉</span><small>ЦИФРОВЫЕ СЕРВИСЫ</small><h3>Больше читать и смотреть</h3><p>Яндекс Плюс, Литрес и специальные предложения на цифровые подписки. Доступность и условия могут различаться.</p></article>
              <article className="benefit"><span className="benefit-icon coral">⌂</span><small>КОМФОРТ</small><h3>Забота в отделении</h3><p>Электронная запись, помощь с Госуслугами, печать и сканирование в доступных отделениях и другие сервисы.</p></article>
              <article className="benefit"><span className="benefit-icon bonus">✳</span><small>ПОКУПКИ И БОНУСЫ</small><h3>Приятные дополнения</h3><p>Предложения на товары Почты России, бонусная программа, партнёрские скидки и купоны — по опубликованным правилам.</p></article>
            </div>
            <p className="disclaimer">Наличие услуги, размер выгоды и ограничения зависят от опубликованных условий и доступности в конкретном отделении.</p>
          </div>
        </section>

        <section className="section partners-section" id="partners">
          <div className="container">
            <Heading label="Экосистема предложений" title="Партнёры и сервисы" copy="Отделяем упомянутые в справочных материалах предложения от возможных направлений сотрудничества." />
            <div className="partner-group">
              <div className="partner-group-heading"><h3>Упомянуты в предоставленных материалах</h3><span>условия подключения уточняются</span></div>
              <div className="partner-grid">
                <article className="partner-card"><span className="partner-mark yandex-mark">Я</span><div><h4>Яндекс Плюс</h4><p>Упомянут в материалах как цифровой сервис. Состав и условия предложения необходимо подтвердить.</p></div><span className="partner-status">Условия уточняются</span></article>
                <article className="partner-card"><span className="partner-mark litres-mark">Л</span><div><h4>Литрес</h4><p>Упомянут в материалах как цифровой сервис. Не предполагаем бесплатный или безлимитный доступ.</p></div><span className="partner-status">Условия уточняются</span></article>
                <article className="partner-card"><span className="partner-mark post-mark">П</span><div><h4>Сервисы Почты России</h4><p>Онлайн-оформление, электронная запись и другие почтовые сервисы — с учётом фактической доступности.</p></div><span className="partner-status">Существующие сервисы</span></article>
              </div>
              <p className="partner-disclaimer">Упоминание сервиса в справке не означает, что он уже включён в подписку. Проверяйте условия предложения перед подключением.</p>
            </div>
            <div className="partner-group potential-group">
              <div className="partner-group-heading"><h3>Возможные направления сотрудничества</h3><span>не действующие соглашения</span></div>
              <p>VK · Сбер Прайм · ivi · Okko · Skillbox · Нетология · СберЗдоровье · другие сервисы</p>
              <p className="partner-disclaimer">Это идеи для будущих партнёрств. Не заявляем о действующих контрактах или доступных скидках.</p>
            </div>
          </div>
        </section>

        <section className="calculator-section section" id="calculator">
          <div className="container calculator-layout">
            <div className="calculator-intro"><span className="eyebrow light">Выгода в цифрах</span><h2>Пусть подписка<br />работает на вас.</h2><p>Укажите частоту использования. Для расчёта экономии добавьте собственные условные суммы преимуществ.</p><div className="calc-note">◈ <span>Подтверждённых денежных ставок нет. Значения для сценария по умолчанию нулевые.</span></div></div>
            <div className="calculator-card">
              <div className="calc-heading"><div><small>ВАША ОЦЕНКА</small><h3>Обычный месяц</h3></div><span className="demo-pill">✳ ДЕМО-КАЛЬКУЛЯТОР</span></div>
              <div className="calc-inputs">
                <label><span><i className="input-icon blue">↗</i>Отправляю посылки</span><span className="input-value"><input type="number" min="0" max="99" step="1" aria-invalid={parsedInputs.fieldErrors.shipments !== null} aria-label="Количество отправлений в месяц" value={usageInputs.shipments} onInput={(event) => updateUsage("shipments", event.currentTarget.value)} /><small>в месяц</small></span></label>
                <label><span><i className="input-icon sand">▣</i>Получаю посылки</span><span className="input-value"><input type="number" min="0" max="99" step="1" aria-invalid={parsedInputs.fieldErrors.parcels !== null} aria-label="Количество получаемых посылок в месяц" value={usageInputs.parcels} onInput={(event) => updateUsage("parcels", event.currentTarget.value)} /><small>в месяц</small></span></label>
                <label><span><i className="input-icon coral">✳</i>Дополнительные услуги</span><span className="input-value"><input type="number" min="0" max="99" step="1" aria-invalid={parsedInputs.fieldErrors.additionalServices !== null} aria-label="Частота дополнительных услуг в месяц" value={usageInputs.additionalServices} onInput={(event) => updateUsage("additionalServices", event.currentTarget.value)} /><small>раз в месяц</small></span></label>
              </div>
              <details className="assumptions-panel">
                <summary>Добавить условные суммы выгоды</summary>
                <p>Подтверждённых денежных ставок в материалах нет. Эти значения задаёте вы для сценария; по умолчанию они нулевые.</p>
                <label>На одно отправление, ₽
                  <input aria-label="Условная выгода на одно отправление в рублях" aria-invalid={parsedInputs.fieldErrors.shipmentKopecks !== null} min="0" max="1000000" step="0.01" type="number" value={assumptionInputs.shipmentKopecks} onInput={(event) => updateAssumption("shipmentKopecks", event.currentTarget.value)} />
                </label>
                <label>На одну полученную посылку, ₽
                  <input aria-label="Условная выгода на одну полученную посылку в рублях" aria-invalid={parsedInputs.fieldErrors.parcelKopecks !== null} min="0" max="1000000" step="0.01" type="number" value={assumptionInputs.parcelKopecks} onInput={(event) => updateAssumption("parcelKopecks", event.currentTarget.value)} />
                </label>
                <label>На одну дополнительную услугу, ₽
                  <input aria-label="Условная выгода на одну дополнительную услугу в рублях" aria-invalid={parsedInputs.fieldErrors.additionalServiceKopecks !== null} min="0" max="1000000" step="0.01" type="number" value={assumptionInputs.additionalServiceKopecks} onInput={(event) => updateAssumption("additionalServiceKopecks", event.currentTarget.value)} />
                </label>
              </details>
              <div className="estimate">
                <div className="confirmed-estimate"><span>Подтверждённая денежная экономия</span><b>нет опубликованных ставок</b></div>
                <div><span>Условная экономия по вашим ставкам</span><b>{estimate ? <Money amount={estimate.grossSavingsKopecks} /> : "—"}</b></div>
                <div className="muted"><span>Подписка</span><span>{subscriptionPriceKopecks === null ? "тариф уточняется" : <>− <Money amount={subscriptionPriceKopecks} /></>}</span></div>
                <div className="estimate-total"><span>Условный результат в месяц</span><strong className={estimate?.netMonthlyKopecks === null || !estimate ? "" : estimate.netMonthlyKopecks >= 0 ? "positive" : "negative"}>{estimate?.netMonthlyKopecks === null || !estimate ? "—" : <Money amount={estimate.netMonthlyKopecks} />}</strong></div>
                <div className="annual"><span>Условный результат за год</span><b className={estimate?.netAnnualKopecks === null || !estimate ? "" : estimate.netAnnualKopecks >= 0 ? "positive" : "negative"}>{estimate?.netAnnualKopecks === null || !estimate ? "—" : <Money amount={estimate.netAnnualKopecks} />}</b></div>
              </div>
              <div className="break-even"><span>◷ &nbsp;Условная точка безубыточности</span><b>{!estimate ? "исправьте значения полей" : estimate.breakEvenActions === null ? subscriptionPriceKopecks === null ? "тариф уточняется" : "укажите ненулевые ставки" : `${estimate.breakEvenActions} действий в месяц`}</b></div>
              <small className="calc-disclaimer" role={parsedInputs.errors.length > 0 ? "alert" : undefined}>{parsedInputs.errors[0] ?? "Сценарная оценка не является реальным тарифом, скидкой или обещанием экономии."}</small>
            </div>
          </div>
        </section>

        <section className="section account-section" id="account">
          <div className="container">
            <Heading label="Всё под контролем" title="Ваш личный кабинет" copy="Управляйте подпиской и смотрите историю преимуществ в одном месте." />
            <div className="account-grid">
              <PersonalAccountPanel
                onPriceChange={setTariffPriceKopecks}
                onSubscriptionStatusChange={setSubscriptionStatus}
              />
            </div>
          </div>
        </section>

        <section className="section business-section" id="business">
          <div className="container business-grid">
            <div>
              <span className="eyebrow">Почта для продавцов и компаний</span>
              <h2>Почтовые сервисы<br />для ваших задач.</h2>
              <p>Варианты для компаний и продавцов, которые отправляют заказы или хотят упростить работу сотрудников с услугами Почты России.</p>
              <div className="business-tiers" id="business-tariffs">
                <article><span>Для продавцов</span><b>Отправка заказов и курьерские услуги</b><small>Состав, цена и доступность преимуществ уточняются.</small></article>
                <article><span>Для компаний</span><b>Почтовые и цифровые сервисы для команды</b><small>Корпоративные условия и лимиты требуют согласования.</small></article>
              </div>
              <a className="business-link" href="#business-tariffs">Посмотреть варианты для бизнеса ↓</a>
            </div>
            <article className="business-card">
              <div className="business-title"><span>◉</span><span><b>Оценка для команды</b><small>Сценарий, не корпоративный тариф</small></span></div>
              <div className="business-price"><b>Цена обсуждается</b><span>тариф и лимиты не опубликованы</span></div>
              <label htmlFor="employees">Количество сотрудников</label>
              <div className="employee-control">
                <button aria-label="Уменьшить количество сотрудников" onClick={() => setEmployees((count) => Math.max(1, count - 1))}>−</button>
                <input id="employees" aria-label="Количество сотрудников" type="number" min="1" max="500" value={employees} onChange={(event) => setEmployees(Math.min(500, Math.max(1, Number(event.target.value) || 1)))} />
                <button aria-label="Увеличить количество сотрудников" onClick={() => setEmployees((count) => Math.min(500, count + 1))}>+</button>
                <small>человек</small>
              </div>
              <p className="business-input-note">Частота услуг на сотрудника берётся из введённых выше значений калькулятора.</p>
              <div className="limits">
                <div><span>Отправлений по сценарию</span><b>{parsedInputs.errors.length === 0 ? `${usage.shipments * employees} / месяц` : "—"}</b></div>
                <div><span>Получений по сценарию</span><b>{parsedInputs.errors.length === 0 ? `${usage.parcels * employees} / месяц` : "—"}</b></div>
                <div><span>Доп. услуг по сценарию</span><b>{parsedInputs.errors.length === 0 ? `${usage.additionalServices * employees} / месяц` : "—"}</b></div>
              </div>
              <div className="team-savings"><span>Условная экономия до тарифа</span><b>{teamUsage ? <><Money amount={teamUsage.grossSavingsKopecks} /> <small>/ месяц</small></> : "—"}</b><small>Рассчитано только по вашим суммам сценария.</small></div>
              <div className="business-total">Чистая выгода <b>не рассчитывается без B2B-цены</b></div>
              <hr />
              <h3>Запросить корпоративные условия</h3>
              <p>Это заявка для обратной связи, а не подключение тарифа. Условия и цены не подтверждены.</p>
              <form className="business-lead-form" onSubmit={submitBusinessLead}>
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
          <div className="container corporate-account-container">
            <Heading label="Управление компанией" title="Корпоративный кабинет" copy="Сотрудники, тарифы, лимиты и счета доступны только участникам компании; административные операции — только её администраторам." />
            <CorporateAccountPanel />
          </div>
        </section>

        <section className="section admin-section" id="dashboard"><div className="container">
          <div className="admin-heading"><div><span className="eyebrow">Цифры за сценой</span><h2>Панель администратора</h2><p>Демонстрационные метрики проекта и сценарии роста.</p><a className="plain-link" href="/admin">Открыть реальные данные администратора ↗</a></div><span className="demo-label"><i /> ДЕМО-ДАННЫЕ</span></div>
          <div className="metrics-grid">
            <article><small>Зарегистрированные</small><b>{metrics.registeredUsers.toLocaleString("ru-RU")}</b><span>пользователей</span></article>
            <article><small>Платящие подписчики</small><b>{metrics.payingUsers.toLocaleString("ru-RU")}</b><span>из зарегистрированных</span></article>
            <article><small>Выручка за месяц</small><b>{(metrics.monthlyRevenueKopecks / 100).toLocaleString("ru-RU")} ₽</b><span>при тарифе {tariffPriceLabel}</span></article>
            <article><small>Доход на регистрацию</small><b><Money amount={metrics.revenuePerRegisteredUserKopecks} /></b><span>средний доход / пользователь</span></article>
          </div>
          <div className="forecast"><div className="forecast-head"><div><small>СЦЕНАРИИ РОСТА</small><h3>Как может расти выручка</h3></div><span>Тариф {tariffPriceLabel}</span></div>
            <div className="chart" role="img" aria-label="Прогноз выручки по трём сценариям">
              {projections.map((projection) => <div className="chart-column" key={projection.users}><div className="bar-area"><div className="bar" style={{ height: `${Math.max(8, projection.monthlyRevenueKopecks / maxRevenue * 100)}%` }}><span>{(projection.monthlyRevenueKopecks / 100).toLocaleString("ru-RU")} ₽</span></div></div><b>{projection.users.toLocaleString("ru-RU")}</b><small>пользователей</small><span>{projection.payingUsers.toLocaleString("ru-RU")} платящих</span></div>)}
            </div>
            <p className="forecast-note">Условный прогноз при сохранении демо-конверсии ({(DEMO_USERS.conversionRate * 100).toFixed(1)}%). Не является финансовым прогнозом.</p>
          </div>
        </div></section>

        <section className="section faq-section" id="faq"><div className="container faq-grid"><div><span className="eyebrow">Хороший вопрос</span><h2>Всё просто.<br />Вот почему.</h2><p>Проверьте категории предложений и ограничения до подключения.</p><a href="#partners">К предложениям партнёров ↗</a></div><div className="faq-list">
          <details open><summary>Что такое «Почта Премиум»?<b>+</b></summary><p>Концепция единой подписки на преимущества Почты России и предложения цифровых и других партнёрских сервисов. Фактический состав будет зависеть от опубликованных условий.</p></details>
          <details><summary>Сколько стоит подписка?<b>+</b></summary><p>Стоимость определяется опубликованным активным тарифом ({tariffPriceLabel}); любые демонстрационные условия не являются офертой.</p></details>
          <details><summary>Партнёрские сервисы уже подключены?<b>+</b></summary><p>Яндекс Плюс и Литрес перечислены в предоставленной справке; фактическое включение в подписку и условия не подтверждены. Остальные перечисленные сервисы — возможные направления, не действующие соглашения.</p></details>
          <details><summary>Как считается экономия?<b>+</b></summary><p>Подтверждённые денежные ставки не указаны. Можно ввести собственные условные значения для сценария; результат не является тарифом, скидкой или обещанием экономии.</p></details>
          <details><summary>Можно ли отменить демо-подписку?<b>+</b></summary><p>Да. В личном кабинете можно подключить, приостановить, отменить и возобновить симулированную подписку. Реальные списания не выполняются.</p></details>
        </div></div></section>
        <section className="closing"><div className="container closing-inner"><div><small>ПУСТЬ БУДЕТ ПРОЩЕ.</small><h2>Почта рядом.<br /><em>И выгода тоже.</em></h2></div><div><Button href="#account">{tariffPriceKopecks === null ? "Выбрать тариф" : `Попробовать за ${tariffPriceLabel}`}</Button><small>Demo-подписка. Без реального списания.</small></div><span className="closing-mark">П</span></div></section>
      </main>
      <footer className="footer"><div className="container"><a className="brand" href="#home"><span className="brand-mark">П</span><span>почта<strong>премиум</strong></span></a><p>Демонстрационный проект для хакатона. Не является официальным предложением Почты России.</p><a href="#home">Наверх ↑</a></div></footer>
    </>
  );
}
