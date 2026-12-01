import { useMutation } from "convex/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../../convex/_generated/api";

/** A tour step points at an element marked data-tour="<target>" (the visible one: desktop menu or phone tab bar). */
type Step = { target?: string; route?: string; title: string; text: string };

const STEP_LIST: Step[] = [
  { route: "/", title: "Bienvenue dans Dealbook", text: "Chaque affaire a une seule prochaine action, avec une date. Dealbook vous montre chaque jour quoi faire, et qui relancer. Cette visite prend une minute." },
  { route: "/", target: "today-stats", title: "Votre journée", text: "Les actions en retard, celles du jour, et les affaires à relancer (sans date prévue, ou sans nouvelles depuis {staleDays} jours). Touchez un chiffre pour aller à la liste." },
  { route: "/", target: "log", title: "Après chaque échange", text: "Un appel, un rendez-vous, un message WhatsApp ? Touchez « Noter un échange » : une ligne de résumé, puis la prochaine action et sa date. C’est la seule habitude à prendre." },
  { route: "/", target: "new-deal", title: "Une nouvelle affaire", text: "Un nouveau dossier, une nouvelle piste : créez l’affaire ici, en donnant juste un titre." },
  { route: "/pipeline", target: "pipeline-board", title: "Le pipeline", text: "Toutes les affaires par étape, de l’idée à la signature. Déplacez une carte, ou changez son étape dans la liste sous la carte. Vous y revenez avec l’onglet « Pipeline »." },
  { route: "/biens", target: "add-property", title: "Les biens", text: "Un terrain, un immeuble, un hôtel dont vous entendez parler : notez-le en 30 secondes avec « Ajouter un bien », puis ajoutez photos et documents. Onglet « Biens »." },
  { route: "/contacts", target: "contacts-list", title: "Les contacts", text: "Chaque personne avec ses affaires, ses biens et ceux qu’elle a apportés. Appel ou WhatsApp en un geste depuis sa fiche. Onglet « Contacts »." },
  { route: "/parametres", target: "digest", title: "Le résumé du matin", text: "Chaque matin à 7 h 30, un e-mail récapitule vos actions. Changez l’heure ou coupez-le ici. Cette visite peut être revue depuis « Mon profil », juste au-dessus. Sur téléphone, Paramètres est sous vos initiales, en haut à droite." },
  { route: "/", title: "C’est parti", text: "Commencez par les affaires « à relancer » : donnez à chacune une prochaine action et une date." },
];

/** French typography: non-breaking spaces inside « » and before : ; ? ! */
const nbsp = (t: string) => t.replace(/« /g, "«\u00a0").replace(/ »/g, "\u00a0»").replace(/ ([:;?!])/g, "\u00a0$1");

function findTarget(name: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
  return all.find((el) => el.offsetParent !== null || getComputedStyle(el).position === "fixed") ?? null;
}

export function Tour({ open, onClose, staleDays }: { open: boolean; onClose: () => void; staleDays: number }) {
  const STEPS = STEP_LIST.map((st) => ({ ...st, title: nbsp(st.title), text: nbsp(st.text.replace("{staleDays}", String(staleDays))) }));
  const complete = useMutation(api.workspace.completeTour);
  const navigate = useNavigate();
  const location = useLocation();
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const nextBtn = useRef<HTMLButtonElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const [bubbleH, setBubbleH] = useState(260);
  useLayoutEffect(() => { if (bubble.current) setBubbleH(bubble.current.offsetHeight); });
  const step = STEPS[i];

  const finish = useCallback(() => {
    void complete();
    setI(0);
    onClose();
    if (new URLSearchParams(location.search).has("visite")) navigate(location.pathname, { replace: true });
  }, [complete, onClose, location.search, location.pathname, navigate]);

  useEffect(() => { if (open && step.route && location.pathname !== step.route) navigate(step.route); }, [open, i]); // eslint-disable-line react-hooks/exhaustive-deps

  // Find and highlight the target (it may appear a moment after navigation); follow scroll and resize.
  useLayoutEffect(() => {
    if (!open) return;
    let el: HTMLElement | null = null;
    let tries = 0;
    const measure = () => setRect(el ? el.getBoundingClientRect() : null);
    const locate = () => {
      el = step.target ? findTarget(step.target) : null;
      if (step.target && !el && tries++ < 20) { setTimeout(locate, 50); return; }
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.top < 70 || r.bottom > innerHeight - 90) el.scrollIntoView({ block: "center" });
      }
      measure();
    };
    locate();
    addEventListener("resize", measure);
    addEventListener("scroll", measure, true);
    return () => { removeEventListener("resize", measure); removeEventListener("scroll", measure, true); };
  }, [open, i, location.pathname, step.target]);

  useEffect(() => { if (open) nextBtn.current?.focus(); }, [open, i]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight" && i < STEPS.length - 1) setI(i + 1);
      if (e.key === "ArrowLeft" && i > 0) setI(i - 1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open, i, finish]);

  if (!open) return null;
  const pad = 6;
  const last = i === STEPS.length - 1;
  // Bubble below the target if its real height fits, else above; always clamped inside the screen.
  const gap = pad + 10;
  let bubbleStyle: React.CSSProperties = { left: "50%", top: "50%", transform: "translate(-50%, -50%)" };
  if (rect) {
    const fitsBelow = rect.bottom + gap + bubbleH <= innerHeight - 12;
    const fitsAbove = rect.top - gap - bubbleH >= 12;
    const top = fitsBelow ? rect.bottom + gap : fitsAbove ? rect.top - gap - bubbleH : innerHeight - bubbleH - 12;
    bubbleStyle = { left: Math.max(12, Math.min(rect.left + rect.width / 2 - 170, innerWidth - 352)), top: Math.max(12, Math.min(top, innerHeight - bubbleH - 12)) };
  }

  return (
    <div className="fixed inset-0 z-50" aria-hidden={false}>
      {/* Click shield + dim layer. The highlight is a hole made with a huge box-shadow. */}
      <div className="absolute inset-0" onClick={(e) => e.stopPropagation()} />
      {rect ? (
        <div className="pointer-events-none absolute rounded-xl transition-all duration-200"
          style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: "0 0 0 9999px rgb(10 25 18 / 0.6)", outline: "3px solid white" }} />
      ) : <div className="absolute inset-0 bg-[rgb(10_25_18/0.6)]" />}
      <div ref={bubble} role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text"
        className="absolute w-[min(340px,calc(100vw-24px))] rounded-[20px] bg-white p-5 text-ink shadow-2xl" style={bubbleStyle}>
        <p className="eyebrow">Étape {i + 1} sur {STEPS.length}</p>
        <h2 id="tour-title" className="mt-1 font-display text-lg font-bold text-deep">{step.title}</h2>
        <p id="tour-text" className="mt-1 text-[15px] leading-relaxed">{step.text}</p>
        <div className="mt-3 flex gap-1" aria-hidden="true">
          {STEPS.map((_, k) => <span key={k} className="h-1.5 flex-1 rounded-full" style={{ background: k <= i ? "var(--accent)" : "#dde4e0" }} />)}
        </div>
        <div className="mt-4 flex items-center gap-2">
          {!last && <button className="link min-h-11 px-1 text-sm" onClick={finish}>Passer</button>}
          <span className="flex-1" />
          {i > 0 && <button className="btn" onClick={() => setI(i - 1)}>Précédent</button>}
          <button ref={nextBtn} className="btn btn-primary" onClick={() => (last ? finish() : setI(i + 1))}>{last ? "Terminer" : "Suivant"}</button>
        </div>
      </div>
    </div>
  );
}
