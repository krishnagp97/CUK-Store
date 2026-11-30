import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";
import { withApiLogging } from "@/lib/api-logger";

const handlers = toNextJsHandler(auth);

export const GET = withApiLogging(
  handlers.GET,
  "/api/auth/[...all]"
);

export const POST = withApiLogging(
  handlers.POST,
  "/api/auth/[...all]"
);
