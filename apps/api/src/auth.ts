import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { schema } from "@vacation-planner/database";
import { betterAuth } from "better-auth/minimal";
import { drizzle } from "drizzle-orm/d1";

export type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL?: string;
  RESEND_API_KEY?: string;
  RESET_EMAIL_FROM?: string;
};

export function createAuth(env: Bindings, baseURL: string) {
  const requestURL = new URL(baseURL);
  const isLocal = requestURL.hostname === "localhost" || requestURL.hostname === "127.0.0.1";
  const authBaseURL = isLocal ? baseURL : env.BETTER_AUTH_URL || baseURL;
  const trustedOrigins = [...new Set([authBaseURL, baseURL, ...(env.BETTER_AUTH_URL ? [env.BETTER_AUTH_URL] : [])])];

  return betterAuth({
    appName: "Urlaubsplaner",
    baseURL: authBaseURL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, token }, request) => {
        if (!env.RESEND_API_KEY || !env.RESET_EMAIL_FROM) {
          throw new Error("Password reset email is not configured.");
        }

        const requestOrigin = request?.headers.get("Origin");
        const publicOrigin = requestOrigin && trustedOrigins.includes(requestOrigin)
          ? requestOrigin
          : authBaseURL;
        const resetURL = new URL("/reset-password", publicOrigin);
        resetURL.searchParams.set("token", token);

        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.RESEND_API_KEY}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            from: env.RESET_EMAIL_FROM,
            to: [user.email],
            subject: "Passwort für Urlaubsplaner zurücksetzen",
            text: [
              `Hallo ${user.name},`,
              "",
              "du hast eine Zurücksetzung deines Passworts angefordert.",
              "Öffne den folgenden Link. Er ist eine Stunde gültig:",
              resetURL.toString(),
              "",
              "Falls du die Anfrage nicht gestellt hast, kannst du diese E-Mail ignorieren."
            ].join("\n")
          })
        });

        if (!response.ok) {
          console.error("Password reset email failed", {
            status: response.status,
            provider: "resend"
          });
          throw new Error("Password reset email could not be sent.");
        }
      }
    },
    database: drizzleAdapter(drizzle(env.DB, { schema }), {
      provider: "sqlite",
      schema
    }),
    advanced: {
      useSecureCookies: baseURL.startsWith("https://"),
      database: {}
    }
  });
}
