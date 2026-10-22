# 🤖 AI Handoff Context — MEKAGREEN

## Purpose
This document ensures continuity when switching between AI assistants (Antigravity, ChatGPT, etc.) or starting new sessions. Update this after every significant AI-assisted work session.

---

## Current State of the Project
- **Date**: 2026-10-22
- **Phase**: Phase S1C — Profile Onboarding Completed & Verified. (Farmer Profile & Buyer Profile APIs, Onboarding UI, Validation, RBAC, F5 Persistence in real MySQL `mekagreen`).
- **What was done**:
  - Phase S1A: User model & Sanctum SPA session authentication API (Phone-only per PO-001, registration, login, logout, me, rate limiting).
  - Phase S1B: Role-based routing, layout UX navigation (commit `3ea74f0`), unauthenticated guest header simplified to single "Đăng nhập" button.
  - Phase S1C: Profile Onboarding completed:
    - Backend: `AdministrativeUnit`, `FarmerProfile`, `BuyerProfile` models with relations and completion accessors.
    - `ProfileController` and role-guarded FormRequests (`UpdateFarmerProfileRequest`, `UpdateBuyerProfileRequest`).
    - Enforced self-management: Users can only view/edit their own profile; Admin can view/edit any profile; cross-user tampering strictly blocked.
    - Official Administrative Units: Seeded canonical units (`DT`, `DT_MDT`); catalog status for nationwide provinces marked `[BLOCKED]` to avoid synthetic/fake data per specification.
    - Frontend: React onboarding pages (`FarmerProfilePage`, `BuyerProfilePage`), notification banners on dashboards, profile status badges and drawer navigation.
    - Testing: 71 automated PHPUnit tests passed (237 assertions) on `mekagreen_testing`; `npm run build` passed cleanly; browser E2E verified login -> save profile -> F5 persist for both Farmer and Buyer.

## What Has NOT Been Done Yet
- [ ] Module Vùng sản xuất / Production Areas (Phase S2)
- [ ] Mùa vụ & Nhật ký canh tác / Crop Seasons & Farming Logs (Phase S3)
- [ ] Lô nông sản & QR truy xuất / Harvest Listings & Traceability (Phase S4)
- [ ] Đề nghị thu mua & Thỏa thuận 2 bước / Procurement Lifecycle (Phase S5)
- [ ] Admin Moderation & Approval portal (Phase S6)
- [ ] Production Deployment & CI/CD pipeline setup

## Session Log
- **2026-10-08**: Sessions 1–20 completed Phase 1 through Phase 9 (UI/UX lock, 23 templates, wireframes, UX review, design system, high-fidelity prototypes).
- **2026-10-14 (session 21)**: Performed comprehensive project progress audit and senior software architect review (Claude Opus).
- **2026-10-14 (session 22)**: Executed Phase S0.1 Git Safety Checkpoint (commit `c1083d2`).
- **2026-10-14 (session 23)**: Executed Phase S0.2B Database ERD V1 Correction & Documentation Lock (14 normalized tables, PO-001 to PO-004).
- **2026-10-14 (session 24)**: Executed S0.2 Final Check & S0.3 Environment Audit.
- **2026-10-17 (session 25)**: Executed Phase S0.3 (Laravel foundation) and Phase S0.4 (14 tables migrated, 35 PHPUnit tests passed).
- **2026-10-22 (session 26 - S1C)**: Completed Phase S1C Profile Onboarding. Audited initial UX (commit `3ea74f0`, guest header single login button, fixed AuthController email bypass to phone-only per PO-001). Implemented farmer and buyer profile CRUD APIs, administrative boundary seeding (with official data compliance), React onboarding forms and dashboard completion banners. Passed 71 PHPUnit tests (237 assertions), zero build errors, verified real MySQL persistence via browser subagent.

## Key Decisions Made
- See [DECISIONS.md](./DECISIONS.md) for full list (ADR-001 through ADR-010).
- Monorepo structure: `frontend/` + `backend/` + `docs/`
- Laragon for local dev environment (PHP 8.1.10, MySQL 8.0.30, Composer 2.4.1 detected)
- AI handoff documentation maintained for session continuity
- No payment / logistics / invoicing / legal e-signature in MVP (ADR-004)
- Procurement agreement is a platform confirmation record, **never** presented as a legal e-signature (ADR-005, BR-047, BR-048)
- Soft Reserve (1A), Two Distinct Steps (2A), Non-Premature Proposal Expiration (3A), Unconfirmed Agreement Cancellation (ADR-008)
- GPS Privacy Default: Private by default, "Vị trí gần đúng" badge, no auto-reveal after CONFIRMED, off-platform pickup exchange (ADR-009, BR-033b)
- Database ERD V1: 14 normalized tables, PO-001 to PO-004, fixed lock ordering, defense-in-depth invariants, MySQL >= 8.0.16 (ADR-010)
- Authenticated BUYER-only contact access, Guest/Public API strict privacy protection (BR-037)
- Flexible text-based pricing snapshots preserved, numeric filtering deferred (ADR-010)
- Administrative Boundaries: Strict official dataset compliance; zero synthetic commune codes. Missing nationwide dataset marked BLOCKED.

## Important Constraints
- **Do NOT recreate** existing `frontend/` or `backend/` folders.
- **Do NOT reinstall** dependencies unless something is confirmed broken.
- **Preserve** existing project structure at all times.
- **Strictly follow Scope Guard**: No payment, shipping, or legal e-signatures in MVP.
- **Do NOT auto-push to GitHub**.

---
> _Last updated: 2026-10-22 (Phase S1C Completed & Verified)_
