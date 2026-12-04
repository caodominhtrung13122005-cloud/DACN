# MEKAGREEN — Permanent Agent Policy

Scope: This policy governs work in the MEKAGREEN project. Read it before any content, UI/UX, code, or review task.

## Product truth and limits

- Brand: **MEKAGREEN**. Never write "MEKAGREEN 2.0".
- Product direction: **farmer-first digital cultivation management in Southern Vietnam**. The core narrative is farmers' work across the crop cycle: planting and orchard setup, crop-season tracking, field-care logs, harvest preparation, and *potential* market connections.
- Distinguish **working functionality**, **UI-only/demo**, **under development**, **planned direction**, and **unknown**. Infer none of these from page labels alone. Verify status through implementation or explicit Owner confirmation.
- Meka AI plant-care analysis/assistant, buyer connection/transactions, and any other advanced features must **not** be presented as operational unless the exact functionality has been verified. Content about prospective features must be explicitly future-oriented. (SmartFarm 3D has been retired and replaced by Meka AI; do not reintroduce SmartFarm 3D.)
- Do not invent customers, farmers interviewed, pilots, official partners, testimonials, awards, user counts, results, email addresses, phone numbers, Zalo/Facebook accounts, live geodata, prices, or delivery promises.
- The public contact form has been represented as unavailable in prior reviews; verify its current status before writing claims or enabling it. Never promise to receive/respond to submissions if it remains disabled.
- Use locally verified facts before general web research. Do not read `.env`, tokens, secrets, personal data or credentials.

## Evidence-first writing

- Before creating or rewriting website copy, inspect the actual relevant page/component, routes, labels, and behavior. Identify what the product **does now**, not what the name implies.
- Maintain a quick claim-evidence table: `claim | implementation or Owner source | status | safe wording`.
- Every concrete claim needs code evidence, approved product text, or an explicit Owner confirmation. Otherwise mark `[CẦN XÁC MINH]`, omit the claim, or qualify it as a plan.
- Write conversational, natural Vietnamese with direct verbs, visible tasks, grounded examples, and a distinct purpose for every section. Do not add generic marketing padding.
- Avoid repetitive boilerplate such as "hệ sinh thái toàn diện", "giải pháp đột phá", "tối ưu hóa", "minh bạch, hiệu quả và bền vững", "từng bước", "đồng hành" unless the phrase is specifically useful and substantiated.
- Narrative order for the About page: farmer's real crop cycle -> practical friction -> tools currently built -> harvest preparation -> future output-market connection. Avoid repeating the same problem across multiple sections.
- Do not claim the project has listened to actual farmers, tested with farmers, or deployed in a region unless verified. Grounded *illustrative scenarios* must be labeled as examples, not observations.

## UI/UX quality gate

- Preserve existing brand identity, page structure, layout, media, motion, routes, and section order unless explicitly asked to change them.
- Never decorate by default: no added gradients, multiple cards, leaf patterns, icons, badges, glassmorphism, oversized whitespace, or extra CTAs without clear user benefit and Owner approval.
- Prefer consistent spacing with existing sections; use visual hierarchy and real screenshot review over aesthetic claims or only numeric tests.
- Do not change animation libraries or install dependencies without explicit request. Inspect actual dependencies before naming the library. Do not assume GSAP.
- When a task is **content-only**, do not touch layout, style, animation, media, component structure, APIs, database, or backend.

## Execution safety and stopping rule

- Before any edit, report Git branch, HEAD, and working-tree status. Preserve modified and untracked files, especially pre-existing Owner work.
- Allowed edits are limited to files explicitly necessary for the named task. No implicit task expansion.
- Do not run commit, push, checkout, reset, clean, merge, rebase or install dependencies without explicit Owner authorization.
- Build/lint/responsive tests are necessary when code changes, but do not treat passing checks as proof that content is accurate or UI looks good.
- End each task with: **files changed; actual evidence; claims unverified; tests; visual findings; status PENDING_OWNER_REVIEW**. Stop until Owner decides.

## Specialist workflows

- For content, About page, site descriptions, CTA text, product messaging, or feature claims, activate **`mekagreen-grounded-content`**.
- For UI/UX, Hero, spacing, imagery, typography, banners, card design, or visual review, activate **`mekagreen-ui-review`**.
