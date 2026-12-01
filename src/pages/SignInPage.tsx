import { useAuthActions } from "@convex-dev/auth/react";
import { useState, type FormEvent } from "react";
import { ErrorText } from "../components/ui";

/** Sign in, or "Première connexion": an invited person chooses their password (closed signup, server-checked). */
export function SignInPage() {
  const { signIn } = useAuthActions();
  // The invitation email links to /invitation?token=…&email=…
  const params = new URLSearchParams(window.location.search);
  const inviteToken = window.location.pathname === "/invitation" ? params.get("token") : null;
  const [flow, setFlow] = useState<"signIn" | "signUp">(inviteToken ? "signUp" : "signIn");
  const [email, setEmail] = useState(inviteToken ? (params.get("email") ?? "") : "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (flow === "signUp" && password.length < 10) return setError("Le mot de passe doit contenir au moins 10 caractères.");
    setBusy(true);
    try {
      await signIn("password", { email: email.trim().toLowerCase(), password, flow, ...(flow === "signUp" && inviteToken ? { inviteToken } : {}) });
      if (inviteToken) window.history.replaceState(null, "", "/");
    } catch {
      setError(flow === "signIn"
        ? "E-mail ou mot de passe incorrect."
        : inviteToken
          ? "Impossible de créer le compte : le lien a expiré ou a été remplacé par un plus récent, ou ce compte existe déjà (utilisez « Se connecter »). Demandez un nouveau lien si besoin."
          : "Impossible de créer le compte : utilisez le lien reçu dans l’e-mail d’invitation.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="hidden flex-col justify-between bg-deep p-12 text-white lg:flex">
        <p className="flex items-center gap-3 font-display text-[22px] font-extrabold"><span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-white/12">D</span>Dealbook</p>
        <div>
          <p className="eyebrow text-amber-light">Suivi des affaires</p>
          <p className="mt-3 max-w-md font-display text-[34px] leading-tight font-extrabold">Chaque affaire a une prochaine action, avec une date.</p>
          <p className="mt-4 max-w-md text-white/80">Ce qu’il faut faire aujourd’hui, qui relancer, et tous vos biens et contacts au même endroit.</p>
        </div>
        <p className="text-[13px] text-white/70">Accès réservé aux personnes invitées.</p>
      </div>
      <div className="grid place-items-center p-4 sm:p-8">
      <form onSubmit={submit} className="w-full max-w-sm" noValidate>
        <p className="mb-8 flex items-center gap-2.5 font-display text-[20px] font-extrabold text-deep lg:hidden"><span aria-hidden="true" className="grid size-10 place-items-center rounded-xl text-white" style={{ background: "var(--accent)" }}>D</span>Dealbook</p>
        <p className="eyebrow">{flow === "signIn" ? "Bon retour" : "Invitation"}</p>
        <h1 className="page-title mt-1">{flow === "signIn" ? "Connexion" : inviteToken ? "Bienvenue" : "Première connexion"}</h1>
        <p className="mt-2 text-muted">
          {flow === "signIn" ? "Accès réservé aux personnes invitées." : "Vous avez été invité : choisissez votre mot de passe."}
        </p>
        <div className="mt-7 space-y-4">
          <div>
            <label htmlFor="email" className="label">Adresse e-mail</label>
            <input id="email" className="input read-only:bg-[#e9eeeb]" type="email" autoComplete="email" required readOnly={!!inviteToken && flow === "signUp"} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="password" className="label">Mot de passe</label>
            <input id="password" className="input" type="password" required autoComplete={flow === "signIn" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={flow === "signUp" ? "pw-hint" : undefined} />
            {flow === "signUp" && <p id="pw-hint" className="mt-1.5 text-[13px] text-muted">10 caractères minimum.</p>}
          </div>
        </div>
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="btn btn-primary mt-6 min-h-12 w-full text-[15px]" disabled={busy}>{busy ? "Patientez…" : flow === "signIn" ? "Se connecter" : "Créer mon mot de passe"}</button>
        <button type="button" className="link mt-4 block min-h-11 text-sm" onClick={() => { setFlow(flow === "signIn" ? "signUp" : "signIn"); setError(null); }}>
          {flow === "signIn" ? "Première connexion ? Créer mon mot de passe" : "J’ai déjà un compte : se connecter"}
        </button>
      </form>
      </div>
    </main>
  );
}
