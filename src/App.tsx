import { Splash } from "./components/Loading";
import { useAuthActions } from "@convex-dev/auth/react";
import { Authenticated, AuthLoading, Unauthenticated, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { formatLongDay, isoWeek } from "../shared/format";
import { actionBucket } from "../shared/rules";
import { NewDealDialog } from "./components/DealDialogs";
import { todayKey } from "./lib/dates";
import { useAutoUpdate } from "./lib/autoUpdate";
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
  useAutoUpdate();
  return (
    <>
      <AuthLoading><Splash /></AuthLoading>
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
  const [newOpen, setNewOpen] = useState(false);
  const tourDone = me && "workspace" in me && me.member ? me.member.tourDone : true;
  useEffect(() => { if (!tourDone) setTourOpen(true); }, [tourDone]);
  useEffect(() => { if (new URLSearchParams(location.search).get("visite") === "1") setTourOpen(true); }, [location.search]);
  useEffect(() => {
    if (me && "workspace" in me && me.workspace) {
      document.documentElement.style.setProperty("--accent", me.workspace.accentColor);
      document.title = me.workspace.name;
    }
  }, [me]);
  if (me === undefined) return <Splash />;
  if (!me || !me.member || !("workspace" in me) || !me.workspace) {
    return (
      <main className="mx-auto max-w-lg p-8">
        <p>Ce compte n’est rattaché à aucun espace de travail.</p>
        <button className="btn mt-4" onClick={() => void signOut()}>Se déconnecter</button>
      </main>
    );
  }
  const initials = me.member.displayName.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const today = todayKey();
  const pageName = PAGE_NAMES.find(([p]) => p === "/" ? location.pathname === "/" : location.pathname.startsWith(p))?.[1] ?? "";
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[248px_minmax(0,1fr)]">
      <a href="#main" className="absolute -top-16 left-2 z-50 rounded-lg bg-white px-3 py-2 focus:top-2">Aller au contenu</a>

      {/* Computer: dark sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col bg-deep px-3 py-5 text-[#d8ebe7] lg:flex">
        <Link to="/" className="flex items-center gap-2.5 px-2 pb-4">
          <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-white/12 font-display text-lg font-extrabold text-white">{me.workspace.name.charAt(0)}</span>
          <span className="font-display text-[19px] font-extrabold text-white">{me.workspace.name}</span>
        </Link>
        <nav aria-label="Navigation principale" className="flex flex-col gap-0.5">
          {NAV_GROUPS.map(([group, items]) => (
            <div key={group} className="flex flex-col gap-0.5">
              <p className="px-3 pt-4 pb-1.5 text-[10.5px] font-bold tracking-[0.16em] text-[#9fcdc6]">{group}</p>
              {items.map(([to, label, icon]) => (
                <NavLink key={to} to={to} end={to === "/"} data-tour={`nav-${tourKey(to)}`}
                  className={({ isActive }) => `flex min-h-11 items-center gap-3 rounded-xl px-3 text-[14.5px] transition-colors ${isActive ? "bg-white/14 font-semibold text-white" : "hover:bg-white/8 hover:text-white"}`}>
                  <Icon name={icon} className="size-[19px]" />{label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-3 border-t border-white/12 px-2 pt-4">
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-amber-light text-[12px] font-bold text-[#3b2400]">{initials}</span>
          <div className="min-w-0 flex-1"><p className="truncate text-[13.5px] font-semibold text-white">{me.member.displayName}</p><p className="text-[12px] text-[#9fcdc6]">{me.member.role === "admin" ? "Administrateur" : "Membre"}</p></div>
          <button className="inline-flex size-11 items-center justify-center rounded-xl text-[#d8ebe7] hover:bg-white/10 hover:text-white" onClick={() => void signOut()} aria-label="Se déconnecter" title="Se déconnecter"><Icon name="logout" /></button>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Computer: slim top bar */}
        <div className="sticky top-0 z-30 hidden h-16 items-center justify-between border-b border-line bg-white/95 px-8 backdrop-blur lg:flex">
          <p className="font-display text-[17px] font-bold text-deep">{pageName}</p>
          <div className="flex items-center gap-4">
            <span className="mono text-muted">{location.pathname === "/" ? "" : `${capFirst(formatLongDay(today))} · `}Semaine {isoWeek(today)}</span>
            <Bell />
          </div>
        </div>
        {/* Phone: slim header with the initials menu (Paramètres, logout) */}
        <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line/70 bg-paper/90 px-4 backdrop-blur sm:px-6 lg:hidden">
          <Link to="/" className="flex items-center gap-2">
            <span aria-hidden="true" className="grid size-8 place-items-center rounded-lg font-display font-extrabold text-white" style={{ background: "var(--accent)" }}>{me.workspace.name.charAt(0)}</span>
            <span className="font-display text-[17px] font-extrabold text-deep">{me.workspace.name}</span>
          </Link>
          <div className="flex items-center gap-1"><Bell /><UserMenu initials={initials} name={me.member.displayName} onSignOut={() => void signOut()} /></div>
        </div>

        <main id="main" className="mx-auto max-w-6xl px-4 pt-5 pb-32 sm:px-6 lg:px-8 lg:pt-7 lg:pb-12">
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
      </div>

      {/* Phone: bottom bar with the raised + in the middle */}
      <nav aria-label="Navigation principale" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {PHONE_NAV.map(([to, label, icon], k) => k === 2 ? (
            <li key="new" className="flex justify-center">
              <button data-tour="new-deal" onClick={() => setNewOpen(true)} className="flex min-h-16 flex-col items-center justify-end gap-1 pb-1.5 text-[11px] font-semibold text-deep">
                <span className="-mt-6 grid size-14 place-items-center rounded-full text-white shadow-[0_8px_18px_rgb(11_79_74/0.35)] ring-4 ring-white" style={{ background: "var(--accent)" }}><Icon name="plus" className="size-7" /></span>
                Nouvelle
              </button>
            </li>
          ) : (
            <li key={to}>
              <NavLink to={to} end={to === "/"} data-tour={`nav-${tourKey(to)}`} className={({ isActive }) => `flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold ${isActive ? "" : "text-muted"}`} style={({ isActive }) => (isActive ? { color: "var(--accent)" } : undefined)}>
                <Icon name={icon} className="size-6" />{label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <NewDealDialog open={newOpen} onClose={() => setNewOpen(false)} />
      <Tour open={tourOpen} onClose={() => setTourOpen(false)} staleDays={me.workspace.staleDays} />
    </div>
  );
}

type NavItem = readonly [string, string, string];
const NAV_GROUPS: readonly (readonly [string, readonly NavItem[]])[] = [
  ["SUIVI", [["/", "Aujourd’hui", "home"], ["/pipeline", "Pipeline", "pipeline"]]],
  ["CARNET", [["/biens", "Biens", "building"], ["/contacts", "Contacts", "users"]]],
  ["COMPTE", [["/parametres", "Paramètres", "settings"]]],
];
const PHONE_NAV: readonly NavItem[] = [["/", "Aujourd’hui", "home"], ["/pipeline", "Pipeline", "pipeline"], ["", "", ""], ["/biens", "Biens", "building"], ["/contacts", "Contacts", "users"]];
const PAGE_NAMES = [["/", "Aujourd’hui"], ["/pipeline", "Pipeline"], ["/affaires", "Affaire"], ["/biens", "Biens"], ["/contacts", "Contacts"], ["/parametres", "Paramètres"]] as const;
const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Bell: number of my overdue actions, links to them on Aujourd'hui. */
function Bell() {
  const me = useQuery(api.workspace.me);
  const deals = useQuery(api.deals.list);
  const now = Date.now();
  const late = (deals ?? []).filter((d) => d.assignedTo === me?.userId && actionBucket(d, now) === "overdue").length;
  return (
    <Link to="/#en-retard" className="relative grid size-11 place-items-center rounded-full text-ink hover:bg-paper lg:size-10 lg:border lg:border-line" aria-label={late ? `${late} action${late > 1 ? "s" : ""} en retard` : "Aucune action en retard"} title={late ? `${late} en retard` : "Rien en retard"}>
      <Icon name="bell" className="size-[19px]" />
      {late > 0 && <span aria-hidden="true" className="absolute top-1 right-1 grid min-w-[18px] place-items-center rounded-full bg-late px-1 text-[10.5px] leading-[18px] font-bold text-white">{late}</span>}
    </Link>
  );
}

/** Phone: initials button opening Paramètres and logout. */
function UserMenu({ initials, name, onSignOut }: { initials: string; name: string; onSignOut: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("mousedown", close); addEventListener("keydown", close);
    return () => { removeEventListener("mousedown", close); removeEventListener("keydown", close); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button aria-expanded={open} aria-haspopup="true" aria-label={`Menu de ${name}`} onClick={() => setOpen(!open)} className="grid size-11 place-items-center rounded-full">
        <span className="grid size-9 place-items-center rounded-full bg-deep text-[12px] font-bold text-white">{initials}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-40 w-60 rounded-2xl border border-line bg-white p-2 shadow-xl">
          <p className="px-3 pt-1 pb-2 text-[13px] font-semibold text-muted">{name}</p>
          <Link to="/parametres" className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium hover:bg-paper"><Icon name="settings" className="size-[18px]" />Paramètres</Link>
          <button onClick={onSignOut} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-paper"><Icon name="logout" className="size-[18px]" />Se déconnecter</button>
        </div>
      )}
    </div>
  );
}

const tourKey = (to: string) => ({ "/": "today", "/pipeline": "pipeline", "/biens": "biens", "/contacts": "contacts", "/parametres": "settings" })[to] ?? to;
