import { z } from "zod";

/** Usernames are lowercase, 3-32 chars: a-z 0-9 . _ - */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,32}$/);

/** Supabase Auth needs an email; we derive a hidden one from the username. */
export function usernameToEmail(username: string, domain = process.env.AUTH_EMAIL_DOMAIN ?? "users.internal") {
  return `${username.trim().toLowerCase()}@${domain}`;
}
