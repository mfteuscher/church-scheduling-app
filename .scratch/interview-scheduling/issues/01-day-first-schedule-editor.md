# Day-first schedule editor

Status: resolved

## Question and verdict

How should position holders select a weekday and edit several time ranges within that day?

Michael selected **B — Grouped week**: a weekly list with expandable day rows, summaries for collapsed days, and editable time ranges inside the selected day.

## Primary source

- Prototype branch: `prototype/schedule-day-ranges`
- Three variants on the existing dashboard route: `/dashboard?variant=a`, `b`, or `c`.
- Prototype runner on that branch: `npm run prototype:schedule`.
- Disposable login: `preview` / `schedule-prototype-only`.
- Captures: `artifacts/schedule-prototypes/`.
- Prototype state: seven weekdays, each containing its own array of start/end ranges. All edits are in memory; the prototype performs no schedule writes.

## Implementation

- Apply B to the shared ScheduleEditor used in the dashboard and onboarding.
- Each day is selectable/expandable and supports adding, editing, or removing several time ranges.
- Keep collapsed-day summaries, interview duration, date exceptions, and server-side overlap validation.
- Preserve the existing schedule payload and persistence behavior.
- Remove the prototype switcher, alternative renderers, runner, and route gate from the working implementation after archiving them.
- Verify desktop and mobile behavior and provide screenshots.

## Answer

Implemented B in the shared dashboard and onboarding schedule editor. Days retain their own ranges, with collapsed summaries, add/remove controls, and validation that expands the day needing correction. Date exceptions and the existing persistence payload are preserved.

Validation: 37 unit/integration tests, eight browser tests, lint, and production build passed. Desktop and mobile screenshots live in `artifacts/schedule-editor/`. The prototype alternatives remain archived on `prototype/schedule-day-ranges`; generated AGENTS.md guidance is preserved.
