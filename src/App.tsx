import { useAuthActions } from "@convex-dev/auth/react";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { api } from "../convex/_generated/api";
import { Icon } from "./components/icons";
import { Tour } from "./components/Tour";
import { ContactPage, ContactsPage } from "./pages/ContactsPage";
import { DealPage } from "./pages/DealPage";
import { PipelinePage } from "./pages/PipelinePage";
import { PropertiesPage } from "./pages/PropertiesPage";
import { PropertyPage } from "./pages/PropertyPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SignInPage } from "./pages/SignInPage";
import { TodayPage } from "./pages/TodayPage";

export function App() {
  return (
    <>
      <AuthLoading><p className="p-8 text-muted">Chargement…</p></AuthLoading>
      <Unauthenticated><SignInPage /></Unauthenticated>
      <Authenticated><Workspace /></Authenticated>
    </>
  );
}

function Workspace() {
  const me = useQuery(api.workspace.me);
  const { signOut } = useAuthActions();
  const location = useLocation();
  // Guided tour: once per person on first login; "?visite=1" (Paramètres) replays it.
  const [tourOpen, setTourOpen] = useState(false);
  const tourDone = me && "workspace" in me && me.member ? me.member.tourDone : true;
  useEffect(() => { if (!tourDone) setTourOpen(true); }, [tourDone]);
  useEffect(() => { if (new URLSearchParams(location.search).get("visite") === "1") setTourOpen(true); }, [location.search]);
  useEffect(() => {
    if (me && "workspace" in me && me.workspace) {
      document.documentElement.style.setProperty("--accent", me.workspace.accentColor);
      document.title = me.workspace.name;
    }
  }, [me]);
  if (me === undefined) return <p className="p-8 text-muted">Chargement…</p>;
  if (!me || !me.member || !("workspace" in me) || !me.workspace) {
    return (
      <main className="mx-auto max-w-lg p-8">
        <p>Ce compte n’est rattaché à aucun espace de travail.</p>
        <button className="btn mt-4" onClick={() => void signOut()}>Se déconnecter</button>
      </main>
    );
  }
  const nav = [["/", "Aujourd’hui", "today"], ["/pipeline", "Pipeline", "pipeline"], ["/biens", "Biens", "building"], ["/contacts", "Contacts", "users"], ["/parametres", "Paramètres", "settings"]] as const;
  const initials = me.member.displayName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  return (
    <>
      <a href="#main" className="absolute -top-16 left-2 z-50 rounded-lg bg-white px-3 py-2 focus:top-2">Aller au contenu</a>
      <header className="sticky top-0 z-30 text-white shadow-sm" style={{ background: "var(--accent)" }}>
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6">
          <span className="text-lg font-bold tracking-wide">{me.workspace.name}</span>
          <nav aria-label="Navigation principale" className="hidden h-full items-center gap-1 md:flex">
            {nav.map(([to, label, icon]) => (
              <NavLink key={to} to={to} end={to === "/"} data-tour={`nav-${tourKey(to)}`} className={({ isActive }) => `inline-flex h-10 items-center gap-2 rounded-lg px-3 text-[15px] ${isActive ? "bg-white/20 font-semibold" : "text-white/85 hover:bg-white/10"}`}>
                <Icon name={icon} className="size-[18px]" />{label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 text-sm">
            <span aria-hidden="true" className="grid size-8 place-items-center rounded-full bg-white/20 text-xs font-bold">{initials}</span>
            <span className="hidden text-white/90 lg:inline">{me.member.displayName}</span>
            <button className="inline-flex size-11 items-center justify-center rounded-lg text-white/90 hover:bg-white/10" onClick={() => void signOut()} aria-label="Se déconnecter" title="Se déconnecter"><Icon name="logout" /></button>
          </div>
        </div>
      </header>
      {/* Phone: bottom tab bar */}
      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <ul className="grid grid-cols-5">
          {nav.map(([to, label, icon]) => (
            <li key={to}>
              <NavLink to={to} end={to === "/"} data-tour={`nav-${tourKey(to)}`} className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${isActive ? "" : "text-muted"}`} style={({ isActive }) => (isActive ? { color: "var(--accent)" } : undefined)}>
                <Icon name={icon} className="size-6" />{label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Tour open={tourOpen} onClose={() => setTourOpen(false)} staleDays={me.workspace.staleDays} />
      <main id="main" className="mx-auto max-w-6xl px-4 pt-5 pb-28 sm:px-6 md:pb-10">
        <Routes>
          <Route path="/" element={<TodayPage />} />
          <Route path="/pipeline" element={<PipelinePage />} />
          <Route path="/affaires/:id" element={<DealPage />} />
          <Route path="/biens" element={<PropertiesPage />} />
          <Route path="/biens/:id" element={<PropertyPage />} />
          <Route path="/contacts" element={<ContactsPage />} />
          <Route path="/contacts/:id" element={<ContactPage />} />
          <Route path="/parametres" element={<SettingsPage />} />
          <Route path="/invitation" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </>
  );
}

const tourKey = (to: string) => ({ "/": "today", "/pipeline": "pipeline", "/biens": "biens", "/contacts": "contacts", "/parametres": "settings" })[to] ?? to;
