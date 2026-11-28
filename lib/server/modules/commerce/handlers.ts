import { z } from "zod";
import { authService } from "../users/auth-service";
import type { AuthOperations } from "../users/types";
import {
  apiSuccess,
  ApiError,
  parseJsonBody,
  withApiErrors,
} from "../../http/api";
import { assertSameOrigin } from "../../http/security";
import { requireAdmin, requireAuth } from "../../auth/authorization";
import { serializeBigInts } from "../../serialize";
import { personalCommerceService } from "./service";
import type { PersonalCommerceService } from "./service";
import {
  recordAnalyticsEventSafely,
  type AnalyticsEventInput,
} from "../analytics/events";
import {
  createBonusSchema,
  createSubscriptionSchema,
  createTariffSchema,
  demoPaymentSchema,
  paymentTransitionSchema,
  subscriptionTransitionSchema,
  updateBonusSchema,
  updateTariffSchema,
} from "./schemas";

export interface CommerceHandlerDependencies {
  service: PersonalCommerceService;
  auth: AuthOperations;
  recordEvent?: (input: AnalyticsEventInput) => Promise<void>;
}

const uuidSchema = z.string().uuid();

function validateId(id: string): string {
  const parsed = uuidSchema.safeParse(id);
  if (!parsed.success) throw new ApiError(400, "INVALID_ID", "Некорректный идентификатор.");
  return parsed.data;
}

export function createCommerceHandlers(dependencies: CommerceHandlerDependencies) {
  const { service, auth } = dependencies;
  const recordEvent = dependencies.recordEvent ?? recordAnalyticsEventSafely;

  const listTariffs = withApiErrors(async () => {
    return apiSuccess({ tariffs: serializeBigInts(await service.listTariffs()) });
  });

  const getTariff = (id: string) => withApiErrors(async () => {
    const tariff = await service.getTariff(validateId(id));
    return apiSuccess({ tariff: serializeBigInts(tariff) });
  });

  const listAdminTariffs = withApiErrors(async (request) => {
    await requireAdmin(request, auth);
    return apiSuccess({ tariffs: serializeBigInts(await service.listAdminTariffs()) });
  });

  const createTariff = withApiErrors(async (request) => {
    assertSameOrigin(request);
    await requireAdmin(request, auth);
    const input = await parseJsonBody(request, createTariffSchema);
    const tariff = await service.createTariff(input);
    return apiSuccess({ tariff: serializeBigInts(tariff) }, 201);
  });

  const updateTariff = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    await requireAdmin(request, auth);
    const input = await parseJsonBody(request, updateTariffSchema);
    const tariff = await service.updateTariff(validateId(id), input);
    return apiSuccess({ tariff: serializeBigInts(tariff) });
  });

  const listBonuses = withApiErrors(async () => {
    return apiSuccess({ bonuses: serializeBigInts(await service.listBonuses()) });
  });

  const listAdminBonuses = withApiErrors(async (request) => {
    await requireAdmin(request, auth);
    return apiSuccess({ bonuses: serializeBigInts(await service.listAdminBonuses()) });
  });

  const createBonus = withApiErrors(async (request) => {
    assertSameOrigin(request);
    await requireAdmin(request, auth);
    const input = await parseJsonBody(request, createBonusSchema);
    const bonus = await service.createBonus(input);
    return apiSuccess({ bonus: serializeBigInts(bonus) }, 201);
  });

  const updateBonus = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    await requireAdmin(request, auth);
    const input = await parseJsonBody(request, updateBonusSchema);
    const bonus = await service.updateBonus(validateId(id), input);
    return apiSuccess({ bonus: serializeBigInts(bonus) });
  });

  const listAvailableBonuses = withApiErrors(async (request) => {
    const currentUser = await requireAuth(request, auth);
    return apiSuccess({
      bonuses: serializeBigInts(await service.listAvailableBonuses(currentUser.user.id)),
    });
  });

  const listBonusHistory = withApiErrors(async (request) => {
    const currentUser = await requireAuth(request, auth);
    return apiSuccess({
      activations: serializeBigInts(await service.listBonusHistory(currentUser.user.id)),
    });
  });

  const activateBonus = (id: string) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const currentUser = await requireAuth(request, auth);
    const activation = await service.activateBonus(currentUser.user.id, validateId(id));
    await recordEvent({
      eventType: "BONUS_ACTIVATED",
      userId: currentUser.user.id,
      properties: { bonusId: validateId(id) },
    });
    return apiSuccess({ activation: serializeBigInts(activation) }, 201);
  });

  const createSubscription = withApiErrors(async (request) => {
    assertSameOrigin(request);
    const currentUser = await requireAuth(request, auth);
    const input = await parseJsonBody(request, createSubscriptionSchema);
    const subscription = await service.createSubscription(currentUser.user.id, input.tariffId);
    await recordEvent({
      eventType: "SUBSCRIPTION_CHECKOUT_STARTED",
      userId: currentUser.user.id,
      properties: { tariffId: input.tariffId },
    });
    return apiSuccess({ subscription: serializeBigInts(subscription), demoOnly: true }, 201);
  });

  const currentSubscription = withApiErrors(async (request) => {
    const currentUser = await requireAuth(request, auth);
    const subscription = await service.getCurrentSubscription(currentUser.user.id);
    return apiSuccess({ subscription: serializeBigInts(subscription) });
  });

  const subscriptionHistory = withApiErrors(async (request) => {
    const currentUser = await requireAuth(request, auth);
    const subscriptions = await service.listSubscriptionHistory(currentUser.user.id);
    return apiSuccess({ subscriptions: serializeBigInts(subscriptions) });
  });

  const transitionSubscription = (
    action: "pause" | "resume" | "cancel",
  ) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const currentUser = await requireAuth(request, auth);
    const subscriptionId = request.body
      ? (await parseJsonBody(request, subscriptionTransitionSchema)).subscriptionId ?? null
      : null;
    const subscription = await service.transitionSubscription(
      currentUser.user.id,
      subscriptionId,
      action,
    );
    return apiSuccess({ subscription: serializeBigInts(subscription) });
  });

  const createDemoPayment = withApiErrors(async (request) => {
    assertSameOrigin(request);
    const currentUser = await requireAuth(request, auth);
    const input = await parseJsonBody(request, demoPaymentSchema);
    const payment = await service.createDemoPayment(currentUser.user.id, input);
    return apiSuccess({
      payment: serializeBigInts(payment),
      demoOnly: true,
      realPaymentProcessed: false,
    }, 201);
  });

  const paymentHistory = withApiErrors(async (request) => {
    const currentUser = await requireAuth(request, auth);
    const payments = await service.listPaymentHistory(currentUser.user.id);
    return apiSuccess({
      payments: serializeBigInts(payments),
      demoOnly: true,
      realPaymentProcessed: false,
    });
  });

  const transitionDemoPayment = (
    outcome: "SUCCEEDED" | "FAILED",
  ) => withApiErrors(async (request) => {
    assertSameOrigin(request);
    const currentUser = await requireAuth(request, auth);
    const input = await parseJsonBody(request, paymentTransitionSchema);
    const transition = await service.transitionDemoPayment(currentUser.user.id, input, outcome);
    if (outcome === "SUCCEEDED" && transition.transitioned) {
      await recordEvent({
        eventType: "SUBSCRIPTION_ACTIVATED",
        userId: currentUser.user.id,
      });
    }
    return apiSuccess({
      payment: serializeBigInts(transition.payment),
      demoOnly: true,
      realPaymentProcessed: false,
    });
  });

  return {
    listTariffs,
    getTariff,
    listAdminTariffs,
    createTariff,
    updateTariff,
    listBonuses,
    listAdminBonuses,
    createBonus,
    updateBonus,
    listAvailableBonuses,
    listBonusHistory,
    activateBonus,
    createSubscription,
    currentSubscription,
    subscriptionHistory,
    pauseSubscription: transitionSubscription("pause"),
    resumeSubscription: transitionSubscription("resume"),
    cancelSubscription: transitionSubscription("cancel"),
    createDemoPayment,
    paymentHistory,
    confirmDemoPayment: transitionDemoPayment("SUCCEEDED"),
    failDemoPayment: transitionDemoPayment("FAILED"),
  };
}

export const commerceHandlers = createCommerceHandlers({
  service: personalCommerceService,
  auth: authService,
});
