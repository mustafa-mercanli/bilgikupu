import { NextResponse } from "next/server";
import {
  adminConfigurationIsValid,
  hasAdminSession,
} from "@/lib/admin-auth";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json(
    {
      configured: adminConfigurationIsValid(),
      authenticated: await hasAdminSession(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
