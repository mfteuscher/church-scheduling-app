import { createHash, timingSafeEqual } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import type { Database } from "@/db";
import { installation, members, user } from "@/db/schema";
import { administratorEmails } from "./access";
import { AppError } from "./errors";
import { passwordAccountInput, savePasswordAccount } from "./password-accounts";

function setupOptions() {
  const key = process.env.SETUP_KEY;
  const [email] = administratorEmails();
  return key && key.length >= 32 && email ? { key, email } : null;
}

type InstallationReader = Pick<Database, "select">;

async function hasInstallation(db: InstallationReader) {
  return Boolean(
    (await db.select({ id: installation.id }).from(installation).limit(1))
      .length ||
    (await db.select({ id: user.id }).from(user).limit(1)).length ||
    (await db.select({ id: members.id }).from(members).limit(1)).length,
  );
}

export async function installationOpen(db: InstallationReader) {
  return Boolean(setupOptions()) && !(await hasInstallation(db));
}

export async function claimInstallation(db: Database, input: unknown) {
  const options = setupOptions();
  if (!options) throw new AppError("Setup is unavailable.", 404);
  const request = z
    .object({
      setupKey: z.string().max(256),
      username: z.string(),
      name: z.string(),
      password: z.string(),
    })
    .parse(input);
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (!timingSafeEqual(digest(options.key), digest(request.setupKey))) {
    throw new AppError("The setup key is incorrect.", 403);
  }
  const data = passwordAccountInput.parse({ ...request, email: options.email });
  const passwordHash = await hashPassword(data.password);
  try {
    await db.transaction(async (tx) => {
      if (await hasInstallation(tx)) {
        throw new AppError(
          "Setup is already complete. Sign in with your administrator account.",
          409,
        );
      }
      await tx.insert(installation).values({ id: 1 });
      await savePasswordAccount(tx, data, passwordHash);
    });
  } catch (error) {
    if (
      error instanceof Error &&
      /SQLITE_BUSY/.test(String(error.cause || error.message))
    ) {
      throw new AppError(
        "Another setup request is in progress. Try again or sign in.",
        409,
      );
    }
    throw error;
  }
}
