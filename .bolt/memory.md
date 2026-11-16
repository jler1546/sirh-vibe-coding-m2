# Project memory

## Product intent & audience

- SIRH (Système d'Information Ressources Humaines) — HR information system web app
- French-language interface (user communicates in French)
- Referenced remote repo: `github.com/jler1546/sirh-vibe-coding-m2`
- Project name suggests "vibe coding" methodology, possibly milestone/module 2 (M2)

## Brand personality & voice

- Functional, task-oriented HR tool tone
- Responses delivered in French per user preference

## Visual design & UX direction

- Multi-page architecture: `index.html` (login/connexion), `accueil.html` (home), `modules.html` (modules listing)
- Shared assets: `navigation.js`, `app.js`, `styles.css` — common elements across pages
- No framework detected; appears to be vanilla HTML/CSS/JS

## Decisions, constraints & rationale

- Current Bolt workspace is NOT a Git repository; cannot checkout remote branches directly
- Remote branches are organized by feature area (e.g. `Connexion,-accueil-et-éléments-communs-(CORE-RH)`)
- User referenced branch with "FUSION" suffix (`CORE-RH-FUSION`); known branch in BOLT-PROMPT.md is `CORE-RH` without "FUSION" — discrepancy noted but unresolved
- Cloning remote repo would require GitHub URL confirmation and access token if private

## Open questions & assumptions

- Does user want to clone `jler1546/sirh-vibe-coding-m2` into this workspace?
- Is the repo public or private (needs token)?
- Is "FUSION" a new branch variant or a naming error?
- What is the relationship between current workspace files and the remote repo — are they a fork, copy, or independent?
- BOLT-PROMPT.md exists in workspace and references branch names — its full content not yet reviewed