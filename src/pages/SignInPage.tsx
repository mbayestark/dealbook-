import { useAuthActions } from "@convex-dev/auth/react";
import { ConvexError } from "convex/values";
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
  const [forgot, setForgot] = useState(false);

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
      {forgot ? <ForgotPassword initialEmail={email} onDone={() => setForgot(false)} /> : (
      <form onSubmit={submit} className="w-full max-w-sm" noValidate>
        <Brand />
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
            {flow === "signIn" && <button type="button" className="link mt-1 inline-flex min-h-11 items-center text-[14px]" onClick={() => { setForgot(true); setError(null); }}>Mot de passe oublié ?</button>}
          </div>
        </div>
        <ErrorText>{error}</ErrorText>
        <button type="submit" className="btn btn-primary mt-6 min-h-12 w-full text-[15px]" disabled={busy}>{busy ? "Patientez…" : flow === "signIn" ? "Se connecter" : "Créer mon mot de passe"}</button>
        <button type="button" className="link mt-4 block min-h-11 text-sm" onClick={() => { setFlow(flow === "signIn" ? "signUp" : "signIn"); setError(null); }}>
          {flow === "signIn" ? "Première connexion ? Créer mon mot de passe" : "J’ai déjà un compte : se connecter"}
        </button>
      </form>
      )}
      </div>
    </main>
  );
}

const Brand = () => <p className="mb-8 flex items-center gap-2.5 font-display text-[20px] font-extrabold text-deep lg:hidden"><span aria-hidden="true" className="grid size-10 place-items-center rounded-xl text-white" style={{ background: "var(--accent)" }}>D</span>Dealbook</p>;

/** "Mot de passe oublié": an 8-digit code by email, then a new password. Signs in on success. */
function ForgotPassword({ initialEmail, onDone }: { initialEmail: string; onDone: () => void }) {
  const { signIn } = useAuthActions();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const clean = email.trim().toLowerCase();

  const sendCode = async (e?: FormEvent) => {
    e?.preventDefault(); setError(null); setInfo(null);
    if (!/^\S+@\S+\.\S+$/.test(clean)) return setError("Saisissez votre adresse e-mail.");
    setBusy(true);
    try {
      await signIn("password", { email: clean, flow: "reset" });
    } catch (err) {
      // Only a sending problem is shown. An unknown address gets the same answer as a known one.
      if (err instanceof ConvexError && typeof err.data === "string") { setBusy(false); return setError(err.data); }
    }
    setBusy(false);
    setStep("code");
    setInfo(`Si un compte existe pour ${clean}, un code à 8 chiffres vient d’y être envoyé. Pensez à regarder dans les indésirables.`);
  };

  const change = async (e: FormEvent) => {
    e.preventDefault(); setError(null);
    if (!/^\d{8}$/.test(code.trim())) return setError("Le code contient 8 chiffres.");
    if (password.length < 10) return setError("Le mot de passe doit contenir au moins 10 caractères.");
    setBusy(true);
    try {
      await signIn("password", { email: clean, code: code.trim(), newPassword: password, flow: "reset-verification" });
    } catch {
      setError("Code incorrect ou expiré. Vérifiez-le, ou demandez un nouveau code.");
    } finally { setBusy(false); }
  };

  return (
    <div className="w-full max-w-sm">
      <Brand />
      <p className="eyebrow">Mot de passe oublié</p>
      <h1 className="page-title mt-1">{step === "email" ? "Recevoir un code" : "Nouveau mot de passe"}</h1>
      {step === "email" ? (
        <form onSubmit={sendCode} noValidate>
          <p className="mt-2 text-muted">Nous vous envoyons un code par e-mail pour choisir un nouveau mot de passe.</p>
          <div className="mt-7">
            <label htmlFor="fp-email" className="label">Adresse e-mail</label>
            <input id="fp-email" className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </div>
          <ErrorText>{error}</ErrorText>
          <button type="submit" className="btn btn-primary mt-6 min-h-12 w-full text-[15px]" disabled={busy}>{busy ? "Envoi…" : "Recevoir un code"}</button>
        </form>
      ) : (
        <form onSubmit={change} noValidate>
          {info && <p role="status" className="mt-3 rounded-xl bg-[#e3f1ee] px-3.5 py-3 text-[14px] text-deep">{info}</p>}
          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="fp-code" className="label">Code reçu par e-mail</label>
              <input id="fp-code" className="input font-mono tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))} autoFocus />
            </div>
            <div>
              <label htmlFor="fp-password" className="label">Nouveau mot de passe</label>
              <input id="fp-password" className="input" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} aria-describedby="fp-hint" />
              <p id="fp-hint" className="mt-1.5 text-[13px] text-muted">10 caractères minimum. Le code est valable 15 minutes.</p>
            </div>
          </div>
          <ErrorText>{error}</ErrorText>
          <button type="submit" className="btn btn-primary mt-6 min-h-12 w-full text-[15px]" disabled={busy}>{busy ? "Patientez…" : "Changer mon mot de passe"}</button>
          <button type="button" className="link mt-3 block min-h-11 text-sm" disabled={busy} onClick={() => { setCode(""); void sendCode(); }}>Renvoyer un code</button>
        </form>
      )}
      <button type="button" className="link mt-1 block min-h-11 text-sm" onClick={onDone}>← Retour à la connexion</button>
    </div>
  );
}
