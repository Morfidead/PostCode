import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Укажите корректный email.")
  .max(320, "Email слишком длинный.");

const personNameSchema = z
  .string()
  .trim()
  .min(1, "Поле обязательно.")
  .max(79, "Максимальная длина — 79 символов.")
  .refine((value) => !/[\u0000-\u001f\u007f]/u.test(value), "Имя содержит недопустимые символы.");

export const strongPasswordSchema = z
  .string()
  .min(12, "Пароль должен содержать не менее 12 символов.")
  .max(128, "Пароль не должен превышать 128 символов.")
  .refine((value) => /\p{Ll}/u.test(value), "Добавьте строчную букву.")
  .refine((value) => /\p{Lu}/u.test(value), "Добавьте заглавную букву.")
  .refine((value) => /\p{N}/u.test(value), "Добавьте цифру.")
  .refine((value) => /[^\p{L}\p{N}\s]/u.test(value), "Добавьте специальный символ.");

export const registerSchema = z.object({
  email: emailSchema,
  password: strongPasswordSchema,
  firstName: personNameSchema,
  lastName: personNameSchema,
  consentAccepted: z.boolean().refine((accepted) => accepted, "Необходимо принять согласие."),
}).strict();

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
}).strict();

export const profilePatchSchema = z.object({
  firstName: personNameSchema.optional(),
  lastName: personNameSchema.optional(),
}).strict().refine(
  (profile) => profile.firstName !== undefined || profile.lastName !== undefined,
  "Укажите хотя бы одно поле профиля.",
);

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: strongPasswordSchema,
}).strict().refine(
  (passwords) => passwords.currentPassword !== passwords.newPassword,
  "Новый пароль должен отличаться от текущего.",
);

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfilePatchInput = z.infer<typeof profilePatchSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
