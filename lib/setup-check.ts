import "server-only";

const REQUIRED = [
  "AUTH_SECRET", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET", "ADMIN_EMAILS",
  "GOOGLE_SERVICE_ACCOUNT_EMAIL", "GOOGLE_PRIVATE_KEY", "GOOGLE_SHEET_ID",
];

/** Names (never values) of settings that are still empty. */
export const missingSettings = () => REQUIRED.filter((name) => !process.env[name]?.trim());
