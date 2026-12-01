# Redesign: Dealbook look and feel (2026-12-01)

Approved by the owner's assistant from the mockup page (version 5). Goal: the app should look finished,
not plain, while staying simple. Colours stay; type, spacing, hierarchy and layout change.

## Decisions (approved)
1. Colours: green `#0f766e` (accent, from the workspace) and deep green `#0b4f4a`; amber `#b26b00` / `#f2b24c`
   for eyebrows and "needs attention"; red `#b42318` for late. Colour always comes with a word.
2. Phone: bottom bar Aujourd'hui · Pipeline · (+ Nouvelle, raised, centre) · Biens · Contacts.
   Paramètres and logout move under the initials (top right of the page header).
3. Computer (≥ 1024 px, `lg`): dark green sidebar with groups SUIVI (Aujourd'hui, Pipeline),
   CARNET (Biens, Contacts), COMPTE (Paramètres), user block at the bottom; slim white top bar with page
   name, "Mar. 1er déc. · Semaine 49" and a bell (link to Aujourd'hui). Aujourd'hui gets a right column of
   summary cards (à surveiller, pipeline ouvert, biens récents).
4. Fiche affaire: dark header card (amber type · stage, white title, Montant and Contact); on phone, pill tabs
   Aperçu · Échanges · Documents · Biens; on computer, the two-column layout stays.

## Design system
- Fonts, self-hosted (no external requests): Lexend 600–800 for titles and section heads, Inter for text,
  JetBrains Mono for dates. Packages from @fontsource, bundled by Vite.
- Three text levels everywhere: page title (Lexend 800, 26–30 px, deep green), body 15 px, small grey details 13 px.
  Eyebrow above titles: 11 px, bold, spaced capitals, amber.
- Section head: Lexend 13 px uppercase, hairline rule to the right, optional "Tout voir →".
- Spacing scale 4/8/12/16/24. Cards: radius 18 px, 16–20 px padding, 1 px line border.
- Fields: 46 px high, radius 12 px, **16 px text** (stops iOS zoom), labels 13 px semibold above.
- Buttons 44–46 px, radius 12 px. Pills: rounded, text + dot.
- List rows: date block (month / day) left, title + next step, relative pill right ("En retard de 4 j",
  "Aujourd'hui", "Dans 2 jours", "Sans date").

## Out of scope
No behaviour change, no backend change. Tour steps keep their targets (moved where needed).

## Plan
1. Tokens, fonts, primitives (`index.css`, `ui.tsx`: PageHeader, SectionHead, DateBlock, RelPill).
2. Shell (`App.tsx`): sidebar, top bar, phone header with initials menu, bottom bar with centre +.
3. Aujourd'hui: featured card, tiles, rows, right column.
4. Fiche affaire: header card, phone tabs.
5. Pipeline, Biens, Bien, Contacts, Contact, Paramètres, login, dialogs, tour, skeletons, boot splash.
6. Verify: typecheck, tests, demo screenshots at 390 px and 1280 px, no horizontal scroll, keyboard focus.
