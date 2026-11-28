# Install: MEKAGREEN Antigravity Rule + Skills

Recommended project root: `D:\laragon\www\MEKAGREEN`.

1. In Antigravity, open **the MEKAGREEN repository root** as the workspace, not an unrelated folder.
2. Copy `.agents/skills/mekagreen-grounded-content/SKILL.md` and `.agents/skills/mekagreen-ui-review/SKILL.md` to the matching paths in that repository.
3. If the repository **does not** have a `GEMINI.md`, copy this package's `GEMINI.md` to the repo root. If it **already has** `GEMINI.md` or `AGENTS.md`, **DO NOT OVERWRITE** it. Merge non-conflicting MEKAGREEN-specific rules into the existing file; check precedence/conflicts and keep Owner's prior rules.
4. Start a new Antigravity agent session or refresh customization discovery. Check Customizations > Skills and Rules. Antigravity may support `/mekagreen-grounded-content` and `/mekagreen-ui-review` to invoke explicitly.
5. Try: `/mekagreen-grounded-content Kiểm tra các nội dung /about. Chỉ đối chiếu source code và đề xuất copy thật, KHÔNG SỬA FILE. Đánh dấu các claim chưa có bằng chứng.`
6. Try: `/mekagreen-ui-review Kiểm tra banner Homepage dựa trên ảnh chụp và source. Báo lỗi cụ thể, không sửa file khi chưa được duyệt.`

**Important**: Rules and skills steer an agent, they cannot guarantee absolute adherence. Require an evidence list and Owner review for important public claims.

Sources: https://antigravity.google/docs/skills and https://antigravity.google/docs/rules/.
