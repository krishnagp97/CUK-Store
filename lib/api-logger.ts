import { randomUUID } from "node:crypto";
import { logger } from "@/lib/logger";

type ApiHandler = (
  ...args: any[]
) => Response | Promise<Response>;

export function withApiLogging<T extends ApiHandler>(
  handler: T,
  routeName: string
): T {
  const wrapped = async (
    request: Request,
    ...args: any[]
  ): Promise<Response> => {
    const requestId = randomUUID();
    const startTime = performance.now();

    const baseLog = {
      event: "api.request",
      requestId,
      method: request.method,
      route: routeName,
    };

    try {
      const response = await handler(request, ...args);

      const durationMs = Math.round(
        performance.now() - startTime
      );

      const logData = {
        ...baseLog,
        status: response.status,
        durationMs,
      };

      if (response.status >= 500) {
        logger.error(logData, "API request failed");
      } else if (response.status === 429) {
        logger.warn(logData, "API rate limit reached");
      } else {
        logger.info(logData, "API request completed");
      }

      return response;
    } catch (error) {
      const durationMs = Math.round(
        performance.now() - startTime
      );

      logger.error(
        {
          ...baseLog,
          status: 500,
          durationMs,
          err: error,
        },
        "Unhandled API exception"
      );

      throw error;
    }
  };

  return wrapped as T;
}
