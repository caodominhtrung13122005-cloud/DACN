---
name: mekagreen-grounded-content
description: Writes and audits factual, natural Vietnamese website copy for MEKAGREEN using actual React components, routes and verified feature status. Use for About page, homepage text, feature descriptions, headlines, CTAs, product claims, farming stories, UI microcopy, and content rewrites; prevents generic AI marketing language and invented functionality.
---

# MEKAGREEN — Grounded Content Writer / Auditor

## Purpose

Create content that sounds like a real local agricultural product, not stock AI marketing. **Evidence before copy; concrete user activity before adjectives.** This skill does not itself authorize code edits.

## Strict workflow

### Gate 0 — identify task scope

1. Is the request to **draft content only**, **review copy**, or **apply approved copy**? If content-only, produce text without modifying the repo.
2. Locate the actual route, page/component and relevant data dependencies. Respect the project's existing `GEMINI.md` / `AGENTS.md`.
3. Establish page constraints: existing section order, headings, character limits, links/anchors, responsive text wrapping. No assumed animations or library.

### Gate 1 — read product reality

Read relevant public React/TS/TSX files, the route table and component props. Review UI states, placeholders, `disabled`, mocks, hardcoded data, empty states, and actual data fetches. Use a read-only check of other modules only when necessary and explicitly within scope. Never inspect `.env` or secrets.

Create internal evidence inventory:

| Claim / feature | Evidence path and symbol | Status | Allowed wording |
|---|---|---|---|
| Field/region manager | specific file + behavior, if verified | implemented / UI-only / planned / unknown | describe precisely |
| Crop season and care logs | verified view + data flow | status | describe precisely |
| Meka AI assistant / plant analysis | verified backend path (`POST /api/farming/ai-assistant` / `/farming-solutions/ai`) or UI-only | status | 'đang phát triển' / 'định hướng hỗ trợ' unless backend inference proven working |
| Buyer transactions / output market | actual implemented flows or placeholder | status | future direction unless proven working |
| Contact form | actual enabled submission and backend handling | status | avoid promises when disabled |

**A visible button or page is not proof that the operation behind it works.** A mock API response is not an operational integration. If no implementation evidence exists, say `CHƯA XÁC MINH`, not `ĐÃ TRIỂN KHAI`.

### Gate 2 — narrative architecture

For `/about`, preserve the Owner's current eight-section layout unless explicitly changed, with only one job per section:

1. Hero: a relatable Southern Vietnamese farmer and the value proposition in a few lines.
2. Story: what happens during a crop cycle, concrete actions and stakes; do NOT repeat technical feature lists.
3. Product: specific supported workflows that actually exist, illustrated by an everyday *hypothetical* user journey clearly framed as an example.
4. Mission/vision/values: concise mission, future aim and values tied to actual behavior; no repeated feature paragraph.
5. Problems: three short, testable pains; do not rewrite the full story.
6. Roadmap: current vs planned, with conditional dates and honest status labels; no guaranteed releases.
7. Audiences: farmer first; buyer and partner cards explicitly labeled future-facing when not implemented.
8. Contact: only viable channels verified in code/Owner input; no false promises, disabled form must stay disabled without separate authorization.

The content should tell a story across the real crop cycle: **chuẩn bị vùng trồng → theo dõi mùa vụ → chăm sóc → chuẩn bị thu hoạch → (định hướng) kết nối đầu ra**.

### Gate 3 — compose natural, grounded Vietnamese

- Headings tell the visitor something useful; avoid repeated rhetorical questions ("MEKAGREEN là ai?" / "Vì sao ... ra đời?") if earlier sections already answer them.
- Prefer concrete verbs: `lưu`, `xem lại`, `ghi nhận`, `theo dõi`, `chọn mùa vụ`, `chuẩn bị lịch chăm sóc` **only when supported by actual UI/logic**.
- Use everyday scenarios without fabricating field research: e.g. `Ví dụ, khi nhà vườn muốn xem lại các công việc đã ghi trong một mùa vụ...` if functionality exists.
- Be brief. One clear takeaway per section; avoid re-explaining pain points in both Story and Problems.
- No fake social proof, pilot locations, team backgrounds, metrics, testimonials, or contact details. Flag these as Owner inputs instead.
- No AI filler: avoid excessive `hướng đến`, `mong muốn`, `từng bước`, `hệ sinh thái`, `giải pháp toàn diện`, `đột phá`, `chuyển đổi số`, `bền vững`, `minh bạch`.
- Never remove truthful qualifiers solely to sound more confident. Use confident direct voice for *verified existing features*, and clear conditional language for future features.
- When user asks for copy only: no code, no component redesign, no image generation, no new assets.

### Gate 4 — content audit before proposing

For each section: state `purpose`, `new copy`, `real feature alignment`, `unverified assertions`, `repeated idea risk`, and `CTA destination/status` if applicable.

Pass only if:
- No made-up claims, contacts, tests, user numbers, farms, geography, partnerships.
- Every status is supported or qualified.
- Farmer-first narrative is coherent and no paragraph exists just to sound impressive.
- Content does not imply forms or buyer transaction functions work when they do not.
- No two adjacent sections deliver the same point.
- CTA wording matches the actual destination and ability to complete the action.
- Planned features are labeled honestly.

### Gate 5 — explicit approval before repo editing

Draft first. Never apply new copy to the frontend until the Owner clearly asks for implementation. If approved, edit text only in the applicable components without changing structure, CSS, graphics, animation, route logic, API, backend or database. Verify text clipping, links, disabled status, lint/build, and responsive screenshots. Report exact file edits and stop at `PENDING_OWNER_REVIEW`.

## Output contract

1. Short factual inventory (what is confirmed vs uncertain).
2. Full user-visible copy ordered by existing page sections.
3. Compact list of claims needing Owner verification (only if relevant).
4. No UI redesign unless requested.
