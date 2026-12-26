import { NextResponse } from "next/server";
import {
  adminCookieName,
  revokeAdminSession,
} from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function POST() {
  await revokeAdminSession();
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(adminCookieName, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}
