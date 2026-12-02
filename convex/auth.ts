import { ConvexError } from "convex/values";
import { Email } from "@convex-dev/auth/providers/Email";
import { Password } from "@convex-dev/auth/providers/Password";
import { convexAuth } from "@convex-dev/auth/server";
import { createUserForSignup } from "./lib/workspace";
import { resetCodeEmail, sendEmail } from "./lib/email";

/** 8-digit code for "Mot de passe oublié", valid 15 minutes, one use. Failed attempts are rate-limited by Convex Auth. */
export function generateResetCode(): string {
  const n = new Uint32Array(1);
  crypto.getRandomValues(n);
  return String(n[0] % 100_000_000).padStart(8, "0");
}

const PasswordReset = Email({
  id: "password-reset",
  maxAge: 15 * 60,
  generateVerificationToken: async () => generateResetCode(),
  async sendVerificationRequest({ identifier, token }) {
    const r = await sendEmail({ to: identifier, ...resetCodeEmail({ code: token, accent: "#0f766e" }) });
    if (r.status !== "sent") throw new ConvexError("L’e-mail n’a pas pu être envoyé. Réessayez dans quelques minutes.");
  },
});

// Email + password, invitation only. Invitations are emailed with a personal link (convex/invites.ts).
// Forgotten password: an 8-digit code by email, then a new password (flows "reset" and "reset-verification").
export const { auth, signIn, signOut, store, isAuthenticated } = convexAuth({
  providers: [
    Password({
      reset: PasswordReset,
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
