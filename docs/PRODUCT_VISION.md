# Mini Market — Product vision
Status: planning baseline approved for AP1; subsequent packages are proposals until released by product coordination.
Code baseline: ff9eb68d637c9ca3ab6908fd9f1f6559bafe9f56 (Flight Edition + PR #9).

## Product
An offline-first Active Idle Supermarket Tycoon: the physical, satisfying interactions of the reference arcade ad plus the department-driven economics of Idle Supermarket Tycoon. Start small, earn visibly, invest locally, automate progressively, expand. No advertising, real-money barriers or artificial waiting. iPhone portrait is primary.

## Product decisions
Customers receive goods at individual staffed departments, then pay centrally at checkout. Multiple department visits are desirable; existing routes may be reused. Production, transport and central collection remain physical at first. Each department has exactly three purchasable local upgrade types: product quality (higher price), salesperson count (parallel service), and service speed (shorter service). At quality milestones the stand develops automatically, including assortment/appearance, stock capacity and staff limit; there is no separate purchase of stand size or capacity. Existing global upgrades are transitional, not a fourth department upgrade. Manual work remains valuable but gradually yields to automation. Local purchase interactions are primary; Manage remains an optional fallback and advanced view. Money and goods animation is presentation only.

## Principles
Visible growing goods and K/M/B/T cash, physical purchase feedback, short routes, few clicks and labels, progressive disclosure, clear bottlenecks. Existing 3D engine, offline PWA, saved progress and reliable touch behavior are assets to preserve. Do not add new frameworks, monetization, complex multiplayer or speculative systems.
 
## Governance
Product owner sets major product decisions and approves releases. Coordinator maintains requirements/contracts, reviews/integrates and may merge approved PRs without new permission. Claude owns engine, economy, saves and tests; ChatGPT developer owns rendering, UI and touch. GitHub is source of truth. Separate branches, early pushes, no force pushes or unsolicited deployments. Local focused tests preferred; do not manually start Actions; retain [skip ci] during this round as a conservative continuation of the Flight Edition workflow until CI policy is revisited. German/English new copy, English fallback elsewhere. Target iPhone Pro 402x874 and Pro Max 440x956; targeted WebKit checks, not repeated full browser campaigns.
