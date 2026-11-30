import { SiteNav } from "@/components/site/site-nav";
import { SiteFooter } from "@/components/site/site-footer";
import Link from "next/link";
import "./premium/premium.css";

export default function HomePage() {
  return (
    <>
      <SiteNav />
      <main>

        {/* ════ HERO ════ */}
        <section className="hero" id="home">
          <div className="p-container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow"><i />Единая подписка</span>
              <h1>Почта Премиум —<br /><em>больше, чем почта.</em></h1>
              <p>Почтовые услуги, цифровые сервисы и предложения партнёров в одной подписке — с понятными условиями и настоящей поддержкой.</p>
              <div className="hero-actions">
                <Link className="button" href="/premium">Узнать подробнее</Link>
                <Link className="plain-link" href="/tariffs">Смотреть тарифы ↓</Link>
              </div>
              <small className="hero-reassurance">◈ Демонстрационная концепция. Без обязательств.</small>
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
                  <small>от</small>
                  <b>Уточняется</b>
                </div>
              </div>
              <div className="hero-float">
                <span className="hero-float-check" aria-hidden="true">✓</span>
                <span>
                  <b>Экономия рядом</b>
                  <small>каждый день</small>
                </span>
              </div>
            </div>
          </div>

          <div className="p-container hero-caption">
            <span>Почтовые услуги</span>
            <i />
            <span>Цифровые сервисы</span>
            <i />
            <span>Бонусы</span>
            <i />
            <span>Условия каждого предложения прозрачны</span>
          </div>
        </section>

        {/* ════ FEATURES ════ */}
        <section className="section advantages">
          <div className="p-container">
            <div className="section-heading">
              <span className="eyebrow">Возможности</span>
              <h2>Всё важное<br />в одной подписке</h2>
              <p>Почтовые услуги, цифровые сервисы, комфорт в отделении и выгодные предложения партнёров.</p>
            </div>
            <div className="benefit-grid">
              <article className="benefit">
                <span className="benefit-icon blue" aria-hidden="true">↗</span>
                <small>Почтовые услуги</small>
                <h3>Отправлять проще</h3>
                <p>Приоритетная сдача, онлайн-оформление, курьер и упаковка — в рамках условий конкретной услуги.</p>
              </article>
              <article className="benefit">
                <span className="benefit-icon sand" aria-hidden="true">◉</span>
                <small>Цифровые сервисы</small>
                <h3>Больше читать и смотреть</h3>
                <p>Яндекс Плюс, Литрес и специальные предложения на цифровые подписки от партнёров.</p>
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
                <p>Бонусная программа, партнёрские скидки и купоны по опубликованным правилам.</p>
              </article>
            </div>
          </div>
        </section>

        {/* ════ TARIFFS CTA ════ */}
        <section
          className="section"
          style={{ background: "var(--sand)", padding: "80px 0" }}
        >
          <div
            className="p-container"
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 60, alignItems: "center" }}
          >
            <div>
              <span className="eyebrow">Тарифы</span>
              <h2
                style={{
                  margin: "16px 0 16px",
                  fontSize: "clamp(28px, 3.5vw, 42px)",
                  fontWeight: 700,
                  letterSpacing: "-1px",
                  lineHeight: 1.1,
                }}
              >
                Подберите<br />подходящий план
              </h2>
              <p
                style={{
                  color: "var(--ink-2)",
                  fontSize: 15,
                  lineHeight: 1.75,
                  maxWidth: 400,
                  marginBottom: 28,
                }}
              >
                Личные и корпоративные тарифы с различными условиями. Смотрите подробности, сравнивайте и выбирайте подходящий.
              </p>
              <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                <Link className="button" href="/tariffs">Смотреть тарифы</Link>
                <Link className="button button-secondary" href="/auth">Войти в кабинет</Link>
              </div>
            </div>

            <div style={{ display: "grid", gap: 12 }}>
              {[
                {
                  tag: "Физлицо",
                  label: "Личный",
                  desc: "Почтовые услуги, цифровые сервисы и бонусы для физических лиц.",
                },
                {
                  tag: "Юрлицо",
                  label: "Корпоративный",
                  desc: "Единая подписка для команды с управлением лимитами и счетами.",
                },
              ].map((plan) => (
                <article
                  key={plan.label}
                  style={{
                    background: "var(--white)",
                    borderRadius: 14,
                    border: "1px solid var(--line)",
                    padding: "20px 24px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 16,
                  }}
                >
                  <div>
                    <small
                      style={{
                        color: "var(--ink-3)",
                        fontSize: 10,
                        fontWeight: 700,
                        letterSpacing: "1.2px",
                        textTransform: "uppercase",
                        display: "block",
                        marginBottom: 4,
                      }}
                    >
                      {plan.tag}
                    </small>
                    <p style={{ margin: "0 0 4px", fontWeight: 650, fontSize: 15, color: "var(--ink)" }}>
                      {plan.label}
                    </p>
                    <p style={{ margin: 0, fontSize: 12, color: "var(--ink-2)", lineHeight: 1.55 }}>
                      {plan.desc}
                    </p>
                  </div>
                  <Link
                    href="/tariffs"
                    style={{ color: "var(--blue)", fontSize: 22, flexShrink: 0, fontWeight: 400 }}
                    aria-label={`Тариф ${plan.label}`}
                  >
                    ↗
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ════ PARTNERS STRIP ════ */}
        <section className="section" style={{ padding: "72px 0", background: "var(--white)" }}>
          <div className="p-container">
            <div className="section-heading" style={{ marginBottom: 36 }}>
              <span className="eyebrow">Партнёры и сервисы</span>
              <h2>Экосистема<br />предложений</h2>
              <p>Яндекс Плюс, Литрес, сервисы Почты России и другие — с учётом фактических условий каждого предложения.</p>
            </div>
            <div
              style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              {[
                { mark: "Я", label: "Яндекс Плюс", bg: "#FFED00", color: "#1A1A1A" },
                { mark: "Л", label: "Литрес", bg: "#E8F5E9", color: "#1B5E20" },
                { mark: "П", label: "Почта России", bg: "var(--blue-soft)", color: "var(--blue)" },
                { mark: "+", label: "Больше партнёров", bg: "var(--sand)", color: "var(--ink-2)" },
              ].map((p) => (
                <div
                  key={p.label}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 10,
                    padding: "12px 18px",
                    border: "1px solid var(--line)",
                    borderRadius: 12,
                    background: "var(--white)",
                    fontSize: 13,
                    fontWeight: 500,
                    color: "var(--ink)",
                  }}
                >
                  <span
                    style={{
                      display: "grid",
                      placeItems: "center",
                      width: 32,
                      height: 32,
                      borderRadius: 8,
                      background: p.bg,
                      color: p.color,
                      fontSize: 15,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                    aria-hidden="true"
                  >
                    {p.mark}
                  </span>
                  {p.label}
                </div>
              ))}
            </div>
            <p style={{ marginTop: 20, color: "var(--ink-3)", fontSize: 11, lineHeight: 1.6 }}>
              Доступность сервисов и условия участия определяются опубликованными офертами партнёров.{" "}
              <Link href="/premium#partners" style={{ color: "var(--blue)", fontWeight: 600 }}>Подробнее ↗</Link>
            </p>
          </div>
        </section>

        {/* ════ CTA CLOSING ════ */}
        <section className="closing">
          <div className="p-container closing-inner">
            <div>
              <small>Начните сейчас</small>
              <h2>Подключите<br /><em>Почту Премиум</em></h2>
            </div>
            <div>
              <Link className="button" href="/auth">
                Создать аккаунт
              </Link>
              <small>Или войдите, если уже есть аккаунт</small>
            </div>
            <span className="closing-mark" aria-hidden="true">П</span>
          </div>
        </section>

      </main>
      <SiteFooter />
    </>
  );
}
