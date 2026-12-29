import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { findStaff } from "@/lib/staff";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({ authorization: { params: { prompt: "select_account" } } }),
  ],
  session: { strategy: "jwt", maxAge: 12 * 60 * 60 }, // one working day
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    // Google proves who someone is. This decides whether they are staff.
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return false;
      if (!profile?.email || profile.email_verified !== true) return false;
      try {
        return (await findStaff(profile.email)) !== null;
      } catch (error) {
        // Still refused, but do not blame the person when the Sheet is the problem.
        console.error(error);
        return "/login?error=StaffListUnavailable";
      }
    },
  },
});
