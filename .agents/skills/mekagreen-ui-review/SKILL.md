---
name: mekagreen-ui-review
description: Reviews and refines MEKAGREEN React/TypeScript public UI using screenshots, real components, brand consistency and specific Owner requirements. Use for UI UX, hero, banner, typography, image contrast, responsive issues, layout spacing, card redesign, About page and Homepage visuals; avoids generic AI-looking cards, decorative gradients, exaggerated copy and unsupported UI features.
---

# MEKAGREEN — Intentional UI/UX Reviewer

## Goal

Build a credible, quiet, high-quality agricultural website grounded in the actual page and user tasks, rather than imitating generic SaaS dashboard templates.

## Visual anti-patterns — do NOT add by default

- Unrequested card grid, gradient background, glassmorphism, pill labels, decorative leaf art, oversized abstract shapes, fake charts, badges on every item, or ubiquitous tiny icons.
- More whitespace merely to look premium; giant gap before footer; awkward centered narrow banner within a very wide viewport.
- Second/third CTA repeating an existing link; non-working action presented as enabled.
- Headline full of abstractions instead of concrete farmer value.
- Replacing appropriate Southern Vietnam orchard photos with abstract tech imagery without Owner consent.
- Changing established homepage section order or header navigation without Owner approval.

## Workflow

1. **Read the task literally.** Specify whether change is visual, content-only, behavioral, or mixed. If content-only, activate the content skill instead and do not change styles.
2. Inspect the actual source component, its parent container, global styles, image sizing, active theme, routes, existing animations and breakpoints. Do not assume GSAP, Motion or CSS animation.
3. Capture real before screenshots for at least one desktop and one mobile viewport if tools are available. Describe concrete defects (`left/right gutters 140px`, `CTA 300px separated from heading`, `overlay hides fruit detail`) instead of `not modern`.
4. Identify existing design system: MEKAGREEN forest green, emerald, white/cream, orchard photography, wide horizontal editorial sections and clear farmer-first messaging.
5. Propose the **minimum** change needed. Show one scoped solution, not multiple random alternative layouts. Do not redesign other sections.
6. Before editing, check Git branch, HEAD, status; protect other changes. Edit only authorized files. Do not install deps, change backend/database/API/auth/routes or commit/push/reset/clean/checkout/rebase unless explicitly authorized.
7. Verify exact user intent from screenshot and prose. Screenshot review checks alignment, reading order, contrast, image composition, and the real distance between text and controls; build success is not visual success.
8. After edits: desktop/tablet/mobile screenshots; no horizontal overflow, text clipping or dead actions; lint/build; report remaining imperfections honestly. Stop for Owner approval.

## MEKAGREEN-specific constraints

- Homepage currently uses a full-screen cinematic Hero, three cinematic chapters, Challenges, 4-solution carousel, separate Ecosystem stakeholder section, partnership CTA and footer. Do not alter this order without explicit authorization.
- Header's six public labels: `Trang chủ`, `Về chúng tôi`, `Giải pháp canh tác`, `Meka AI`, `Bản đồ nông nghiệp`, `Hỗ trợ đầu ra`. Guide is footer-only.
- `/map` is a distinct Leaflet page; do not reintroduce a huge map on Homepage.
- Do not present Meka AI as operationally ready merely because it has headings, UI, and links (`POST /api/farming/ai-assistant` backend is not implemented yet). SmartFarm 3D has been retired (`/smartfarm-3d` redirects to `/farming-solutions/ai`).
- For Hero/Cinematic contrast: adjust background overlays while preserving text readability, original images, scroll mechanics, and section boundaries. No heavy global `brightness()` on text.
- No new generic leaf/tree icon replacing official brand; for icon-only logo use an Owner-approved compact asset.
- Partner CTA is a separate approved evolving design. Never silently change its background color, width, or layout as collateral damage.

## Acceptance gate

Report `specific observed problem → exact code change → screenshot evidence → responsive/test result → unresolved risks`. Never claim aesthetic perfection just because numerical dimensions are correct.
