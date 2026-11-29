import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { render } from "@react-email/render";

import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import EmailTemplate from "@/components/email-template";

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,

  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification:
      process.env.NODE_ENV === "production" ||
      process.env.ALLOW_UNVERIFIED_LOCAL_USERS !== "true",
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
