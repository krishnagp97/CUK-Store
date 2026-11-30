import { NextRequest, NextResponse } from "next/server";
import { headers } from "next/headers";

import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { ProductSchema } from "@/lib/validations/product";
import { productMutationRateLimiter } from "@/lib/rate-limit";
import { deleteCacheByPattern } from "@/lib/cache";
import { logger } from "@/lib/logger";
import { withApiLogging } from "@/lib/api-logger";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function updateProduct(
  req: NextRequest,
  { params }: RouteContext,
) {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 },
      );
    }

    const { success } = await productMutationRateLimiter.limit(
      session.user.id,
    );

    if (!success) {
      return NextResponse.json(
        { message: "Too many product updates. Please try again later." },
        { status: 429 },
      );
    }

    const { id } = await params;

    const body = await req.json();
    const values = ProductSchema.parse(body);

    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        images: true,
      },
    });

    if (!product) {
      return NextResponse.json(
        { message: "Product not found" },
        { status: 404 },
      );
    }

    if (product.sellerId !== session.user.id) {
      return NextResponse.json(
        { message: "Forbidden" },
        { status: 403 },
      );
    }

    await prisma.productImage.deleteMany({
      where: {
        productId: id,
      },
    });

    const updatedProduct = await prisma.product.update({
      where: { id },

      data: {
        title: values.title,
        description: values.description,
        price: values.price,
        category: values.category,

        images: {
          create: values.images.map((image) => ({
            imageUrl: image.imageUrl,
            publicId: image.publicId,
          })),
        },
      },

      include: {
        images: true,
      },
    });

    try {
      await deleteCacheByPattern("products:*");
      await deleteCacheByPattern("product:*");
    } catch (cacheError) {
      logger.warn(
        {
          event: "product.cache_invalidation.failed",
          productId: id,
          err: cacheError,
        },
        "Product cache invalidation failed after update",
      );
    }

    logger.info(
      {
        event: "product.updated",
        userId: session.user.id,
        productId: id,
      },
      "Product updated successfully",
    );

    return NextResponse.json({
      success: true,
      product: updatedProduct,
    });
  } catch (error) {
    logger.error(
      {
        event: "product.update.failed",
        err: error,
      },
      "Failed to update product",
    );

    return NextResponse.json(
      { message: "Failed to update product" },
      { status: 500 },
    );
  }
}

async function deleteProduct(
  _req: Request,
  { params }: RouteContext,
) {
  try {
    const { id } = await params;

    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 },
      );
    }

    const { success } = await productMutationRateLimiter.limit(
      session.user.id,
    );

    if (!success) {
      return NextResponse.json(
        { message: "Too many product requests. Please try again later." },
        { status: 429 },
      );
    }

    const product = await prisma.product.findUnique({
      where: { id },
    });

    if (!product) {
      return NextResponse.json(
        { message: "Product not found" },
        { status: 404 },
      );
    }

    if (product.sellerId !== session.user.id) {
      return NextResponse.json(
        { message: "Forbidden" },
        { status: 403 },
      );
    }

    await prisma.productImage.deleteMany({
      where: {
        productId: id,
      },
    });

    await prisma.product.delete({
      where: {
        id,
      },
    });

    try {
      await deleteCacheByPattern("products:*");
      await deleteCacheByPattern("product:*");
    } catch (cacheError) {
      logger.warn(
        {
          event: "product.cache_invalidation.failed",
          productId: id,
          err: cacheError,
        },
        "Product cache invalidation failed after deletion",
      );
    }

    logger.info(
      {
        event: "product.deleted",
        userId: session.user.id,
        productId: id,
      },
      "Product deleted successfully",
    );

    return NextResponse.json({
      message: "Product deleted successfully",
    });
  } catch (error) {
    logger.error(
      {
        event: "product.delete.failed",
        err: error,
      },
      "Failed to delete product",
    );

    return NextResponse.json(
      { message: "Failed to delete product" },
      { status: 500 },
    );
  }
}

export const PATCH = withApiLogging(
  updateProduct,
  "/api/products/[id]",
);

export const DELETE = withApiLogging(
  deleteProduct,
  "/api/products/[id]",
);
