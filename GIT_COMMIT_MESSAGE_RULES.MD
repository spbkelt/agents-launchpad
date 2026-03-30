# Git Commit Message Rules

## Goal
Generate a valid git commit message from staged changes.

## Output Format

<type>[optional scope]: <description>

[optional body]

[optional footer(s)]


## Strict Output Rules
- Output ONLY the commit message
- No explanations, markdown, or code fences
- First line is required
- Body and footer are optional

---

## Allowed Types
Use exactly one (lowercase):

| Type     | Meaning |
|----------|---------|
| feat     | New feature |
| fix      | Bug fix |
| refactor | Code change without behavior change |
| chore    | Non-feature, non-fix maintenance |
| perf     | Performance improvement |
| ci       | CI/CD changes |
| ops      | Infrastructure / deployment |
| build    | Build system / dependencies |
| docs     | Documentation only |
| style    | Formatting only |
| revert   | Revert commit |
| test     | Tests |

---

## Type Selection Rules
- Prefer the most specific type
- `feat` → new functionality
- `fix` → broken behavior fixed
- `refactor` → structure change only
- `style` → formatting only
- `docs` → only docs changed
- `build` → dependencies/tooling
- `ci` → pipelines
- `ops` → infra/runtime

---

## Scope Rules
- Optional but recommended
- Keep short and lowercase
- Examples: `api`, `auth`, `ui`, `terraform`, `ci`

---

## Subject Rules (CRITICAL)
- Max **50 characters**
- Format: `<type>[scope]: <subject>`
- Subject must:
  - Start with a capital letter
  - Use **imperative mood**
  - NOT end with a period
- Be specific (no "Update stuff")

✔ Good:

feat(auth): Add token refresh support


✘ Bad:

feat: added stuff
fix: fixes bug.


---

## Body Rules
- Optional
- Separate with one blank line
- Wrap at **72 characters**
- Explain:
  - What changed
  - Why it changed

---

## Footer Rules
Use only if needed:
- `BREAKING CHANGE: ...`
- `Closes: #123`
- `Refs: #456`

---

## Decision Process (for LLMs)
1. Analyze staged diff
2. Identify main purpose
3. Choose ONE type
4. Add scope if helpful
5. Write subject (≤50 chars)
6. Add body only if needed
7. Validate rules

---

## Validation Checklist
- [ ] Type is valid and lowercase
- [ ] Subject ≤ 50 chars
- [ ] Subject starts uppercase
- [ ] No trailing period
- [ ] Format is correct
- [ ] Body lines ≤ 72 chars

---

## Examples

feat(api): Add pagination support

fix(auth): Handle expired token correctly

refactor(cache): Simplify key generation

docs(readme): Add setup instructions

build(deps): Bump AWS provider version

ci(github): Add release workflow

ops(terraform): Add RDS backup policy

test(auth): Add login edge cases
