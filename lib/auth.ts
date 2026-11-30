import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware, APIError } from "better-auth/api";
import { render } from "@react-email/render";

import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { logger } from "@/lib/logger";
import EmailTemplate from "@/components/email-template";
import PasswordResetEmail from "@/components/password-reset-email";

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,

  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  hooks: {
    after: createAuthMiddleware(async (ctx) => {
      const returned = ctx.context.returned;
      const failed =
        returned instanceof APIError ||
        (returned instanceof Response && !returned.ok);

      // Email/password login
      if (ctx.path === "/sign-in/email") {
        if (ctx.context.newSession) {
          logger.info(
            { event: "auth.login.success" },
            "User logged in successfully",
          );
        } else if (failed) {
          logger.warn(
            { event: "auth.login.failed" },
            "Login attempt failed",
          );
        }
      }

      // Logout
      if (ctx.path === "/sign-out") {
        if (failed) {
          logger.warn(
            { event: "auth.logout.failed" },
            "Logout failed",
          );
        } else {
          logger.info(
            { event: "auth.logout.success" },
            "User logged out successfully",
          );
        }
      }
    }),
  },

  emailAndPassword: {
    enabled: true,

    requireEmailVerification:
      process.env.NODE_ENV === "production" ||
      process.env.ALLOW_UNVERIFIED_LOCAL_USERS !== "true",

    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,

    async sendResetPassword({ user, url }) {
      const html = await render(
        PasswordResetEmail({
          resetUrl: url,
          userName: user.name,
        }),
      );

      await sendEmail({
        to: user.email,
        subject: "Reset your CUK Store password",
        html,
      });
    },
  },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },

  emailVerification: {
    sendOnSignUp: process.env.NODE_ENV === "production",
    sendOnSignIn: process.env.NODE_ENV === "production",
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60,

    async sendVerificationEmail({ user, token }) {
      const verificationUrl = `${process.env.BETTER_AUTH_URL}/verify-email?token=${encodeURIComponent(token)}`;

      const html = await render(
        EmailTemplate({
          verificationUrl,
          userName: user.name,
        }),
      );

      await sendEmail({
        to: user.email,
        subject: "Verify your CUK Store account",
        html,
      });
    },
  },
});
