import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import type { Database } from "@/db";
import { account, session, user } from "@/db/schema";
import { accessForEmail } from "./access";
import { AppError } from "./errors";
export const passwordAccountInput = z.object({
  email: z.email().transform((e) => e.toLowerCase()),
  name: z.string().trim().min(1).max(80),
  username: z
    .string()
    .trim()
    .min(3)
    .max(30)
    .regex(/^[a-zA-Z0-9_.]+$/, "Use letters, numbers, underscores, or periods.")
    .transform((s) => s.toLowerCase()),
  password: z.string().min(12, "Use at least 12 characters.").max(128),
});
// Only call from an authenticated admin operation or the local provisioning script.
export async function provisionPasswordAccount(db: Database, input: unknown) {
  const data = passwordAccountInput.parse(input);
  if (!(await accessForEmail(db, data.email)))
    throw new AppError(
      "Configure an approved administrator or presidency email first.",
      403,
    );
  const passwordHash = await hashPassword(data.password);
  await db.transaction((tx) => savePasswordAccount(tx, data, passwordHash));
  return { username: data.username };
}

export async function savePasswordAccount(
  tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
  data: Pick<
    z.infer<typeof passwordAccountInput>,
    "email" | "name" | "username"
  >,
  passwordHash: string,
) {
  const [existing] = await tx
    .select()
    .from(user)
    .where(eq(user.email, data.email));
  const [taken] = await tx
    .select()
    .from(user)
    .where(eq(user.username, data.username));
  if (taken && taken.id !== existing?.id)
    throw new AppError("That username is already in use.", 409);
  const id = existing?.id || randomUUID(),
    now = new Date();
  if (existing)
    await tx
      .update(user)
      .set({
        username: data.username,
        displayUsername: data.username,
        emailVerified: true,
        updatedAt: now,
      })
      .where(eq(user.id, id));
  else
    await tx.insert(user).values({
      id,
      name: data.name,
      email: data.email,
      username: data.username,
      displayUsername: data.username,
      emailVerified: true,
      createdAt: now,
      updatedAt: now,
    });
  const [credential] = await tx
    .select()
    .from(account)
    .where(and(eq(account.userId, id), eq(account.providerId, "credential")));
  if (credential)
    await tx
      .update(account)
      .set({ password: passwordHash, updatedAt: now })
      .where(eq(account.id, credential.id));
  else
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: id,
      userId: id,
      providerId: "credential",
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  await tx.delete(session).where(eq(session.userId, id));
}
