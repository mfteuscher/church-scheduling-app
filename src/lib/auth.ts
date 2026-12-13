import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { username } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { databaseEnabled, getDb } from "@/db";
import * as schema from "@/db/schema";
import { applicationOrigin } from "./origin";
import { accessForEmail } from "./access";
let instance: ReturnType<typeof createAuth> | undefined;
export function authConfigured() {
  return !!(
    databaseEnabled() &&
    process.env.TURSO_DATABASE_URL &&
    process.env.BETTER_AUTH_SECRET &&
    applicationOrigin()
  );
}
export function getAuth() {
  if (!authConfigured()) throw new Error("Authentication is not configured.");
  return (instance ??= createAuth());
}
function createAuth() {
  return betterAuth({
    appName: "Quorum",
    baseURL: applicationOrigin()!,
    secret: process.env.BETTER_AUTH_SECRET!,
    database: drizzleAdapter(getDb(), { provider: "sqlite", schema }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
    },
    socialProviders: googleConfigured()
      ? {
          google: {
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          },
        }
      : {},
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (
              !user.emailVerified ||
              !(await accessForEmail(getDb(), user.email))
            )
              throw new APIError("FORBIDDEN", {
                message:
                  "This account does not have presidency or administrator access.",
              });
            return { data: user };
          },
        },
      },
    },
    plugins: [username({ immutableUsername: true }), nextCookies()],
  });
}

export function googleConfigured() {
  return !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}
