import "./load-env";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile, chmod, readFile } from "node:fs/promises";
import { eq, and } from "drizzle-orm";
import { getDb } from "../src/db";
import { user, account } from "../src/db/schema";
import { provisionPasswordAccount } from "../src/lib/password-accounts";
const email = (process.env.ADMIN_EMAILS || "")
  .split(",")[0]
  .trim()
  .toLowerCase();
if (!email) throw new Error("Set ADMIN_EMAILS first.");
const db = getDb();
const [existing] = await db.select().from(user).where(eq(user.email, email));
if (
  existing &&
  (
    await db
      .select()
      .from(account)
      .where(
        and(
          eq(account.userId, existing.id),
          eq(account.providerId, "credential"),
        ),
      )
  ).length
) {
  console.log(
    "Administrator password sign-in already exists; no password was changed.",
  );
  process.exit(0);
}
const username = process.env.ADMIN_USERNAME || email.split("@")[0];
const password = process.env.ADMIN_PASSWORD_FILE
  ? (await readFile(process.env.ADMIN_PASSWORD_FILE, "utf8")).trim()
  : randomBytes(24).toString("base64url");
await provisionPasswordAccount(db, {
  email,
  name: "Michael",
  username,
  password,
});
await mkdir(".vercel", { recursive: true });
const path = ".vercel/admin-login.txt";
await writeFile(
  path,
  `URL: ${process.env.BETTER_AUTH_URL}/sign-in\nUsername: ${username}\nPassword: ${password}\n\nChange this password from Account after signing in.\n`,
  { mode: 0o600 },
);
await chmod(path, 0o600);
console.log(
  "Administrator provisioned. Credentials saved to .vercel/admin-login.txt (private, gitignored).",
);
process.exit(0);
