# Self-service deployment

**Status** — Proposed

## Outcome

A nontechnical organizer can use a README deploy button, authorize the hosting provider and its Git integration, provision an isolated database, and finish setup in the browser. They can then sign in and share their organization's booking link. Installation requires no local checkout, terminal, SQL, or manual copying of database credentials.

Hosting and database setup belong here. The [multi-presidency spec](../multi-presidency/spec.md) owns Org, Ward, Stake only and Stake wide modes and their permissions. The browser setup flow applies those rules consistently on either hosting provider.

## Vercel with Turso

Use Vercel's Deploy Button with the Turso Marketplace integration. Turso's integration supplies the same `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` the app already consumes. Verify the Turso integration ID and confirm in a clean deployment that the button can provision and connect the database during project creation. [Vercel Deploy Button integrations](https://vercel.com/docs/deploy-button/integrations), [Turso Marketplace integration](https://vercel.com/marketplace/tursocloud/database)

Keep the existing libSQL adapter and versioned Drizzle migrations. Provide a production initialization step that runs after Turso credentials become available and before the browser setup form can write. Test the ordering in the button flow. Run migrations against an explicit database target, serialize migration runs, and keep preview builds from migrating production. Existing installations retain their admin accounts and booking links.

## Cloudflare Workers with D1

The Deploy to Cloudflare button can provision a D1 database from a Wrangler binding in a public GitHub or GitLab repository. Configure deployment to apply versioned migrations against the binding before publishing the Worker. Verify a Next.js Workers build using a supported runtime path with the app's pinned dependencies. Compare Cloudflare's beta vinext path and its OpenNext adapter against the app's route handlers, auth, Node APIs and rendering behavior. [Cloudflare deploy buttons](https://developers.cloudflare.com/workers/platform/deploy-buttons/), [Next.js on Cloudflare Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/)

Add a D1-backed database implementation. The current libSQL code uses interactive read-and-write transactions for booking, rescheduling, invitations, handoffs and password changes. D1 supports atomic batches of prepared SQL statements and rejects explicit transaction control through its binding. Port each workflow's invariants using conditional SQL, constraints and atomic batches. If a prerequisite based on earlier reads has changed, the write must safely reject the change or abort the full batch. A batch of unchecked writes would allow stale decisions. Validate the Better Auth adapter and session lifecycle on both backends. [D1 SQL transaction behavior](https://developers.cloudflare.com/d1/sql-api/sql-statements/), [D1 batch API](https://developers.cloudflare.com/d1/worker-api/d1-database/)

## Swappable database backends

Select the database backend once at startup from explicit deployment configuration. Vercel uses Turso, Cloudflare Workers uses its D1 binding, and local development can keep the existing local libSQL database. Validate the configured backend and its required credentials or binding before serving writes. Keep provider-specific imports in their runtime entry points so the Workers build does not load the Node libSQL client.

Keep scheduling, access rules and input validation in shared services. Define storage operations around the app's atomic writes, such as booking a slot, rescheduling an interview, completing a roster handoff and claiming the installation. Each operation has the same inputs, outcomes and conflict semantics on both backends. Share schema definitions and SQL where the drivers support them, with separate migration runners. Turso can use interactive transactions. D1 can use guarded writes and atomic batches.

Begin with the existing booking and rescheduling paths. Extract their storage operations, implement both adapters, and run the same backend contract tests against real Turso and a remote D1 test database before porting the remaining write paths. Include overlapping requests, stale availability and rollbacks. Keep provider selection independent of the four deployment modes.

Backend selection supports provisioning a deployment on either database. Moving a live installation requires a separate verified migration of its data, credentials and links.

## Browser setup

1. After database initialization, show an installation screen to the authorized installer. Prove installer ownership using a provider-managed secret or an equivalent authenticated claim. A public first visitor must be unable to claim the deployment. Validate during clean-install testing that the provider flow can supply the claim and a strong auth signing secret without requiring a terminal.
2. Create the first administrator using the existing username/password model, choose a deployment mode, and enter the corresponding organization or unit name. Initialize the role grants according to the multi-presidency spec. Stake wide ward entry and organization enablement continue in deployment settings after setup.
3. Claim the deployment exactly once, atomically. Retries after an interrupted attempt must allow safe continuation without creating duplicate administrators or organizations. A deployed instance with existing data bypasses first-run setup. Keep installation and session secrets out of Git and logs. Bind auth to the production origin and show the resulting booking URL once setup is complete.

## Release and acceptance

- Ship Vercel with Turso first because it retains the current storage adapter. Run the README flow from a fresh provider project and database before publishing the button.
- Release the Cloudflare button after a fresh Workers installation creates and migrates D1 and passes the same login, invite, booking, cancellation and calendar workflows as Turso.
- On both providers, verify one successful booking for competing writes to the same slot, preservation of the original interview after a failed reschedule, and all-or-nothing roster handoffs. Re-running deployment or migrations must preserve data and links. Preview environments must have isolated data or no database write access.
- Walk through both README flows with someone who has no local development environment. Document only the dashboard steps they need, including Git account authorization and any required billing or plan choices. A successful provider build is followed by an authenticated browser setup and a working public booking page.

Switching an existing installation between Turso and D1 is outside this release.
