import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { conversationRateLimiter } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";
import { withApiLogging } from "@/lib/api-logger";

async function createConversation(req: NextRequest) {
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

    const { success } = await conversationRateLimiter.limit(
      session.user.id,
    );

    if (!success) {
      logger.warn(
        { event: "conversation.rate_limit.exceeded" },
        "Conversation rate limit exceeded",
      );

      return NextResponse.json(
        { error: "Too many conversation requests. Please try again later." },
        { status: 429 },
      );
    }

    const { productId } = await req.json();

    if (!productId) {
      return NextResponse.json(
        { error: "Product ID is required" },
        { status: 400 },
      );
    }

    // Find the product
    const product = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      return NextResponse.json(
        { error: "Product not found" },
        { status: 404 },
      );
    }

    // Prevent seller from messaging themselves
    if (product.sellerId === session.user.id) {
      return NextResponse.json(
        { error: "You cannot message yourself." },
        { status: 400 },
      );
    }

    // Check if conversation already exists
    const existingConversation = await prisma.conversation.findUnique({
      where: {
        buyerId_productId: {
          buyerId: session.user.id,
          productId,
        },
      },
    });

    if (existingConversation) {
      return NextResponse.json({
        conversationId: existingConversation.id,
        exists: true,
      });
    }

    // Create conversation
    const conversation = await prisma.conversation.create({
      data: {
        buyerId: session.user.id,
        sellerId: product.sellerId,
        productId,
      },
    });

    logger.info(
      {
        event: "conversation.created",
        conversationId: conversation.id,
        productId,
      },
      "Conversation created successfully",
    );

    return NextResponse.json({
      conversationId: conversation.id,
      exists: false,
    });
  } catch (error) {
    logger.error(
      {
        event: "conversation.create.failed",
        err: error,
      },
      "Failed to create conversation",
    );

    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}

export const POST = withApiLogging(
  createConversation,
  "/api/conversations",
);
