"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type JsonRecord = Record<string, unknown>;
type CompanyRole = "COMPANY_ADMIN" | "COMPANY_EMPLOYEE";

interface Membership {
  employeeId: string;
  role: CompanyRole;
  company: { id: string; legalName: string };
}

interface Workspace {
  company: JsonRecord | null;
  employees: JsonRecord[];
  subscription: JsonRecord | null;
  subscriptionHistory: JsonRecord[];
  tariffs: JsonRecord[];
  limits: JsonRecord[];
  usage: JsonRecord[];
  invoices: JsonRecord[];
  report: JsonRecord | null;
}

const EMPTY_WORKSPACE: Workspace = {
  company: null,
  employees: [],
  subscription: null,
  subscriptionHistory: [],
  tariffs: [],
  limits: [],
  usage: [],
  invoices: [],
  report: null,
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function records(value: unknown): JsonRecord[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function nestedData(value: unknown): JsonRecord {
  if (!isRecord(value) || !isRecord(value.data)) {
    throw new Error("Сервер вернул данные неожиданного формата.");
  }
  return value.data;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function label(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "—";
}

async function requestApi(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { ...init, credentials: "same-origin", cache: "no-store" });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Сервер вернул некорректный ответ.");
  }
  if (!response.ok) {
    const body = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
    throw new Error(typeof body?.message === "string" ? body.message : "Не удалось выполнить запрос.");
  }
  return payload;
}

function jsonBody(value: JsonRecord): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
  };
}

function display(value: unknown): string {
  return JSON.stringify(value, null, 2);
}

export function CorporateAccountPanel() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [companies, setCompanies] = useState<Membership[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [workspace, setWorkspace] = useState(EMPTY_WORKSPACE);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invitationToken, setInvitationToken] = useState("");
  const [printableInvoice, setPrintableInvoice] = useState<JsonRecord | null>(null);

  const membership = companies.find((item) => item.company.id === companyId) ?? null;
  const isAdmin = membership?.role === "COMPANY_ADMIN";

  const loadCompanies = useCallback(async (signal?: AbortSignal) => {
    const currentResponse = await fetch("/api/auth/me", {
      credentials: "same-origin",
      cache: "no-store",
      signal,
    });
    if (signal?.aborted) return [];
    if (currentResponse.status === 401) {
      setSignedIn(false);
      setCompanies([]);
      setCompanyId("");
      setWorkspace(EMPTY_WORKSPACE);
      return [];
    }
    if (!currentResponse.ok) {
      throw new Error("Не удалось проверить пользовательскую сессию.");
    }
    setSignedIn(true);
    const data = nestedData(await requestApi("/api/companies", { signal }));
    if (signal?.aborted) return [];
    const nextCompanies: Membership[] = [];
    for (const item of records(data.companies)) {
      const company = item.company;
      if (
        typeof item.employeeId === "string" &&
        (item.role === "COMPANY_ADMIN" || item.role === "COMPANY_EMPLOYEE") &&
        isRecord(company) &&
        typeof company.id === "string" &&
        typeof company.legalName === "string"
      ) {
        nextCompanies.push({
          employeeId: item.employeeId,
          role: item.role,
          company: { id: company.id, legalName: company.legalName },
        });
      }
    }
    setCompanies(nextCompanies);
    setCompanyId((current) => nextCompanies.some((item) => item.company.id === current)
      ? current
      : nextCompanies[0]?.company.id ?? "");
    return nextCompanies;
  }, []);

  const loadWorkspace = useCallback(async (id: string, admin: boolean, signal?: AbortSignal) => {
    if (!id) {
      setWorkspace(EMPTY_WORKSPACE);
      return;
    }
    const base = `/api/companies/${encodeURIComponent(id)}`;
    const [companyResponse, employeesResponse, subscriptionResponse, limitsResponse, usageResponse, tariffsResponse] =
      await Promise.all([
        requestApi(base, { signal }),
        requestApi(`${base}/employees`, { signal }),
        requestApi(`${base}/subscription`, { signal }),
        requestApi(`${base}/limits`, { signal }),
        requestApi(`${base}/usage`, { signal }),
        requestApi("/api/company-tariffs", { signal }),
      ]);
    const companyData = nestedData(companyResponse);
    const employeeData = nestedData(employeesResponse);
    const subscriptionData = nestedData(subscriptionResponse);
    const limitsData = nestedData(limitsResponse);
    const usageData = nestedData(usageResponse);
    const tariffData = nestedData(tariffsResponse);
    const [invoiceData, reportData] = admin
      ? await Promise.all([
          requestApi(`${base}/invoices`, { signal }).then(nestedData),
          requestApi(`${base}/reports`, { signal }).then(nestedData),
        ])
      : [null, null];
    if (signal?.aborted) return;
    setWorkspace({
      company: isRecord(companyData.company) ? companyData.company : null,
      employees: records(employeeData.employees),
      subscription: isRecord(subscriptionData.subscription) ? subscriptionData.subscription : null,
      subscriptionHistory: records(subscriptionData.history),
      tariffs: records(tariffData.tariffs),
      limits: records(limitsData.limits),
      usage: isRecord(usageData.usage) ? records(usageData.usage.shipments) : [],
      invoices: invoiceData ? records(invoiceData.invoices) : [],
      report: reportData && isRecord(reportData.report) ? reportData.report : null,
    });
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadCompanies(controller.signal)
        .catch((loadError: unknown) => {
          if (active) setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить компании.");
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [loadCompanies]);

  useEffect(() => {
    if (!signedIn || !companyId) return;
    let active = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadWorkspace(companyId, isAdmin, controller.signal)
        .catch((loadError: unknown) => {
          if (active) setError(loadError instanceof Error ? loadError.message : "Не удалось загрузить компанию.");
        });
    }, 0);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [companyId, isAdmin, loadWorkspace, signedIn]);

  async function refresh() {
    setError("");
    const updatedCompanies = await loadCompanies();
    const selected = updatedCompanies.find((item) => item.company.id === companyId);
    if (selected) await loadWorkspace(companyId, selected.role === "COMPANY_ADMIN");
    else setWorkspace(EMPTY_WORKSPACE);
  }

  async function perform(action: () => Promise<void>, successMessage: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(successMessage);
      await refresh();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : "Не удалось выполнить запрос.");
    } finally {
      setBusy(false);
    }
  }

  async function createCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    await perform(async () => {
      const data = nestedData(await requestApi("/api/companies", jsonBody({
        legalName: String(formData.get("legalName") ?? ""),
        inn: String(formData.get("inn") ?? "") || null,
        kpp: String(formData.get("kpp") ?? "") || null,
        legalAddress: String(formData.get("legalAddress") ?? "") || null,
        contactEmail: String(formData.get("contactEmail") ?? "") || null,
        contactPhone: String(formData.get("contactPhone") ?? "") || null,
      })));
      const created = isRecord(data.company) ? data.company : null;
      if (typeof created?.id !== "string") throw new Error("Сервер не вернул созданную компанию.");
      form.reset();
      await loadCompanies();
      setCompanyId(created.id);
    }, "Компания создана.");
  }

  async function updateCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!companyId) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    await perform(async () => {
      await requestApi(`/api/companies/${encodeURIComponent(companyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legalName: String(formData.get("legalName") ?? ""),
          inn: String(formData.get("inn") ?? "") || null,
          kpp: String(formData.get("kpp") ?? "") || null,
          legalAddress: String(formData.get("legalAddress") ?? "") || null,
          contactEmail: String(formData.get("contactEmail") ?? "") || null,
          contactPhone: String(formData.get("contactPhone") ?? "") || null,
        }),
      });
    }, "Данные компании обновлены.");
  }

  async function inviteEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!companyId) return;
    const form = event.currentTarget;
    const formData = new FormData(form);
    await perform(async () => {
      const data = nestedData(await requestApi(
        `/api/companies/${encodeURIComponent(companyId)}/invitations`,
        jsonBody({
          email: String(formData.get("email") ?? ""),
          role: String(formData.get("role") ?? "COMPANY_EMPLOYEE"),
        }),
      ));
      const invitation = isRecord(data.invitation) ? data.invitation : null;
      if (typeof invitation?.token !== "string") throw new Error("Сервер не вернул токен приглашения.");
      setInvitationToken(invitation.token);
      form.reset();
    }, "Приглашение создано. Ссылка не отправлялась по email.");
  }

  async function acceptInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    await perform(async () => {
      const token = String(formData.get("token") ?? "").trim();
      await requestApi(`/api/invitations/${encodeURIComponent(token)}/accept`, {
        method: "POST",
      });
      form.reset();
    }, "Приглашение принято.");
  }

  async function createSubscription(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!companyId) return;
    const formData = new FormData(event.currentTarget);
    await perform(async () => {
      await requestApi(`/api/companies/${encodeURIComponent(companyId)}/subscription`, jsonBody({
        tariffId: String(formData.get("tariffId") ?? ""),
      }));
    }, "Корпоративная подписка создана в демонстрационном режиме.");
  }

  async function recordUsage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!companyId) return;
    const formData = new FormData(event.currentTarget);
    await perform(async () => {
      await requestApi(`/api/companies/${encodeURIComponent(companyId)}/usage`, jsonBody({
        type: String(formData.get("type") ?? "SHIPMENT"),
        units: "1",
        idempotencyKey: crypto.randomUUID(),
      }));
    }, "Демо-использование записано и учтено в лимите.");
  }

  async function createInvoice() {
    if (!companyId) return;
    await perform(async () => {
      await requestApi(`/api/companies/${encodeURIComponent(companyId)}/invoices`, jsonBody({}));
    }, "Демо-счёт создан.");
  }

  async function showPrintableInvoice(invoiceId: string) {
    if (!companyId) return;
    setError("");
    try {
      const data = nestedData(await requestApi(
        `/api/companies/${encodeURIComponent(companyId)}/invoices/${encodeURIComponent(invoiceId)}`,
      ));
      const invoice = isRecord(data.invoice) ? data.invoice : null;
      if (!invoice || !isRecord(invoice.printable)) throw new Error("Сервер не вернул печатное представление счёта.");
      setPrintableInvoice(invoice.printable);
    } catch (detailError) {
      setError(detailError instanceof Error ? detailError.message : "Не удалось загрузить счёт.");
    }
  }

  async function payInvoice(invoiceId: string) {
    if (!companyId) return;
    await perform(async () => {
      await requestApi(
        `/api/companies/${encodeURIComponent(companyId)}/invoices/${encodeURIComponent(invoiceId)}/demo-pay`,
        jsonBody({ idempotencyKey: crypto.randomUUID() }),
      );
    }, "Демо-операция обработана. Реального платежа не было.");
  }

  async function employeeAction(employeeId: string, method: "PATCH" | "DELETE", role?: CompanyRole) {
    if (!companyId) return;
    await perform(async () => {
      await requestApi(
        `/api/companies/${encodeURIComponent(companyId)}/employees/${encodeURIComponent(employeeId)}`,
        method === "PATCH"
          ? { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) }
          : { method },
      );
    }, method === "PATCH" ? "Роль сотрудника изменена." : "Сотрудник удалён.");
  }

  async function cancelSubscription() {
    if (!companyId) return;
    await perform(async () => {
      await requestApi(`/api/companies/${encodeURIComponent(companyId)}/subscription`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
    }, "Корпоративная подписка отменена.");
  }

  if (loading) return <article className="account-card" role="status">Загружаем корпоративный кабинет…</article>;

  return (
    <article className="account-card corporate-account">
      <div className="business-title">
        <span aria-hidden="true">◉</span>
        <span><b>Корпоративный кабинет</b><small>Данные загружаются из API; условия тарифов задаются сервером.</small></span>
      </div>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {notice && <p className="auth-message" role="status">{notice}</p>}

      {signedIn === false ? (
        <p>Для управления компанией сначала <a href="/premium#account">войдите в личный кабинет</a>.</p>
      ) : signedIn ? (
        <>
          <form className="corporate-form" onSubmit={createCompany}>
            <h3>Создать компанию</h3>
            <label>Название организации<input name="legalName" required minLength={2} maxLength={240} /></label>
            <label>ИНН<input name="inn" inputMode="numeric" minLength={10} maxLength={12} /></label>
            <label>КПП<input name="kpp" inputMode="numeric" maxLength={9} /></label>
            <label>Юридический адрес<input name="legalAddress" maxLength={500} /></label>
            <label>Контактный email<input name="contactEmail" type="email" maxLength={320} /></label>
            <label>Контактный телефон<input name="contactPhone" type="tel" maxLength={32} /></label>
            <button className="button" type="submit" disabled={busy}>Создать компанию</button>
          </form>

          <form className="corporate-form" onSubmit={acceptInvitation}>
            <h3>Принять приглашение</h3>
            <label>Одноразовый токен<input name="token" required minLength={43} maxLength={43} /></label>
            <button className="button button-secondary" type="submit" disabled={busy}>Принять приглашение</button>
          </form>

          {companies.length > 0 && (
            <label className="corporate-select">
              Компания
              <select value={companyId} onChange={(event) => setCompanyId(event.target.value)}>
                {companies.map((item) => (
                  <option key={item.company.id} value={item.company.id}>
                    {item.company.legalName} · {item.role === "COMPANY_ADMIN" ? "администратор" : "сотрудник"}
                  </option>
                ))}
              </select>
            </label>
          )}

          {membership && (
            <>
              <h3>{membership.company.legalName}</h3>
              <p className="corporate-role">Ваша роль: {isAdmin ? "администратор компании" : "сотрудник"}</p>
              <div className="corporate-grid">
                {isAdmin && workspace.company && (
                  <section>
                    <h4>Данные организации</h4>
                    <form className="corporate-form" key={`${companyId}-${text(workspace.company.updatedAt)}`} onSubmit={updateCompany}>
                      <label>Название организации<input name="legalName" defaultValue={text(workspace.company.legalName)} required maxLength={240} /></label>
                      <label>ИНН<input name="inn" defaultValue={text(workspace.company.inn)} inputMode="numeric" maxLength={12} /></label>
                      <label>КПП<input name="kpp" defaultValue={text(workspace.company.kpp)} inputMode="numeric" maxLength={9} /></label>
                      <label>Юридический адрес<input name="legalAddress" defaultValue={text(workspace.company.legalAddress)} maxLength={500} /></label>
                      <label>Контактный email<input name="contactEmail" type="email" defaultValue={text(workspace.company.contactEmail)} maxLength={320} /></label>
                      <label>Контактный телефон<input name="contactPhone" type="tel" defaultValue={text(workspace.company.contactPhone)} maxLength={32} /></label>
                      <button className="button button-secondary" type="submit" disabled={busy}>Сохранить данные</button>
                    </form>
                  </section>
                )}
                <section>
                  <h4>Сотрудники</h4>
                  {workspace.employees.map((employee) => (
                    <div className="corporate-row" key={text(employee.id)}>
                      <span>{text(employee.email)} · {text(employee.status)}</span>
                      {isAdmin && text(employee.status) === "ACTIVE" && (
                        <span className="corporate-row-actions">
                          <select
                            aria-label={`Роль ${text(employee.email)}`}
                            value={employee.role === "COMPANY_ADMIN" ? "COMPANY_ADMIN" : "COMPANY_EMPLOYEE"}
                            disabled={busy}
                            onChange={(event) => void employeeAction(
                              text(employee.id),
                              "PATCH",
                              event.target.value as CompanyRole,
                            )}
                          >
                            <option value="COMPANY_ADMIN">Администратор</option>
                            <option value="COMPANY_EMPLOYEE">Сотрудник</option>
                          </select>
                          <button className="cancel" disabled={busy} onClick={() => void employeeAction(text(employee.id), "DELETE")} type="button">Удалить</button>
                        </span>
                      )}
                    </div>
                  ))}
                  {isAdmin && (
                    <form className="corporate-form" onSubmit={inviteEmployee}>
                      <label>Email сотрудника<input name="email" type="email" required maxLength={320} /></label>
                      <label>Роль<select name="role" defaultValue="COMPANY_EMPLOYEE"><option value="COMPANY_EMPLOYEE">Сотрудник</option><option value="COMPANY_ADMIN">Администратор</option></select></label>
                      <button className="button button-secondary" type="submit" disabled={busy}>Создать приглашение</button>
                    </form>
                  )}
                  {invitationToken && <p className="invitation-token">Передайте сотруднику этот одноразовый токен вручную: <code>{invitationToken}</code></p>}
                </section>

                <section>
                  <h4>Подписка и тарифы</h4>
                  <p>{workspace.subscription
                    ? `${text(workspace.subscription.status)} · ${text(isRecord(workspace.subscription.tariff) ? workspace.subscription.tariff.name : "")}`
                    : "Активной подписки нет."}</p>
                  {isAdmin && (
                    <>
                      <form className="corporate-form" onSubmit={createSubscription}>
                        <label>Доступный корпоративный тариф
                          <select name="tariffId" required defaultValue="">
                            <option value="" disabled>Выберите тариф</option>
                            {workspace.tariffs.map((tariff) => (
                              <option key={text(tariff.id)} value={text(tariff.id)}>
                                {text(tariff.name)} · {tariff.priceKopecks === null ? "цена не задана" : `${text(tariff.priceKopecks)} коп.`}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button className="button" type="submit" disabled={busy || workspace.tariffs.length === 0}>Подключить тариф</button>
                      </form>
                      {workspace.subscription && workspace.subscription.status !== "CANCELLED" && (
                        <button className="cancel" type="button" disabled={busy} onClick={() => void cancelSubscription()}>Отменить подписку</button>
                      )}
                    </>
                  )}
                  <details className="corporate-details"><summary>История подписок</summary><pre>{display(workspace.subscriptionHistory)}</pre></details>
                </section>

                <section>
                  <h4>Лимиты и использование</h4>
                  <pre>{display(workspace.limits)}</pre>
                  <form className="corporate-form" onSubmit={recordUsage}>
                    <label>Демо-операция
                      <select name="type">
                        <option value="SHIPMENT">Отправление</option>
                        <option value="PARCEL">Получение</option>
                        <option value="ADDITIONAL_SERVICE">Дополнительная услуга</option>
                      </select>
                    </label>
                    <button className="button button-secondary" type="submit" disabled={busy}>Записать демо-использование</button>
                  </form>
                  <details className="corporate-details"><summary>История использования</summary><pre>{display(workspace.usage)}</pre></details>
                </section>

                {isAdmin && (
                  <section>
                    <h4>Счета · DEMO</h4>
                    <button className="button button-secondary" type="button" disabled={busy} onClick={() => void createInvoice()}>Создать демо-счёт</button>
                    {workspace.invoices.map((invoice) => (
                      <div className="corporate-row" key={text(invoice.id)}>
                        <span>{text(invoice.number)} · {text(invoice.status)} · {invoice.amountKopecks === null ? "сумма не задана" : `${label(invoice.amountKopecks)} коп.`}</span>
                        <button className="auth-link" type="button" disabled={busy} onClick={() => void showPrintableInvoice(text(invoice.id))}>Печатное представление</button>
                        {invoice.status === "ISSUED" && (
                          <button className="auth-link" type="button" disabled={busy} onClick={() => void payInvoice(text(invoice.id))}>Demo-оплатить</button>
                        )}
                      </div>
                    ))}
                    {printableInvoice && (
                      <div className="invoice-print">
                        <h4>{text(printableInvoice.title)}</h4>
                        <pre>{display(printableInvoice)}</pre>
                        <button className="button button-secondary" type="button" onClick={() => window.print()}>Печать</button>
                      </div>
                    )}
                    <details className="corporate-details"><summary>Отчёт компании</summary><pre>{display(workspace.report)}</pre></details>
                  </section>
                )}
              </div>
            </>
          )}
          {companies.length === 0 && <p>У вас пока нет компаний. Создайте компанию или примите приглашение.</p>}
        </>
      ) : (
        <p role="status">Проверяем сессию…</p>
      )}
    </article>
  );
}
