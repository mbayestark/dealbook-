import { ConvexError } from "convex/values";
import { Password } from "@convex-dev/auth/providers/Password";
import { convexAuth } from "@convex-dev/auth/server";
import { createUserForSignup } from "./lib/workspace";

// Email + password, invitation only. Password reset by email arrives with the email phase (Resend);
// until then the admin can re-invite a person (Paramètres) after deleting their account.
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password({
      profile(params) {
        return { email: String(params.email ?? "").trim().toLowerCase() };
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
      return createUserForSignup(ctx as never, args.profile.email, Date.now());
    },
  },
});
