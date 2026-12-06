import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fixture } from "./fixtures";
import { accessForEmail } from "../src/lib/access";
import { sameOrigin } from "../src/lib/http";
let ctx: Awaited<ReturnType<typeof fixture>>;
beforeEach(async () => {
  ctx = await fixture();
  vi.stubEnv("ADMIN_EMAILS", "Michael@example.com");
});
afterEach(async () => {
  await ctx.close();
  vi.unstubAllEnvs();
});
it("gives Michael a separate admin role with no bookable member identity", async () => {
  expect(await accessForEmail(ctx.db, "michael@example.com")).toEqual({
    role: "admin",
    memberId: null,
  });
  expect(await ctx.db.query.members.findMany()).toHaveLength(3);
});
it("maps a presidency login to its own schedule and rejects strangers", async () => {
  expect(await accessForEmail(ctx.db, "FIRST@EXAMPLE.COM")).toEqual({
    role: "presidency",
    memberId: "m1",
  });
  expect(await accessForEmail(ctx.db, "stranger@example.com")).toBeNull();
});
it("checks origin on mutations", () => {
  vi.stubEnv("BETTER_AUTH_URL", "https://quorum.example.com");
  expect(() =>
    sameOrigin(
      new Request("https://quorum.example.com/api/bookings", {
        headers: { origin: "https://evil.example.com" },
      }),
    ),
  ).toThrow("origin");
  expect(() =>
    sameOrigin(new Request("https://quorum.example.com/api/bookings")),
  ).toThrow("origin");
  expect(() =>
    sameOrigin(
      new Request("https://quorum.example.com/api/bookings", {
        headers: { origin: "https://quorum.example.com" },
      }),
    ),
  ).not.toThrow();
});
