# Elders Quorum interview scheduling

Let members book interviews online. The presidency sets available times and manages bookings from a private dashboard.

## Set up your scheduling site

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmfteuscher%2Fchurch-scheduling-app&integration-ids=oac_axiehHAX1Zn7QiwRSzDD2j7J&products=%255B%257B%2522type%2522%253A%2522integration%2522%252C%2522protocol%2522%253A%2522storage%2522%252C%2522productSlug%2522%253A%2522database%2522%252C%2522integrationSlug%2522%253A%2522tursocloud%2522%257D%255D&env=ADMIN_EMAILS%2CCHURCH_LOCATION%2CSETUP_KEY%2CBETTER_AUTH_SECRET)

1. **Create your project.** Sign in to Vercel, choose a Vercel account or team, and authorize GitHub when prompted so Vercel can create your copy. The button requires a public source repository. If this repository is private and you have access, use **Add New → Project** in Vercel to import it.
2. **Create a new Turso database** for your project. If you imported the project, do this under **Storage** in Vercel. Choose a region and review the plan and billing terms before confirming. Turso offers a free plan and connects the database to Vercel automatically. [Turso Marketplace](https://vercel.com/marketplace/tursocloud/database)
3. **Fill in the setup fields.** If you imported the project, add these under **Settings → Environment Variables** for Production and deploy again. Keep **Automatically expose System Environment Variables** enabled.

   | Field                | What to enter                                                                                                        |
   | -------------------- | -------------------------------------------------------------------------------------------------------------------- |
   | `ADMIN_EMAILS`       | Your administrator email address                                                                                     |
   | `CHURCH_LOCATION`    | The meetinghouse name or address                                                                                     |
   | `SETUP_KEY`          | Generate a key with [Vercel’s secret generator](https://generate-secret.vercel.app/32) and save it for the next step |
   | `BETTER_AUTH_SECRET` | Open the [secret generator](https://generate-secret.vercel.app/32) again for a separate value                        |

4. **Finish in your browser.** In Vercel, open your project's production domain and add `/setup` to the address. Paste your setup key and create your administrator username and password. Save the booking link shown after setup. Sign in, invite your presidency from **Presidency**, and share the link once they’ve added their available times.
