import { z } from "zod";
import { messages } from "@/lib/messages";

const e = messages.userForm.errors;

export const USER_FIELDS = ["name", "username", "password", "active", "teamId"] as const;
export type UserFormInput = Record<(typeof USER_FIELDS)[number], string> & { roleIds: string[] };

/** A user name as it is stored: in small letters. The sign-in reads it the same way, e.g. from a phone that starts with a capital. */
export const usernameText = z.string().trim().toLowerCase();

const base = {
  name: z.string().trim().min(1, e.name).max(100, e.name),
  username: usernameText.pipe(z.string().regex(/^[a-z0-9._-]{3,32}$/, e.username)),
  // Checkbox: "on" when ticked, "" when not.
  active: z.string().transform((value) => value === "on"),
  // Empty means "no team"; the id itself is checked against the database.
  teamId: z.string().transform((value) => (value === "" ? null : value)),
};

export const newUserSchema = z.object({
  ...base,
  password: z.string().min(8, e.password),
});

export const editUserSchema = z.object({
  ...base,
  // Empty means "keep the current password".
  password: z
    .string()
    .refine((value) => value === "" || value.length >= 8, e.password)
    .transform((value) => (value === "" ? null : value)),
});
