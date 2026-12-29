import "server-only";
import type { StaffUser } from "./staff";

/**
 * No sign-in, sample data only. Needs DISABLE_SIGN_IN=true AND `npm run dev`.
 * A production build ignores it, so it cannot open the live site by accident.
 * It never touches the real Sheet: without sign-in, anyone on the same Wi-Fi
 * can open the app.
 */
export const demoMode = () =>
  process.env.NODE_ENV === "development" && process.env.DISABLE_SIGN_IN === "true";

export const DEMO_USER: StaffUser = { email: "demo@example.com", name: "Demo admin", role: "admin" };
