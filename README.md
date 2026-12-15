# LendIt

Pakistan's peer-to-peer rental marketplace. *Need something? Just Rent It!*

```
lendit/
├── web/        React + Vite frontend (GSAP, Lenis, Motion, Phosphor solid icons)  → Vercel
├── supabase/   Postgres schema, RLS, storage, booking state machine            → Supabase
└── ai/         FastAPI + LangGraph (listing assistant, rental concierge)        → Render / Railway
```

The frontend runs on its own in **demo mode** (data stays in the browser), so you can see everything before any setup.

---

## 0. Run it locally right now (2 min)

```bash
cd web
npm install
npm run dev          # http://localhost:5173  → "Demo mode" badge bottom-left
```
Demo mode: any email + any 6 digits signs you in, KYC auto-approves, you're admin, and both sides' booking buttons are shown so you can walk the whole flow alone.

---

## 1. GitHub

```bash
cd lendit
git init && git add . && git commit -m "LendIt: frontend, Supabase backend, LangGraph AI service"
gh repo create lendit --private --source=. --push      # or create it on github.com and `git remote add origin … && git push -u origin main`
```
`.env` files are git-ignored. Never commit keys.

---

## 2. Supabase (database, auth, storage)

1. **New project** at supabase.com → pick region closest to Pakistan (Mumbai / Singapore). Save the DB password.
2. **Run the schema:** SQL Editor → New query → paste each file in `supabase/migrations/` in name order (oldest first) → Run each. Each should finish with "Success".
   *(CLI alternative: `npx supabase link --project-ref <ref>` then `npx supabase db push`.)*
3. **Auth → Providers → Email:** keep it enabled.
4. **Auth → Email Templates:** the app signs in with a **6-digit code**, not a link. In both **Magic Link** and **Confirm signup**, replace the body with:
   ```html
   <h2>Your LendIt code</h2>
   <p>Enter this code to sign in: <strong>{{ .Token }}</strong></p>
   ```
5. **Auth → URL Configuration:** Site URL = your Vercel URL later (use `http://localhost:5173` for now).
6. **Keys:** Project Settings → API → copy **Project URL** and the **anon / publishable** key.
   ⚠️ Never put the `service_role` / secret key in the frontend or the AI service.
7. **Make yourself admin:** sign up once in the app, then in SQL Editor run step 1 of `supabase/seed.sql` with your email.
8. **Sample items (optional):** run step 2 of `seed.sql` with your email → her 40 items appear under your account. Sign up a **second** email to rent them and test the full flow.

> Supabase's built-in email sender is heavily rate-limited (a few emails per hour). Before real users: Project Settings → Auth → SMTP → plug in Resend/Brevo (both have free tiers).

### What the backend enforces (you can't bypass it from the browser)
| Rule | Where |
|---|---|
| Only verified users can list or book | RLS + `create_booking()` |
| Users can't set their own `kyc_status` / `is_admin` | column-level grants on `profiles` |
| CNIC stored only as SHA-256 + last 4 digits; one account per CNIC | `submit_kyc()` |
| Price, fee, deposit, total computed server-side | `create_booking()` |
| No double booking once accepted | `EXCLUDE` constraint on date ranges |
| Booking steps: requested → accepted → handed over → returned → completed (or declined / cancelled / disputed within 48h) | `transition_booking()` |
| Condition photo required at handover and return | `transition_booking()` |
| ID card images private; only owner + admins can read | storage policies on `kyc` bucket |
| Waitlist emails insert-only, unreadable from the browser | RLS |

---

## 3. Frontend → Vercel

```bash
cd web
cp .env.example .env.local
# fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev            # "Demo mode" badge disappears → you're on real Supabase
```
Deploy: vercel.com → Add New Project → import the repo → **Root Directory: `web`** → add the same `VITE_…` env vars → Deploy. (`vercel.json` already handles SPA routes.) Then put the Vercel URL in Supabase → Auth → URL Configuration.

---

## 4. AI service (LangGraph) → optional, add when ready

```bash
cd ai
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env      # add GROQ_API_KEY (console.groq.com/keys), SUPABASE_URL, SUPABASE_ANON_KEY
pytest -q                 # 5 offline tests, no API key needed
uvicorn app.main:app --reload --port 8000
```
Then set `VITE_AI_URL=http://localhost:8000` in `web/.env.local`. Two things appear:
- **List an item → "Fill it in with AI"**: photos → draft title/category/description/price/deposit
- **Browse → "Ask Lendit"** bar: "camping in Murree for 3 days, budget 5k"

**Persistent threads (recommended in prod):** set `DATABASE_URL` to Supabase → Connect → **Session pooler** URI. LangGraph creates its own `checkpoint*` tables on first start.

**Deploy:** Render → New Web Service → repo → Root Directory `ai` → Docker (uses `ai/Dockerfile`) → add the env vars, set `ALLOW_DEMO_AUTH=false` and `CORS_ORIGINS=https://your-app.vercel.app`. Put the Render URL in Vercel as `VITE_AI_URL` and redeploy.

### How the graphs work (your LangGraph study guide)
**`ai/app/graphs/listing.py`**, read this first:
```
START → analyze_photos ─┬─ allowed → find_comparables → suggest_price → human_review ⏸ → validate → END
                        └─ blocked → reject → END
```
| Concept | Where to look |
|---|---|
| State as a TypedDict, nodes return partial updates | `ListingState`, every node |
| LLM with structured output (vision) | `vision_model()` → `VisionResult` |
| Conditional edge | `route_after_analyze()` |
| Plain-Python node mixed with LLM nodes | `suggest_price()` |
| **Human-in-the-loop** `interrupt()` + `Command(resume=…)` | `human_review()` + `/listing/{id}/approve` |
| Checkpointer (memory vs Postgres) | `main.py` lifespan |
| Secrets in `config`, not in state (never checkpointed) | `find_comparables(state, config)` |

**`ai/app/graphs/concierge.py`**: a hand-built tool-calling agent (`agent ⇄ tools` loop with `bind_tools`, `ToolNode`, `tools_condition`, thread memory).

**Exercises to do next, in order:**
1. Add a `check_availability` tool to the concierge (new SQL RPC returning booked date ranges for an item).
2. Build **dispute triage**: when a booking becomes `disputed`, a graph loads handover vs return photos from `booking_events`, has the vision model compare them, writes `disputes.ai_summary`, and routes to an admin. This uses parallel branches (`Send`) and a supervisor node.
3. Turn on LangSmith tracing (`LANGSMITH_TRACING=true`, `LANGSMITH_API_KEY=…`) to watch every node run.

---

## Design notes

- Identity kept from her prototype: forest `#1E4D3A`, cream `#F5EFE3`, sage `#C9D6BC`, Playfair Display + Inter, the rental-arrows mark, her copy, the 30-second story scenes, the counting preloader.
- Each landing section has its own motion concept: preloader ring → logo; hero clipped into a floating sphere; manifesto words assembling on scroll; self-drawing route (How it works); pinned horizontal film strip (Story; native swipe on mobile); deck-deal + 3D tilt cards (Categories; drag carousel on mobile); sticky card stack (Trust); odometer counters (Stats); rising circle reveal (Waitlist); marquee footer.
- App: shared-layout nav pill, morphing tab bar, swipe-to-dismiss bottom sheets, spring page wipe, animated OTP boxes, step slider KYC.
- Performance: transforms/opacity only, one shared frame loop (Lenis on GSAP's ticker), `gsap.context` cleanup on unmount, `matchMedia` for desktop/mobile/reduced-motion variants, lazy-loaded routes, vendor chunks split.
- Removed from her prototype: the Three.js room (heavy, desktop-only, replaced by the new design) and the currency converter (hardcoded fake rates; rentals are charged in PKR).
- **Payments are not wired yet.** Bookings say "pay at pickup". JazzCash/Easypaisa merchant APIs need a registered business; real escrow needs a licensed partner. Add that as a separate step.
