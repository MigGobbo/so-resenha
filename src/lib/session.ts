import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const sessionCookieName = "sr-session";
const sessionDurationSeconds = 60 * 60 * 24 * 7;

function sessionSecret(): string {
  const secret = process.env.APP_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("APP_SESSION_SECRET precisa ter pelo menos 32 caracteres.");
  }
  return secret;
}

function signature(expiresAt: string): string {
  return createHmac("sha256", sessionSecret()).update(expiresAt).digest("base64url");
}

export function createSessionToken(): string {
  const expiresAt = String(Math.floor(Date.now() / 1000) + sessionDurationSeconds);
  return `${expiresAt}.${signature(expiresAt)}`;
}

export function isValidSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const [expiresAt, suppliedSignature, extra] = token.split(".");
  if (!expiresAt || !suppliedSignature || extra || !/^\d+$/.test(expiresAt)) return false;
  if (Number(expiresAt) <= Math.floor(Date.now() / 1000)) return false;

  const expected = Buffer.from(signature(expiresAt));
  const supplied = Buffer.from(suppliedSignature);
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

export async function hasValidSession(): Promise<boolean> {
  const cookieStore = await cookies();
  return isValidSessionToken(cookieStore.get(sessionCookieName)?.value);
}

export const sessionMaxAge = sessionDurationSeconds;
