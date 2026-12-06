# Elders Quorum scheduling

A Next.js application for one three-member presidency. Attendees book without an account; presidency members and a separate administrator sign in with a username and password. Google sign-in is optional.

Production URL: **https://142eldersquoruminterviews.vercel.app**. Vercel project: `mfteuschers-projects/church-scheduling-app`. Turso database: `church-scheduling-app`.

## Stack

- Next.js App Router, React, and TypeScript on Vercel.
- Turso SQLite/libSQL, with Drizzle for queries and versioned migrations.
- Better Auth with username/password sign-in, optional Google sign-in, and server-side access checks.
- shadcn/ui initialized with **`--base ui-sdk`** (`ui-sdk-nova`).
- Geist for interface text and Libre Baskerville for serif headings. The latter is a classic alternative to the Church's McKay serif; no proprietary Church fonts or official branding assets are bundled.

## Configure and run locally

Requires Node.js 24+ and npm. Install the locked dependencies:

```bash
npm ci
cp .env.example .env.local
```

Fill in `.env.local`:

| Setting                                     | Purpose                                                                             |
| ------------------------------------------- | ----------------------------------------------------------------------------------- |
| `TURSO_DATABASE_URL`                        | `file:.data/local.db` locally, or a remote `libsql://…` URL                         |
| `TURSO_AUTH_TOKEN`                          | Required for the remote Turso database; empty for a local file                      |
| `BETTER_AUTH_URL`                           | Exact application origin, initially `http://localhost:3000`                         |
| `BETTER_AUTH_SECRET`                        | A random secret, generated with `openssl rand -base64 32`                           |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth web application credentials                                            |
| `ADMIN_EMAILS`                              | Michael's approved account email; comma-separated if more administrators are needed |
| `PRESIDENCY_MEMBERS`                        | JSON array with exactly three members, each with `name`, `email`, and `title`       |
| `CHURCH_LOCATION`                           | The meetinghouse name/address displayed in booking and calendar events              |

Keep admin emails separate from presidency emails. Admins can manage all interviews, schedules, and the roster, but are never offered as interview hosts. Presidency members can manage all interviews and schedules, while landing on their personal interviews. Only admins can edit names, callings, and approved emails in the roster.

**Optional Google sign-in:** Create a Google OAuth **Web application** client. Add `http://localhost:3000` as an authorized JavaScript origin and `http://localhost:3000/api/auth/callback/google` as an authorized redirect URI. If the Google consent app is in testing, add the admin and presidency accounts as test users.

Initialize the database, then start the app:

```bash
npm run db:migrate
npm run auth:provision-admin
npm run dev
```

The admin provisioning command creates an approved administrator with a generated password, saved in `.vercel/admin-login.txt` with private file permissions. It never prints the password and does not reset an existing administrator password. Sign in at `/sign-in`, change the generated password from **Account**, then open **Presidency** to invite people to the fixed President, 1st Counselor, and 2nd Counselor positions. Enter the recipient email and copy the invitation link. They create their own account and complete availability and interview-adoption onboarding; Google credentials are not required. **Set password sign-in** is available to reset an existing holder’s credentials if needed. Resets sign out the member's existing sessions.

Alternatively, `npm run db:seed` initializes the three members from `PRESIDENCY_MEMBERS`, with **no published availability**. It does not overwrite existing members or schedules. Publishing weekly hours is a separate step from configuring members.

Without database configuration, the public screen shows no openings. Auth requires the database, `BETTER_AUTH_URL`, and `BETTER_AUTH_SECRET`. Google is offered only when both Google credentials are configured. Public account sign-up is disabled; accounts are provisioned by an administrator. There is no production demo login or auth bypass.

## Deploy to Vercel

1. Create or import this Next.js project in Vercel. Use the default Next.js build command, `npm run build`.
2. Connect a remote **Turso libSQL database**. This implementation uses the documented Drizzle `@libsql/client` integration, not the separate newer Turso serverless driver. Never use a local SQLite file on Vercel.
3. Set the variables from `.env.example` in Vercel. Use a production secret, remote database URL/token, and the exact deployed origin for `BETTER_AUTH_URL`.
4. Optionally configure Google OAuth with the deployed origin and `https://<your-domain>/api/auth/callback/google`. Username/password sign-in works without it.
5. Link the local Vercel project and pull the intended environment before running remote migrations and seed. Verify the database URL targets the intended environment. Run `npm run db:migrate` followed by `npm run auth:provision-admin` once for initial setup; run migrations on subsequent schema changes.
6. Deploy, sign in as the admin, add the three members, configure their password logins, and publish availability. Share the public booking URL.

Use a separate database and OAuth configuration for previews when testing changes. Preview deployments must not mutate production bookings. Migrations are explicit and never run during a web request or automatically during every build.

## Scheduling behavior

- Each member has weekly availability, whole-date days off, and one interview duration (10–180 minutes, default 10).
- Slots run back-to-back from each availability period's start and must fit in the period.
- Bookings open up to 60 days ahead and close at their start time, evaluated in `America/Denver`.
- Attendees may choose a member; the default is any available member.
- Automatic assignment first selects eligible members with at least one confirmed interview that day, then the least booked among them. Fixed roster order breaks ties. If none have interviews, fixed order chooses among available members.
- Changing availability preserves existing interviews and flags conflicts. Changing duration preserves existing start/end times.
- Public edits stop at the interview start. Presidency and admin accounts can still rename or cancel past interviews. Reschedules always use a currently available future opening.
- A failed reschedule keeps the original interview. Canceled bookings release the opening.

Writes use database transactions. SQL triggers reject overlapping confirmed interviews for a member, including direct writes and differing interview lengths. Keep the custom overlap-guard migration when generating future migrations; `drizzle-kit push` alone does not install these guards.

## Invitations and replacements

An administrator creates a private invite to one of the three fixed positions. Invites expire after seven days, can be revoked, and are superseded when a new invite is created for the same position. Only the token hash is stored. Recipients with an existing account must sign in to it; an invite cannot reset their password. Newly created accounts have no presidency access until onboarding is complete. They can resume onboarding by signing in and opening the dashboard.

Onboarding saves the incoming holder's own weekly schedule, days off, and duration. They explicitly select which future interviews to adopt. Completing onboarding activates the assignment, releases the outgoing holder, revokes outgoing sessions, transfers selected interviews, and cancels the rest in a transaction. A changed interview list requires another review. Existing active holders moving positions keep their own interviews, and overlapping adoptions are rejected.

Adopted interviews keep their booked times and private edit links. They are approved one-off commitments even outside regular availability. Past interviews retain the original host and position labels. No outgoing schedule is silently inherited.

Canceled interviews produce informational notes for current presidency members to text each attendee, with a **Marked as texted** action. No texts are sent automatically, and these cancellations do not create admin conflict flags. Administrators can still see canceled interviews in history.

## Private links and calendars

The confirmation page provides a private edit link and an `.ics` download. Anyone possessing the link can rename, reschedule, or cancel its interview. The database stores a SHA-256 hash of the random 256-bit token. A reschedule preserves the link; a canceled interview cannot be reopened through it.

The event includes the edit link, UTC start/end times, meetinghouse location, and a stable event UID. Downloads are not a synchronized calendar subscription: attendees must update/remove the old event after changes. No emails, texts, or reminders are sent. An attendee who loses their link must contact the presidency; there is no public search by name.

Private pages and API responses are marked noindex/no-store as appropriate and use a no-referrer policy. Public availability excludes attendee names and presidency email addresses. Auth and staff mutations validate authorization on the server. Browser mutations require a matching Origin header.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

To use an existing Chromium installation:

```bash
PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium npm run test:e2e
```

Browser tests start the production build on port 4100 with a disposable database and synthetic signed sessions. They do not require or use your real Turso database or Google credentials. The test launcher owns server shutdown and removes the database afterward. Remote Turso connectivity and username login must also be checked after deployment. If Google is enabled later, check that OAuth flow separately.

Unit/integration tests cover assignment, concurrent writes, overlap guards, cancellation, rollback, duration changes, date exceptions, time-zone behavior, calendar generation, and access roles. Browser tests cover booking through cancellation, dashboard access, admin roster/password management, username login/password changes without Google, and mobile layout.

The agreed requirements are in [.scratch/interview-scheduling/spec.md](.scratch/interview-scheduling/spec.md); domain vocabulary is in [GLOSSARY.md](GLOSSARY.md).

## References

- [Drizzle and Turso](https://orm.drizzle.team/docs/get-started/turso-new)
- [Better Auth Next.js integration](https://better-auth.com/docs/integrations/next)
- [Better Auth Google setup](https://better-auth.com/docs/authentication/google)
- [Church typography guide](https://guide.churchofjesuschrist.org/4-2-4-typography?lang=eng)
