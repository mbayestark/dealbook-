import { useAuthActions } from "@convex-dev/auth/react";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import { useEffect } from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { api } from "../convex/_generated/api";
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
  const nav = [["/", "Aujourd’hui"], ["/pipeline", "Pipeline"], ["/biens", "Biens"], ["/contacts", "Contacts"], ["/parametres", "Paramètres"]] as const;
  return (
    <>
      <a href="#main" className="absolute -top-16 left-2 z-50 rounded-lg bg-white px-3 py-2 focus:top-2">Aller au contenu</a>
      <header className="sticky top-0 z-20 text-white" style={{ background: "var(--accent)" }}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 sm:px-6">
          <span className="py-3 text-lg font-bold tracking-wide">{me.workspace.name}</span>
          <nav aria-label="Navigation principale" className="order-3 -mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-3 pb-2 sm:order-none sm:mx-0 sm:w-auto sm:p-0">
            {nav.map(([to, label]) => (
              <NavLink key={to} to={to} end={to === "/"} className={({ isActive }) => `inline-flex min-h-11 items-center rounded-lg px-3 text-[15px] whitespace-nowrap ${isActive ? "bg-white/20 font-semibold" : "text-white/85 hover:bg-white/10"}`}>
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 py-2 text-sm">
            <span className="hidden text-white/85 sm:inline">{me.member.displayName}</span>
            <button className="min-h-11 rounded-lg px-3 text-white/90 hover:bg-white/10" onClick={() => void signOut()}>Déconnexion</button>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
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
