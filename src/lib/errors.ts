import { ConvexError } from "convex/values";

/** User-facing message for a failed mutation. Server rules throw ConvexError("message en français"). */
export function errorMessage(e: unknown): string {
  if (e instanceof ConvexError && typeof e.data === "string") return e.data;
  return "Une erreur est survenue. Réessayez.";
}
