# Development roadmap — current priority (2026-12-09)

AP3C engine and live rendering integrated together in PR #30 (includes PR #26), baseline 4859235b0e4d4fe19122d8cfb593160d65293edb. Development acceptance only; physical iPhone and final product gates outstanding. Owner postpones extended playtest until the compact logistics redesign. The published Flight Edition is unchanged.

| Order | Package | Owner | Status / gate |
|---|---|---|---|
| 1 | AP1 / AP1D compact growth and service | Both | Integrated development baseline |
| 2 | AP2A–C department economy and local upgrades | Both | Integrated; no Premium Brand in AP2 |
| 3 | AP3A–D arcade art, demand, parking and checkout | Both | Integrated revision 2; outstanding throughput and device targets documented |
| 4 | AP4A layout and central supply contract | Claude | Authorized now; review contract before engine changes |
| 5 | AP4C isolated visual concept and fixtures | ChatGPT | Authorized now in parallel; no runtime activation |
| 6 | AP4B engine, routes, logistics and save compatibility | Claude | After AP4A contract approval |
| 7 | AP4C live visual implementation | ChatGPT | After reviewed shared layout/engine; retain existing visuals where possible |
| 8 | AP4D integrated test build | Both | Shared geometry, save/offline and targeted browser regressions, physical smoke/performance |
| 9 | AP4E balancing and extended product playtest | Both / PO | Actual play before further large features; private test publication only explicitly approved |
| Later | Remaining menu-free polish, player progression, bounded offline earnings, automation, further expansion/sites | Both | Reprioritize after AP4 feedback |

Current binding direction: [AP4 Compact Supermarket & Central Logistics](AP4_COMPACT_LOGISTICS.md). Broad ground-level parking, short customer/player routes and a central finite automatically replenished supply area replace the current distributed production concept in the proposed new mode. No required carton unpacking or new products. Preserve three department upgrades, regular 4-seller cap, AP3C individual service curves and cash/stock integrity. Existing AP2 remains a comparison baseline until safe integrated AP4 activation. This replaces prior AP4 label and moves selected old AP6/AP9 items forward. The earlier product playtest gate is deferred, not passed.

## Development process
GitHub is source of truth. Claude owns engine/shared types, ChatGPT owns isolated UI/rendering. Separate branches and PRs; coordinator approves contract and exact heads, then integrates; no unilateral merge/deploy. No parallel changes to shared coordinates or main.ts/GameRuntime.ts/WorldRenderer.ts outside assigned integration. No manual Actions or unnecessary long simulations; use targeted tests and [skip ci] under existing temporary project practice until explicitly revised. Report test failures and hardware limitations, preserve saves and offline functionality.

## Historical roadmap (superseded order; retained for traceability)

# Development roadmap
Flight baseline ff9eb68d637c9ca3ab6908fd9f1f6559bafe9f56. AP1 is authorized; subsequent APs are ordered proposals.

| Version | Package | Claude (engine) | ChatGPT (experience) | Gate |
|---|---|---|---|---|
| 0.2 | AP1 Department prototype | Tomato state, service, three upgrades, pricing, saves, tests | Isolated local panel, stand/staff rendering, fixtures | Integrated iPhone prototype |
| 0.2 | AP2 Quality progression | Milestone rules, exact prices, caps | Visible stand/assortment transitions | Product test, approve stages |
| 0.3 | AP3 Satisfying | Typed committed purchase/transfer events | Larger stacks, visible cash, investment effects | Ledger unchanged, bounded effects |
| 0.3 | AP4 Menu-free | Local and bulk purchase APIs | Local UI, reduced HUD, guidance | No required Manage for core loop |
| 0.4 | AP5 Department rollout | Existing 15 products grouped sensibly; expand service model | Common modular stands | All departments tested, brand transition approved |
| 0.5 | AP6 Automation | Staff, logistics, production | Visible flows | No repetitive forced work |
| 0.5 | AP7 Player | Carry and movement | Visual effects | Mobile comfort |
| 0.5 | AP8 Idle | Bounded away income and account deposits | Return reward | No duplicate claims, offline saves |
| 0.6 | AP9 Expansion | Building, parking, demand and checkout | Physical expansion | Routing/performance |
| 0.7–1.0 | AP10 Endgame | Long-term economy, optional new sites | Visual progression | Separate product approval |

## Round 1
Both start from the merged planning baseline. Claude branch claude/v02-department-engine; ChatGPT branch chatgpt/v02-department-experience (session-assigned names acceptable). Read all four planning docs. Each opens own PR, no unilateral merge or deploy. Claude owns engine and shared types; ChatGPT owns isolated UI/render components and fixtures. No concurrent edits to main.ts, GameRuntime.ts, WorldRenderer.ts or shared types; integration is a separate coordinator-assigned patch after both reviews. AP1 logic is opt-in by a single engine feature gate/default off until integration; the old playable loop must remain the default. No duplicate permanent feature flags after release decision. Prototype tests enable it explicitly. UI PR must be buildable on its own with fixture data, not show mock economics in normal gameplay. Integration consumes real API and turns on prototype for an approved test build. Do not change published Flight Edition.
 
AP2–AP10 start only when coordinator assigns them. Test economy headless; don't repeat long simulation for visual-only changes. Report exact base/head, changes, tests actually run, assumptions, unresolved risks. Push early. Preserve licenses, offline cache and existing save semantics. No manual Actions; [skip ci] for this round pending explicit CI policy update.

## AP1D priority amendment
Before AP2, implement [compact start and physical growth](AP1D_COMPACT_GROWTH.md), MAP-01–06. AP1C is merged as a development baseline; the owner deferred the physical playtest, so the final product gate remains open. This pulls a limited portion of AP9 forward; parking, additional locations and other expansion content remain later work.
