import { useAuthActions } from "@convex-dev/auth/react";
import { useState, type FormEvent } from "react";
import { ErrorText } from "../components/ui";

/** Sign in, or "Première connexion": an invited person chooses their password (closed signup, server-checked). */
export function SignInPage() {
  const { signIn } = useAuthActions();
  const [flow, setFlow] = useState<"signIn" | "signUp">("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (flow === "signUp" && password.length < 10) return setError("Le mot de passe doit contenir au moins 10 caractères.");
    setBusy(true);
    try {
      await signIn("password", { email: email.trim().toLowerCase(), password, flow });
    } catch {
      setError(flow === "signIn"
        ? "E-mail ou mot de passe incorrect."
        : "Impossible de créer le compte : cette adresse n’est pas invitée, ou elle a déjà un compte (utilisez « Se connecter »).");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-6" noValidate>
        <h1 className="text-2xl font-bold">{flow === "signIn" ? "Connexion" : "Première connexion"}</h1>
        <p className="mt-1 text-sm text-muted">
          {flow === "signIn" ? "Accès réservé aux personnes invitées." : "Vous avez été invité : choisissez votre mot de passe."}
        </p>
        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="email" className="label">Adresse e-mail</label>
            <input id="email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label htmlFor="password" className="label">Mot de passe</label>
            <input id="password" className="input" type="password" required autoComplete={flow === "signIn" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby={flow === "signUp" ? "pw-hint" : undefined} />
            {flow === "signUp" && <p id="pw-hint" className="mt-1 text-xs text-muted">10 caractères minimum.</p>}
          </div>
        </div>
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="btn btn-primary mt-5 w-full" disabled={busy}>{busy ? "Patientez…" : flow === "signIn" ? "Se connecter" : "Créer mon mot de passe"}</button>
        <button type="button" className="link mt-4 block min-h-11 text-sm" onClick={() => { setFlow(flow === "signIn" ? "signUp" : "signIn"); setError(null); }}>
          {flow === "signIn" ? "Première connexion ? Créer mon mot de passe" : "J’ai déjà un compte : se connecter"}
        </button>
      </form>
    </main>
  );
}
