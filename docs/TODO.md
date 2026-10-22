# ✅ TODO — MEKAGREEN

## Legend
- ⬜ Not Started
- 🔨 In Progress
- ✅ Done

---

## 🏗️ Project Setup
- ✅ Create `frontend/` directory
- ✅ Create `backend/` directory
- ✅ Create `docs/` with documentation files
- ⬜ Add root `.gitignore`
- ⬜ Add root `README.md`
- ⬜ Initialize Git repository
- ⬜ Create GitHub repo & push

## 🧩 Product Definition & UI/UX Planning (Current Phase)
- ✅ Define core buyer journey & 3 product pillars — see `PRODUCT_PLAN.md` & `PROJECT_CONTEXT.md`
- ✅ Define proposal & agreement rules (BR-040 – BR-049), ADR-004, ADR-005, ADR-006, ADR-007
- ✅ Resolve core product decisions: D1 (contact login), D2 (partial quantities), D3 (point map), D4 (cooperative account type), D5 (15-30 days recommendation)
- ✅ Establish canonical UI/UX planning rules & workflow — `UIUX_PLANNING_PROMPT.md`
- ✅ Align all planning documents and resolve contradictions
- ✅ UI/UX References research & design patterns document — `docs/research/UIUX_REFERENCES.md` (Approved with adjustments)
- ✅ Information Architecture: finalized 23-page template inventory & navigation, including Full-Bleed Panoramic Hero banner for T-01 — `docs/INFORMATION_ARCHITECTURE.md` (Approved)
- ✅ User Flows: Luồng thao tác 4 vai trò, chuỗi Đề nghị → Thỏa thuận 2 bước, Soft Reserve, 5 trạng thái HarvestListing & ma trận quyền hạn — `docs/USER_FLOWS.md` (Đã phê duyệt)
- ✅ Low-fi wireframes: Đã phê duyệt và khóa (Approved & Locked) — `docs/WIREFRAMES.md`
- ✅ UX Review: Báo cáo thẩm định Giai đoạn 7 đã được phê duyệt và khóa (Approved & Locked) — `docs/UX_REVIEW.md`
- ✅ Design System: Đã phê duyệt và khóa (Approved & Locked) — `docs/DESIGN_SYSTEM.md`
- ✅ High-fidelity Prototype & UI Lock: Đã phê duyệt và khóa (Approved & Locked) — `docs/HIGH_FIDELITY_UI.md`, `docs/UI_LOCK.md`
- ✅ Design data model in `docs/ERD.md` — APPROVED & LOCKED (Database ERD V1: 14 bảng chuẩn hóa, PO-001–PO-004, ADR-010)

## ⚙️ Backend (Laravel)
- ✅ Scaffold Laravel project in `backend/` (Laravel 10.50.3)
- ✅ Configure `.env` (`mekagreen` database, app key, isolated testing DB)
- ✅ Set up database & run migrations (Đầy đủ 14 bảng chuẩn hóa theo ERD V1: S0.4A, S0.4B, S0.4C1, S0.4C2 — 35/35 Feature Tests Passed)
- ✅ Create User model & authentication (Sanctum SPA session auth, phone-only per PO-001)
- ✅ Define API routes & controllers (Auth, Profile onboarding for Farmer & Buyer, RBAC, Admin override)
- ⬜ Build Production Areas API (Phase S2)
- ⬜ Build Crop Seasons & Farming Logs API (Phase S3)
- ⬜ Build Harvest Listings & QR Traceability API (Phase S4)
- ⬜ Build Procurement & Agreement Lifecycle API (Phase S5)

## 🎨 Frontend (React + Vite)
- ✅ Scaffold React + Vite project in `frontend/`
- ✅ Install dependencies (axios, react-router, leaflet, lucide-react, etc.)
- ✅ Set up project structure (components/ui primitives, layouts, pages, styles)
- ✅ Connect to backend API client with CSRF and credentials
- ✅ Build login / register authentication integration (PO-001 phone-only)
- ✅ Build Farmer & Buyer Profile Onboarding forms & dashboard banners
- ⬜ Build farmer dashboard and management screens (Production Areas, Seasons, Listings)
- ⬜ Build buyer management screens (Marketplace, Proposals, Agreements)
- ⬜ Build admin moderation screens

## 🧪 Testing & QA
- ✅ Backend feature tests (71 tests, 237 assertions, 100% pass on `mekagreen_testing`)
- ✅ Frontend build verification (`npm run build` 0 errors)
- ✅ E2E Browser testing for Farmer & Buyer onboarding flows (data persisted after F5 in `mekagreen`)
- ⬜ API integration tests for remaining phases

## 🚀 Deployment
- ⬜ Choose hosting provider
- ⬜ Set up CI/CD pipeline
- ⬜ Configure production environment
- ⬜ First deployment

---
> _Update this file as tasks are completed._
> _Last updated: 2026-10-22 (Phase S1C Completed & Verified)_

