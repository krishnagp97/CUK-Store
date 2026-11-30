import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { ably } from "@/lib/ably";
import { ablyTokenRateLimiter } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { withApiLogging } from "@/lib/api-logger";

async function getAblyToken() {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 },
      );
    }

    const { success } = await ablyTokenRateLimiter.limit(
      session.user.id,
    );

    if (!success) {
      logger.warn(
        { event: "ably.token.rate_limit.exceeded" },
        "Ably token rate limit exceeded",
      );

      return NextResponse.json(
        { error: "Too many token requests. Please try again later." },
        { status: 429 },
      );
    }

    const tokenRequest = await ably.auth.createTokenRequest({
      clientId: session.user.id,
    });

    return NextResponse.json(tokenRequest);
  } catch (error) {
    logger.error(
      {
        event: "ably.token.generation.failed",
        err: error,
      },
      "Failed to generate Ably token",
    );

    return NextResponse.json(
      { error: "Failed to generate Ably token" },
      { status: 500 },
    );
  }
}

export const GET = withApiLogging(
  getAblyToken,
  "/api/ably/token",
);
