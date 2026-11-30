import { NextRequest, NextResponse } from "next/server";
import cloudinary from "@/lib/cloudinary";
import { uploadRateLimiter } from "@/lib/rate-limit";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { withApiLogging } from "@/lib/api-logger";

async function uploadImage(req: NextRequest) {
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

    const { success } = await uploadRateLimiter.limit(
      session.user.id,
    );

    if (!success) {
      logger.warn(
        {
          event: "upload.rate_limit.exceeded",
        },
        "Image upload rate limit exceeded",
      );

      return NextResponse.json(
        {
          message: "Too many uploads. Please try again later.",
        },
        { status: 429 },
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      logger.warn(
        {
          event: "upload.rejected",
          reason: "missing_file",
        },
        "Image upload rejected",
      );

      return NextResponse.json(
        { message: "No file uploaded" },
        { status: 400 },
      );
    }

    if (!file.type.startsWith("image/")) {
      logger.warn(
        {
          event: "upload.rejected",
          reason: "invalid_file_type",
          fileType: file.type,
        },
        "Image upload rejected",
      );

      return NextResponse.json(
        { message: "Only image files are allowed" },
        { status: 400 },
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      logger.warn(
        {
          event: "upload.rejected",
          reason: "file_too_large",
          fileSizeBytes: file.size,
        },
        "Image upload rejected",
      );

      return NextResponse.json(
        { message: "Image size must be less than 5MB" },
        { status: 400 },
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const result = await new Promise<{
      secure_url: string;
      public_id: string;
    }>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          {
            folder: "buy-sell",
            quality: "auto",
            fetch_format: "auto",
          },
          (error, result) => {
            if (error || !result) {
              reject(error ?? new Error("Cloudinary returned no result"));
              return;
            }

            resolve({
              secure_url: result.secure_url,
              public_id: result.public_id,
            });
          },
        )
        .end(buffer);
    });

    logger.info(
      {
        event: "upload.completed",
        fileSizeBytes: file.size,
        fileType: file.type,
      },
      "Image uploaded successfully",
    );

    return NextResponse.json(result, {
      status: 200,
    });
  } catch (error) {
    logger.error(
      {
        event: "upload.failed",
        err: error,
      },
      "Cloudinary image upload failed",
    );

    return NextResponse.json(
      { message: "Failed to upload image" },
      { status: 500 },
    );
  }
}

export const POST = withApiLogging(
  uploadImage,
  "/api/upload",
);
