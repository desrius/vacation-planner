import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { schema } from "@vacation-planner/database";
import { betterAuth } from "better-auth/minimal";
import { drizzle } from "drizzle-orm/d1";

export type Bindings = {
  DB: D1Database;
  ASSETS: Fetcher;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL?: string;
};

export function createAuth(env: Bindings, baseURL: string) {
  return betterAuth({
    appName: "Urlaubsplaner",
    baseURL: env.BETTER_AUTH_URL || baseURL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.BETTER_AUTH_URL || baseURL],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128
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
