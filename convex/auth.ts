import { ConvexError } from "convex/values";
import { Password } from "@convex-dev/auth/providers/Password";
import { convexAuth } from "@convex-dev/auth/server";
import { createUserForSignup } from "./lib/workspace";

// Email + password, invitation only. Invitations are emailed with a personal link (convex/invites.ts).
// Password reset by email is not built yet.
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password({
      profile(params) {
        // inviteToken travels to createOrUpdateUser below; it is checked there and never stored on the user.
        return { email: String(params.email ?? "").trim().toLowerCase(), inviteToken: typeof params.inviteToken === "string" ? params.inviteToken : undefined } as never;
      },
      validatePasswordRequirements(password: string) {
        if (password.length < 10) throw new ConvexError("Le mot de passe doit contenir au moins 10 caractères");
      },
    }),
  ],
  callbacks: {
    async createOrUpdateUser(ctx, args) {
      if (args.existingUserId) return args.existingUserId;
      // The callback receives a generic ctx; our helper uses the app's typed one.
      const token = typeof args.profile.inviteToken === "string" ? args.profile.inviteToken : undefined;
      return createUserForSignup(ctx as never, args.profile.email, Date.now(), token);
    },
  },
});
