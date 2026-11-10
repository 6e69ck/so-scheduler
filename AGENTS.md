# AGENTS.md — Workspace Memory & Agent Rules

## 1. Directory Structure (`./.agents`)
- `./.agents/MEMORY.md` — Routing index only (pointers + trigger keywords; hard cap ~15,000 chars).
- `./.agents/memory/projects/<project>/` — Subdirectory per project storing feature markdown files, linked when features depend on each other.
- `./.agents/memory/decisions/` — One file per decision changing default behavior.
- `./.agents/memory/context/` — Temporary active context (prunable).
- `./.agents/memory/YYYY-MM-DD.md` — Raw daily log notes.
- `./.agents/archive/` — Superseded documents retained as historical records.

## 2. The Four Write Rules
1. **Provenance Tags:** Every fact line in projects and decisions must carry a tag: `[stated]`, `[observed]`, `[inferred]`, or `[suggested]`. Never record human decisions without a direct human turn.
2. **Recurrence Gate:** Inferred patterns need 3+ independent signals across 2+ distinct sessions. Explicit corrections take effect immediately. Store failures as data ("when X broke, Y fixed it").
3. **Supersession:** Edit in-place by striking through old lines (`~~old~~ superseded YYYY-MM-DD`) next to the new tagged line. Never delete history.
4. **Non-Redundancy:** Store only non-derivable knowledge. Never store fetched data, generated plans, or git-tracked info. Verify current state live.

## 3. Read Path & Feature Linking
- Boot reads **ONLY** `MEMORY.md` and core identity files. Search memory (max 5 sources) before answering prior work/decisions. Include file path, tag, and date.
- **Feature Tracking:** For every feature created, create a markdown file under its project subdirectory in `./.agents/memory/projects/<project>/` if it does not exist. If it depends on pre-existing features, include markdown links connecting them.
- If sources conflict, state the conflict, prefer better evidence, and fix the canonical file.

## 4. Maintenance & Tiers
- Update `MEMORY.md` in the same commit as detail-file changes. Consolidate daily notes and index when approaching caps.
- **Tiers:**
  - *ROM:* Standing instructions & MEMORY.md (loaded at boot).
  - *RAM:* Context & daily notes (rewritten/compacted freely).
  - *Disk:* Projects and decisions (tagged, append/strike history).
  - *Tape:* Archive (frozen, never edited).

Agents must consult `.agents/MEMORY.md` before answering questions about prior workspace decisions or implementation history.
