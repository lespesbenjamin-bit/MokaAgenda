import "server-only";
import { timingSafeEqual } from "node:crypto";

/** Tâches planifiées : en-tête « Authorization: Bearer <CRON_SECRET> » (Vercel Cron, GitHub Actions). */
export function cronAuthorized(header: string | null, secret = process.env.CRON_SECRET): boolean {
  if (!secret || secret.length < 16) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header ?? "");
  return expected.length === received.length && timingSafeEqual(expected, received);
}
