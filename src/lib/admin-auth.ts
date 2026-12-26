import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

export const adminCookieName = "bilgikupu-admin-session";
export const adminSessionDuration = 8 * 60 * 60;

db.exec(`
  CREATE TABLE IF NOT EXISTS admin_sessions (
    token_id TEXT PRIMARY KEY,
    expires_at INTEGER NOT NULL
  );
`);

function isAdminConfigurationValid() {
  const password = process.env.ADMIN_PASSWORD;
  const sessionSecret = process.env.ADMIN_SESSION_SECRET;

  return Boolean(
    password &&
      sessionSecret &&
      sessionSecret.length >= 32 &&
      (process.env.NODE_ENV !== "production" || password.length >= 12),
  );
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function safeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export function checkAdminPassword(password: unknown) {
  const configuredPassword = process.env.ADMIN_PASSWORD;
  if (
    !isAdminConfigurationValid() ||
    typeof password !== "string" ||
    !configuredPassword
  ) {
    return false;
  }

  return safeEqual(password, configuredPassword);
}

export function adminConfigurationIsValid() {
  return isAdminConfigurationValid();
}

export function createAdminSessionToken() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!isAdminConfigurationValid() || !secret) {
    throw new Error("Admin authentication is not configured.");
  }

  const expiresAt = Math.floor(Date.now() / 1000) + adminSessionDuration;
  const tokenId = randomBytes(24).toString("base64url");
  db.prepare("DELETE FROM admin_sessions WHERE expires_at <= ?").run(
    Math.floor(Date.now() / 1000),
  );
  db.prepare(
    "INSERT INTO admin_sessions (token_id, expires_at) VALUES (?, ?)",
  ).run(tokenId, expiresAt);
  const payload = `${expiresAt}.${tokenId}`;
  return `${payload}.${sign(payload, secret)}`;
}

function isValidSessionToken(token: string | undefined) {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!token || !isAdminConfigurationValid() || !secret) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const [expiresAt, nonce, signature] = parts;
  const payload = `${expiresAt}.${nonce}`;
  const expiration = Number(expiresAt);

  if (
    !Number.isSafeInteger(expiration) ||
    expiration <= Math.floor(Date.now() / 1000) ||
    !/^[A-Za-z0-9_-]{32}$/.test(nonce)
  ) {
    return false;
  }

  if (!safeEqual(signature, sign(payload, secret))) return false;

  const activeSession = db
    .prepare(
      "SELECT 1 FROM admin_sessions WHERE token_id = ? AND expires_at = ?",
    )
    .get(nonce, expiration);
  return Boolean(activeSession);
}

export async function hasAdminSession() {
  const cookieStore = await cookies();
  return isValidSessionToken(cookieStore.get(adminCookieName)?.value);
}

export async function revokeAdminSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(adminCookieName)?.value;
  if (!isValidSessionToken(token)) return;

  const tokenId = token?.split(".")[1];
  if (tokenId) {
    db.prepare("DELETE FROM admin_sessions WHERE token_id = ?").run(tokenId);
  }
}
