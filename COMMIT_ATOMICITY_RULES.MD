# Commit Atomicity Rules

## Goal
Each commit must represent one coherent change.

## Hard Rules
- Do not mix unrelated fixes/features/refactors
- Do not mix formatting-only changes with logic changes
- Do not mix dependency/build/CI changes with product logic
- Do not include opportunistic cleanup unless required
- Commit must be safely revertable on its own

## Soft Limits
- Target <= 200 changed lines
- Warn > 300 changed lines
- Warn > 8 files
- Warn if > 3 top-level directories touched

## Allowed Combined Changes
- Feature/fix + tests for that same behavior
- Feature/fix + docs for that same behavior
- Migration + code required for that migration

## Split Triggers
Split when:
- more than one intent is present
- more than one subsystem is changed without one clear purpose
- commit message requires "and"
- revert would partially break behavior
