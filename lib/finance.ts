export interface BenefitUsage {
  shipments: number;
  parcels: number;
  additionalServices: number;
}

export interface SavingsEstimate {
  grossSavingsKopecks: number;
  confirmedSavingsKopecks: number;
  subscriptionCostKopecks: number | null;
  netMonthlyKopecks: number | null;
  netAnnualKopecks: number | null;
  breakEvenActions: number | null;
  actionsUsed: number;
}

export interface ConditionalSavingsAssumptions {
  shipmentKopecks: number;
  parcelKopecks: number;
  additionalServiceKopecks: number;
}

export const DEFAULT_CONDITIONAL_SAVINGS: ConditionalSavingsAssumptions = {
  shipmentKopecks: 0,
  parcelKopecks: 0,
  additionalServiceKopecks: 0,
};

export interface BusinessMetrics {
  registeredUsers: number;
  payingUsers: number;
  monthlyRevenueKopecks: number;
  revenuePerRegisteredUserKopecks: number;
  conversionRate: number;
}

export interface RecurringSubscription {
  priceKopecks: bigint;
  billingPeriod: "MONTH" | "YEAR";
  demoOnly: boolean;
}

export interface RevenueForecastPoint {
  month: number;
  revenueKopecks: bigint;
}

export function calculateMonthlyRecurringKopecks(
  subscriptions: RecurringSubscription[],
): bigint {
  return subscriptions.reduce((total, subscription) => {
    if (subscription.demoOnly || subscription.priceKopecks < 0n) return total;
    const monthlyAmount = subscription.billingPeriod === "YEAR"
      ? (subscription.priceKopecks + 6n) / 12n
      : subscription.priceKopecks;
    return total + monthlyAmount;
  }, 0n);
}

export function calculateConversionRate(converted: number, denominator: number): number | null {
  if (!Number.isSafeInteger(converted) || !Number.isSafeInteger(denominator) || denominator <= 0) {
    return null;
  }
  return Math.min(1, Math.max(0, converted / denominator));
}

export function calculateArpuKopecks(
  monthlyRecurringKopecks: bigint,
  payingAccounts: number,
): bigint | null {
  if (!Number.isSafeInteger(payingAccounts) || payingAccounts <= 0) return null;
  return (monthlyRecurringKopecks + BigInt(Math.floor(payingAccounts / 2))) / BigInt(payingAccounts);
}

export function calculateChurnRate(
  cancelledSubscriptions: number,
  activeSubscriptionsAtPeriodStart: number,
): number | null {
  if (
    !Number.isSafeInteger(cancelledSubscriptions) ||
    !Number.isSafeInteger(activeSubscriptionsAtPeriodStart) ||
    activeSubscriptionsAtPeriodStart <= 0
  ) {
    return null;
  }
  return Math.min(1, Math.max(0, cancelledSubscriptions / activeSubscriptionsAtPeriodStart));
}

export function buildRevenueForecast(
  startingRevenueKopecks: bigint,
  months: number,
  monthlyGrowthBasisPoints: number,
): RevenueForecastPoint[] {
  if (
    startingRevenueKopecks < 0n ||
    !Number.isInteger(months) ||
    months < 1 ||
    months > 36 ||
    !Number.isInteger(monthlyGrowthBasisPoints) ||
    monthlyGrowthBasisPoints < -10_000 ||
    monthlyGrowthBasisPoints > 10_000
  ) {
    throw new RangeError("Invalid revenue forecast assumptions.");
  }

  const basisPoints = BigInt(10_000 + monthlyGrowthBasisPoints);
  const forecast: RevenueForecastPoint[] = [];
  let revenue = startingRevenueKopecks;
  for (let month = 1; month <= months; month += 1) {
    revenue = (revenue * basisPoints + 5_000n) / 10_000n;
    forecast.push({ month, revenueKopecks: revenue });
  }
  return forecast;
}

export function calculateSavings(
  usage: BenefitUsage,
  subscriptionCostKopecks: number | null,
  assumptions: ConditionalSavingsAssumptions = DEFAULT_CONDITIONAL_SAVINGS,
): SavingsEstimate {
  const normalizeCount = (value: number) =>
    Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
  const normalizeKopecks = (value: number) =>
    Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  const shipments = normalizeCount(usage.shipments);
  const parcels = normalizeCount(usage.parcels);
  const additionalServices = normalizeCount(usage.additionalServices);
  const actionsUsed = shipments + parcels + additionalServices;
  const grossSavingsKopecks =
    shipments * normalizeKopecks(assumptions.shipmentKopecks) +
    parcels * normalizeKopecks(assumptions.parcelKopecks) +
    additionalServices * normalizeKopecks(assumptions.additionalServiceKopecks);

  const averageSavingsPerAction =
    actionsUsed > 0 ? grossSavingsKopecks / actionsUsed : 0;
  const safeSubscriptionCostKopecks =
    subscriptionCostKopecks !== null && Number.isSafeInteger(subscriptionCostKopecks) && subscriptionCostKopecks >= 0
      ? subscriptionCostKopecks
      : null;
  const breakEvenActions =
    averageSavingsPerAction > 0 && safeSubscriptionCostKopecks !== null
      ? Math.ceil(safeSubscriptionCostKopecks / averageSavingsPerAction)
      : null;

  const netMonthlyKopecks = safeSubscriptionCostKopecks === null
    ? null
    : grossSavingsKopecks - safeSubscriptionCostKopecks;

  return {
    grossSavingsKopecks,
    confirmedSavingsKopecks: 0,
    subscriptionCostKopecks: safeSubscriptionCostKopecks,
    netMonthlyKopecks,
    netAnnualKopecks: netMonthlyKopecks === null ? null : netMonthlyKopecks * 12,
    breakEvenActions,
    actionsUsed,
  };
}

export function calculateBusinessMetrics(
  registeredUsers: number,
  payingUsers: number,
  subscriptionPriceKopecks: number,
): BusinessMetrics {
  const safeRegisteredUsers = Math.max(0, Math.floor(registeredUsers));
  const safePayingUsers = Math.min(
    safeRegisteredUsers,
    Math.max(0, Math.floor(payingUsers)),
  );
  const safePriceKopecks =
    Number.isSafeInteger(subscriptionPriceKopecks) && subscriptionPriceKopecks >= 0
      ? subscriptionPriceKopecks
      : 0;
  const monthlyRevenueKopecks = safePayingUsers * safePriceKopecks;

  return {
    registeredUsers: safeRegisteredUsers,
    payingUsers: safePayingUsers,
    monthlyRevenueKopecks,
    revenuePerRegisteredUserKopecks:
      safeRegisteredUsers > 0
        ? Math.round(monthlyRevenueKopecks / safeRegisteredUsers)
        : 0,
    conversionRate:
      safeRegisteredUsers > 0 ? safePayingUsers / safeRegisteredUsers : 0,
  };
}

export function formatMoney(kopecks: number): string {
  if (!Number.isSafeInteger(kopecks)) {
    throw new RangeError("Money must be an integer number of safe kopecks.");
  }
  const amount = BigInt(kopecks);
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const rubles = absolute / 100n;
  const remainingKopecks = String(absolute % 100n).padStart(2, "0");
  const formattedRubles = new Intl.NumberFormat("ru-RU").format(rubles);
  return `${negative ? "-" : ""}${formattedRubles},${remainingKopecks}\u00a0₽`;
}

export function formatMoneyString(kopecks: string): string {
  if (!/^-?\d+$/.test(kopecks)) {
    throw new TypeError("Money string must contain integer kopecks.");
  }
  const amount = BigInt(kopecks);
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const rubles = absolute / 100n;
  const remainingKopecks = String(absolute % 100n).padStart(2, "0");
  const formattedRubles = new Intl.NumberFormat("ru-RU").format(rubles);
  return `${negative ? "-" : ""}${formattedRubles},${remainingKopecks}\u00a0₽`;
}
