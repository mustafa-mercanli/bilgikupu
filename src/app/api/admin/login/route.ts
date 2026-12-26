import { NextResponse } from "next/server";
import {
  adminConfigurationIsValid,
  adminCookieName,
  adminSessionDuration,
  checkAdminPassword,
  createAdminSessionToken,
} from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!adminConfigurationIsValid()) {
    return NextResponse.json(
      { error: "Admin şifresi veya oturum anahtarı sunucuda ayarlanmamış." },
      { status: 503 },
    );
  }

  let body: { password?: unknown };
  try {
    body = (await request.json()) as { password?: unknown };
  } catch {
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });
  }

  if (!checkAdminPassword(body.password)) {
    return NextResponse.json({ error: "Parola yanlış." }, { status: 401 });
  }

  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(adminCookieName, createAdminSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: adminSessionDuration,
  });
  return response;
}
