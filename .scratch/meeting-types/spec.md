# Meeting types

**Status** — Proposed

## Outcome

The person booking an interview can select a meeting type configured by their organization. Support both public self-booking and staff booking. An organization administrator controls which types are available and when they can be booked. This feature builds on the [multi-presidency spec](../multi-presidency/spec.md) and uses the same organization permissions and scheduling rules.

## Selection

- Make selection optional. Display **General meeting** as the default, with one click to select a specific type. Store General meeting as an interview with no assigned meeting type, so existing bookings work without backfill and can still be edited. Omit the picker when no other types are available.
- On general booking pages, show General meeting and enabled public types. Staff booking also shows staff-only types. A shared link to a specific public type preselects and pins it. If the type is unavailable, show that status and let the attendee explicitly open the general booking page.
- Filter eligible hosts and openings after type selection. Changing the type clears any selected host or time that is no longer eligible. The server repeats all checks on creation, rescheduling, reassignment and handoff. If an existing typed booking can no longer be moved under its current rules, preserve it and let staff explicitly choose a different type or cancel it.

## Administration

- Each type belongs to one organization and has a stable ID, name, enabled state, audience (public or staff-only), eligible leadership positions, and optional annual booking season. An administrator can create, rename, enable, disable and archive types. New types start disabled and staff-only until the administrator configures them. Type selection uses existing per-holder durations and availability.
- Store an optional type reference and booked display label on the interview. Archiving or renaming preserves historical labels, private links and calendar UIDs. Restrict type lookups to the current organization. Changing type settings never silently changes the time or host of an existing booking.
- A season is a recurring inclusive start and end month/day in the organization's time zone. Validate dates and support seasons crossing New Year. A slot must fit inside the season and the normal 60-day booking window. Attendees can book ahead for dates in the season. Hide seasonal types from the general public picker when their season has no overlap with the booking window. Staff can see unavailable types and their next scheduled season.
- Keep calendar exports neutral. Show the selected type on private confirmations and to authorized staff for that org. A public type name is visible as a booking option, while the association with an individual stays private. Type names are short scheduling labels. Keep interview questions, financial details, worthiness information and outcomes out of the app.

## Suggested templates

Templates are administrator opt-ins. Each restricts scheduling to the applicable organization and positions. Church leaders still decide who is authorized to conduct the interview.

| Type | Organization and scheduling defaults |
| --- | --- |
| Temple Recommend Renewal | Bishopric, Branch Presidency and Stake Presidency. Default to the presiding position. For a bishopric or stake presidency, an administrator may add counselors who have been assigned to conduct renewals. Branch defaults to Branch President. Label stake and ward bookings so members can distinguish the two steps where applicable. [General Handbook §§26.3.1–26.3.2](https://www.churchofjesuschrist.org/study/manual/general-handbook/26-temple-recommends?lang=eng), [§31.2.2](https://www.churchofjesuschrist.org/study/manual/general-handbook/31?lang=eng) |
| Temple Recommend Interview for Living Ordinances | Staff-only starting template for the Bishopric, Branch Presidency and Stake Presidency. Default to the presiding position. Staff confirm the exact ordinance and appropriate interviewer outside the scheduling app because the requirements vary. [General Handbook §26.3.3](https://www.churchofjesuschrist.org/study/manual/general-handbook/26-temple-recommends?lang=eng), [§31.2.2](https://www.churchofjesuschrist.org/study/manual/general-handbook/31?lang=eng) |
| Tithing Declaration | Start with a Bishopric template, Bishop only. Default to September 1 through December 15 inclusive, with dates configurable by the administrator for local scheduling. The Church describes counselor participation as an urgent exception authorized by the stake president. Handle exceptions through staff coordination. [General Handbook §34.3.1.2](https://www.churchofjesuschrist.org/study/manual/general-handbook/34-finances-and-audits?lang=eng), [Conduct Tithing Declaration](https://www.churchofjesuschrist.org/tools/help/conduct-tithing-declaration?lang=eng), [Identifying and Recording Tithing Status](https://www.churchofjesuschrist.org/tools/help/identifying-and-recording-tithing-status?lang=eng) |
| Ministering Interview | Elders Quorum and Ward Relief Society. Presidency members can host. One booking contact can reserve time for both companions. The Handbook calls for these interviews at least quarterly. The app provides scheduling, with reporting handled in LCR. [General Handbook §21.3](https://www.churchofjesuschrist.org/study/manual/general-handbook/21-ministering?lang=eng) |
| Individual Member Meeting | Elders Quorum and Ward Relief Society. Default to the president for the annual individual meeting. [General Handbook §8.3.3.2](https://www.churchofjesuschrist.org/study/manual/general-handbook/8-elders-quorum?lang=eng), [§9.3.2.2](https://www.churchofjesuschrist.org/study/manual/general-handbook/9-relief-society?lang=eng) |
| Leadership Check-in | Stake Presidency, Bishopric and Stake Relief Society. Start staff-only so schedulers can select the right host for the leadership relationship. [General Handbook §31.3.3](https://www.churchofjesuschrist.org/study/manual/general-handbook/31?lang=eng), [§§9.3.2.2, 9.5](https://www.churchofjesuschrist.org/study/manual/general-handbook/9-relief-society?lang=eng) |

## Acceptance criteria

- An attendee can book without selecting a specific type. Legacy bookings display and reschedule normally. A public user cannot select a staff-only, disabled or other organization's type by submitting its ID.
- With the default declaration season, a September 1 or December 15 opening is bookable for Tithing Declaration when inside the normal booking window. August 31 and December 16 are unavailable for that type in the organization's time zone. A counselor's general opening is unavailable for the Bishop-only template.
- A disabled type cannot be used for new bookings or reschedules. Its existing interviews remain viewable and cancelable. A renamed or archived type retains the booked label in history.
- Concurrent settings changes and booking attempts cannot create a booking with an ineligible host or outside the enabled season. A handoff cannot adopt a typed interview into an ineligible position. Private calendar exports omit the type label.
