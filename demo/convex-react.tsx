// Fake "convex/react" for the local design demo: queries read fixtures, mutations do nothing.
import { getFunctionName } from "convex/server";
import type { ReactNode } from "react";
import * as F from "./fixtures";

const table: Record<string, (args: any) => unknown> = {
  "workspace:me": () => (typeof location !== "undefined" && location.search.includes("chargement") ? { ...F.me, member: { ...F.me.member, tourDone: true } } : F.me),
  "workspace:members": () => F.members,
  "workspace:invites": () => F.invites,
  "categories:list": () => F.categories,
  "deals:list": () => F.deals,
  "deals:get": (a) => F.dealGet(a.id),
  "contacts:list": () => F.contacts,
  "contacts:search": (a) => F.contacts.filter((c) => c.name.toLowerCase().includes(String(a.q).toLowerCase())),
  "contacts:get": () => F.contactGet,
  "properties:list": () => F.properties,
  "properties:get": (a) => F.propertyGet(a.id),
  "properties:forDeal": () => F.forDeal,
  "documents:list": () => F.documents,
  "digest:mySettings": () => F.digest,
};

export function useQuery(fn: any, args?: any) {
  if (args === "skip") return undefined;
  // ?chargement=1 freezes pages in their loading state (to review skeletons). The shell still renders.
  if (typeof location !== "undefined" && location.search.includes("chargement") && getFunctionName(fn) !== "workspace:me") return undefined;
  const name = getFunctionName(fn);
  const f = table[name];
  if (!f) { console.warn("demo: no fixture for", name); return undefined; }
  return f(args ?? {});
}
export const useMutation = () => async () => undefined;
export const useAction = () => async () => ({ link: "https://dealbook.exemple/invitation?token=demo", emailStatus: "sent", status: "sent", to: "demo" });
// "?connexion=1" shows the sign-in screen instead of the app.
const signedOut = () => new URLSearchParams(location.search).has("connexion");
export const Authenticated = ({ children }: { children: ReactNode }) => (signedOut() ? null : <>{children}</>);
export const Unauthenticated = ({ children }: { children: ReactNode }) => (signedOut() ? <>{children}</> : null);
export const AuthLoading = (_: { children: ReactNode }) => null;
export class ConvexReactClient { constructor(_url: string) {} }
export const useConvexAuth = () => ({ isLoading: false, isAuthenticated: true });
