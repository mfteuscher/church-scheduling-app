# Elders Quorum interview scheduling

Status: Design approved; implementation authorized, including the UI and administrator requirements below.

## Confirmed scope

- One Elders Quorum presidency with three presidency members.
- Interviews are in person at the church, with one attendee and one presidency member.
- Different presidency members may conduct interviews concurrently.
- Public booking requires no account and only first and last name.
- Default member selection is any available member; attendees may choose a specific member.
- Automatic assignment considers only members available for the complete interview.
  Prefer those with at least one active interview that church-local day, then choose
  the fewest interviews among that group. If all available members have zero,
  any of them is eligible. A fixed presidency-member order breaks ties.
- Each presidency member has a recurring weekly availability schedule and can
  block individual dates for conflicts. The editor groups the week into expandable
  day rows, each with its own array of time ranges and a collapsed summary.
- Default interview duration is ten minutes, with a longer-duration override
  controlled by the presidency. Attendee-selected duration is a possible future feature.
- Each member has one interview-duration setting applying across their schedule.
  Duration changes affect new bookings; existing interviews retain their start and end times.
- Offered openings run back-to-back from the start of each availability period,
  fit fully inside that period, and must not overlap an existing interview or exception.
- Booking is allowed until the interview start time, up to 60 days ahead.
- Members sign in with administrator-provisioned usernames and passwords. Google sign-in remains an optional additional method. Account access is restricted to approved member and administrator emails; public registration is disabled.
- Michael has a separate administrator role, approved by email, with management
  access for debugging. Administrators are not presidency members and are not bookable.
- Administrators can edit the presidency roster; presidency members cannot.
- Members initially see their own interviews and can view and manage all members'
  interviews and availability.
- Confirmation provides an add-to-calendar link and a private edit-reservation link.
- The calendar event includes the private edit-reservation link.
- Calendar support is a downloadable event, without Google Calendar account
  connections or synchronization for launch.
- Anyone possessing the private edit link can change the name, reschedule, or cancel.
  Attendees who lose their link contact the presidency; there is no public name lookup.
- Attendees can cancel or reschedule until the interview starts, including choosing
  a different presidency member. After the start, only the presidency can change it.
- A failed reschedule preserves the original interview.
- The private edit link remains valid after rescheduling.
- Downloaded calendar events do not synchronize with later edits. Offer a fresh
  download after rescheduling and tell attendees to update or remove the old event.
- Availability changes close affected openings to further bookings but preserve
  existing interviews and flag conflicts for the assigned presidency member to resolve.
- The church is in Utah. Scheduling uses the church's local time zone,
  `America/Denver`, including daylight-saving changes.
- No email or SMS notifications in the initial scope; no contact information is required.
- Hosting: Vercel.

## Technology

- Hosting: Vercel (confirmed).
- UI: shadcn with the `ui-sdk` base (`ui-sdk-nova`).
- Fonts: Geist sans-serif and Libre Baskerville as a classic alternative to McKay.
- Database access and migrations: Drizzle (confirmed).
- Application: Next.js with TypeScript, with server-side booking logic
  in the same application.
- Persistence: Turso-hosted SQLite/libSQL.
- Authentication: Better Auth with the username plugin and password credentials, optional Google sign-in, restricted to the
  three approved presidency-member email addresses plus separate administrator emails.
- Drizzle's documented Turso integration uses `@libsql/client`; Better Auth's
  Drizzle adapter supports the SQLite provider. Pin compatible package versions
  during implementation rather than assuming documentation examples use identical versions.

## Implementation requirements

- Prevent overlapping interviews for the same member, including concurrent requests
  and interviews with different durations. Revalidate availability and save atomically
  in the database; checking the displayed openings alone is insufficient.
- Rescheduling must claim the replacement time and release the original atomically.
- Private edit links must be unguessable and grant access only to their own interview.
- Protect every presidency operation on the server, including shared management actions.
- Public availability must not expose attendee names or other private booking details.
- Apply booking-window, availability, duration, and assignment rules on the server.
- Store interview instants unambiguously and evaluate weekly schedules and interview
  counts in the church's time zone.

## Deferred features

- Attendee-selected duration.
- Google Calendar synchronization or connected-calendar conflict checking.
- Email/SMS confirmations and reminders.
- Multiple quorums, locations, and remote interviews.

## Requested follow-up: presidency transitions

The application supports these presidency transition requirements:

- Positions are fixed: President, 1st Counselor, and 2nd Counselor.
- People serving in those positions can change infrequently.
- Generate an invitation link to share with an incoming presidency member.
- New presidency members complete onboarding to establish their account and availability.
- When replacing a member, onboarding includes appointment inheritance where applicable.
- Preserve the distinction between positions and people; replacing a person must not relabel historical interviews.

- Invitations are single-use, revocable, expire after seven days, and target a fixed position and recipient email.
- Replacements take effect only after onboarding is complete. The outgoing holder retains access until that point.
- Incoming holders create their own credentials or sign in to an existing account, then save their availability and select interviews to adopt. If no upcoming interviews require adoption, saving availability completes onboarding immediately; returning to an already-saved draft also completes automatically when the list is empty. The server rechecks the list atomically before activating the incoming holder.
- Selected interviews transfer at the same booked times, including times outside regular hours. These are approved one-off exceptions, not availability conflicts.
- Unselected future interviews are canceled automatically. Current presidency members receive an informational note listing the people to text, and can mark each as texted. These cancellations are not admin conflict flags.
- No automatic texts or emails are sent. Existing attendee private links remain valid and show cancellations or the new host.
- Past interviews retain their original host and position labels.
- The handoff is atomic, revokes outgoing sessions, and requires re-review if the appointment list has changed.

## Validation priorities

- Simultaneous bookings cannot overlap for one member; different members can meet concurrently.
- Consolidation-first assignment, fewest-interviews selection within the occupied group,
  fixed-order ties, and specific-member selection.
- Weekly availability, date exceptions, ten-minute defaults, longer durations,
  duration changes with existing bookings, and the 60-day booking window.
- Utah daylight-saving transitions and church-local day boundaries.
- Reschedule rollback, private-link permissions, start-time cutoffs, and conflict flags.
- Google sign-in allowlist and authorization for all presidency operations.
- Calendar export includes the edit link and correct times.

## Sources checked

- [Drizzle and Turso](https://orm.drizzle.team/docs/get-started/turso-new)
- [Better Auth Drizzle adapter](https://better-auth.com/docs/adapters/drizzle)
- [Turso TypeScript client reference](https://docs.turso.tech/sdk/ts/reference)

## Deployment configuration

Production is hosted at `https://142eldersquoruminterviews.vercel.app`, with Turso configured. Google OAuth credentials are optional; username/password sign-in works without them.
The administrator configures the three members and their logins in the dashboard, then publishes availability. No placeholder members or availability are published automatically.
