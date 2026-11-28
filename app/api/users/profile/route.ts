import { authHandlers } from "@/lib/server/modules/users/auth-handlers";

export const GET = authHandlers.getProfile;
export const PATCH = authHandlers.patchProfile;
