import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { verifyPassword } from "better-auth/crypto";
import { fixture } from "./fixtures";
import { provisionPasswordAccount } from "../src/lib/password-accounts";
import { account, session, user } from "../src/db/schema";
let ctx: Awaited<ReturnType<typeof fixture>>;
beforeEach(async () => {
  ctx = await fixture();
  vi.stubEnv("ADMIN_EMAILS", "michael@example.com");
});
afterEach(async () => {
  await ctx.close();
  vi.unstubAllEnvs();
});
it("creates an approved administrator credential with a hashed password", async () => {
  await provisionPasswordAccount(ctx.db, {
    name: "Michael",
    email: "michael@example.com",
    username: "Michael",
    password: "test-password-only-123",
  });
  const [admin] = await ctx.db
    .select()
    .from(user)
    .where(eq(user.email, "michael@example.com"));
  expect(admin.username).toBe("michael");
  expect(admin.emailVerified).toBe(true);
  const [credential] = await ctx.db
    .select()
    .from(account)
    .where(eq(account.userId, admin.id));
  expect(credential.providerId).toBe("credential");
  expect(credential.password).not.toBe("test-password-only-123");
  expect(
    await verifyPassword({
      hash: credential.password!,
      password: "test-password-only-123",
    }),
  ).toBe(true);
});
it("rejects unapproved emails, short passwords, and duplicate usernames", async () => {
  await expect(
    provisionPasswordAccount(ctx.db, {
      name: "Stranger",
      email: "stranger@example.com",
      username: "stranger",
      password: "test-password-only-123",
    }),
  ).rejects.toThrow("approved");
  await expect(
    provisionPasswordAccount(ctx.db, {
      name: "Michael",
      email: "michael@example.com",
      username: "michael",
      password: "short",
    }),
  ).rejects.toThrow();
  await provisionPasswordAccount(ctx.db, {
    name: "Michael",
    email: "michael@example.com",
    username: "michael",
    password: "test-password-only-123",
  });
  await expect(
    provisionPasswordAccount(ctx.db, {
      name: "John",
      email: "first@example.com",
      username: "michael",
      password: "test-password-only-123",
    }),
  ).rejects.toThrow("already in use");
});
it("resets a member password and revokes previous sessions", async () => {
  const input = {
    name: "John",
    email: "first@example.com",
    username: "john",
    password: "test-password-only-123",
  };
  await provisionPasswordAccount(ctx.db, input);
  const [john] = await ctx.db
    .select()
    .from(user)
    .where(eq(user.email, input.email));
  await ctx.db
    .insert(session)
    .values({
      id: "old-session",
      token: "old-token",
      userId: john.id,
      createdAt: new Date(),
      updatedAt: new Date(),
      expiresAt: new Date(Date.now() + 3600000),
    });
  await provisionPasswordAccount(ctx.db, {
    ...input,
    password: "new-test-password-456",
  });
  expect(await ctx.db.select().from(session)).toHaveLength(0);
  const [credential] = await ctx.db
    .select()
    .from(account)
    .where(eq(account.userId, john.id));
  expect(
    await verifyPassword({
      hash: credential.password!,
      password: input.password,
    }),
  ).toBe(false);
});
