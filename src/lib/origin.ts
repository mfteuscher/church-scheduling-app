export function applicationOrigin() {
  const configured = process.env.BETTER_AUTH_URL;
  if (configured) return new URL(configured).origin;
  const productionDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.VERCEL_ENV === "production" && productionDomain) {
    return `https://${productionDomain}`;
  }
}
