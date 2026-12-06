# Issue tracker: Local Markdown

Issues and specs live as Markdown files in `.scratch/`.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`.
- Specs: `.scratch/<feature-slug>/spec.md`.
- Implementation tickets: `.scratch/<feature-slug>/issues/<NN>-<slug>.md`,
  numbered from `01`, one file per ticket.
- Record triage state in a `Status:` line near the top of each issue.
  Use the role strings in `triage-labels.md`.
- Append comments and conversation history under `## Comments`.

## Publishing and fetching

When a skill says to publish to the issue tracker, create the appropriate
spec or ticket file using these conventions.

When a skill says to fetch a ticket, read the referenced file.
The user will normally provide its path or issue number.

## Wayfinding operations

Used by `/wayfinder`:

- Map: `.scratch/<effort>/map.md`, with Notes, Decisions-so-far, and Fog sections.
- Child ticket: `.scratch/<effort>/issues/NN-<slug>.md`, numbered from `01`,
  with the question in the body.
- Type: a `Type:` line containing `research`, `prototype`, `grilling`, or `task`.
- Dependencies: a `Blocked by: NN, NN` line near the top.
  A ticket is unblocked when every listed ticket is resolved.
- Frontier: select the first open, unblocked, unclaimed ticket by number.
- Claim: set `Status: claimed` and save before working.
- Resolve: append an answer under `## Answer`, set `Status: resolved`,
  and append a gist and link to the map's Decisions-so-far section.

Wayfinding uses `claimed` and `resolved` as workflow statuses;
triage uses the roles in `triage-labels.md`.
