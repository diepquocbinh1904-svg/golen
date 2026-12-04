# Spec Addendum 01 — Owner requests (2026-12-04)

Additions agreed after Master Specification v1.0. The master spec still wins on conflicts.

## A. Visual direction — "Navy Liquid Glass"
- Navy palette (`#050B1A` → `#3A5AAE`), electric-blue accent `#4C8DFF`, white pill for the primary action.
- Liquid glass: translucent surfaces + `backdrop-filter: blur() saturate()` + bright top edge.
- Tokens live only in `src/index.css` (`@theme`). Components never hardcode colors.
- Optimised for iPhone 13 Pro Max (428×926 pt, safe areas 47 pt top / 34 pt bottom).

## B. Exercise guides
- Seed the exercise library from **free-exercise-db** (github.com/yuhonas/free-exercise-db, The Unlicense, 876 exercises with step-by-step instructions, muscles, equipment, images).
- Sprint 3: import into `exercises` (user_id NULL = system), translate names/instructions to Vietnamese progressively; keep the English source text.

## C. AI Coach — three advisor roles (Sprint 6)
| Role | Scope | Hard limits |
|---|---|---|
| Nutrition specialist | Calories, macros, consistency, meal ideas by goal and preferences | No extreme restriction; label estimates |
| Health & conditions advisor | Adjusts training/food for conditions and injuries the user declares | **Not a doctor. No diagnosis, no medication advice.** Lists red-flag symptoms and refers to a physician |
| Pro strength coach | Builds programs from the user's actual gym equipment, days/week, experience | Keeps exercises stable 4–6 weeks (mesocycle) for progressive overload, then rotates; never auto-applies changes |

Requires new profile data (Sprint 2 migration): `health_conditions`, `injuries`, `gym_equipment`, `training_days`.
Health data is sensitive: RLS-protected, excluded from analytics, deletable by the user.

## D. Offline use
- Phase 1: app shell cached by a service worker (vite-plugin-pwa) → opens without Wi-Fi.
- Sprint 2: local-first data layer (IndexedDB) + outbox queue that syncs to Supabase when back online; sync status always visible.
- AI features need a connection; offline the UI says so instead of failing silently.
