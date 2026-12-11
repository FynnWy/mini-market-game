# Current priority amendment — 2026-12-11

AP4G-A2 (PR #40) and AP4G-B2 (PR #39) merged. Fynn approved B2 visuals on Dec 10 and all recommended product decisions on Dec 11: Plan D / Layout 9, S7, later office, central vault, automatic banking only in AP6. [Binding AP4G product and implementation contract](AP4G_PRODUCT_QUALITY.md) takes precedence over all older proposals and the historical roadmap below.

| Order | Work package | Owner | Status |
| --- | --- | --- | --- |
| 1 | AP4G-A/B concept and evidence | Both | Merged, PO approved |
| 2 | AP4G-C1/C2/C3 | Claude | C1 (layout 9, opt-in; shared interface in [AP4GC_LAYOUT9.md](AP4GC_LAYOUT9.md) §2) in review; C2 economy/office and C3 migration/recovery next |
| 3 | AP4G-D1/D2/D3 | ChatGPT | Authorized in parallel: art/UI/animation components; production integration after shared interface acceptance |
| 4 | AP4G-E | Both / coordinator / PO | Integration, technical acceptance, separately approved private build and physical iPhone test |
| 5 | AP5 | Both | Deferred until AP4G acceptance |
| 6 | AP6–AP9 | Both | Proposals only; banking belongs to AP6 |

No publication authorization. AP4E/F live test version remains unchanged. Preserve all saves, editions and offline capability; no unnecessary CI or simulations.

---

# Development roadmap — current priority (2026-12-09)

AP4D integrated in PR #35, baseline f1e075ae3650f447e66086410b77700024e5f07b. Initial owner physical playtest confirms positive core loop and identifies patience, staff prices, cash carry and tap-to-upgrade improvements. Development acceptance only; extended human playtest and measured device performance remain open. Existing editions and saves remain protected.

| Order | Package | Owner | Status / gate |
|---|---|---|---|
| 1 | AP1–AP3 service, economy, arcade art, demand | Both | Integrated development baseline |
| 2 | AP4A–D compact layout, central logistics and live integration | Both | Integrated; first playtest feedback received |
| 3 | AP4E balancing and patience | Claude | Authorized now; targeted measurements |
| 4 | AP4F gameplay and UX polish | ChatGPT | Authorized now in parallel; engine previews and warning integration after API review |
| 5 | AP4E/F integration and repeat playtest | Both / PO | Required before next major feature; offline/device checks, private publication only explicitly approved |
| 6 | AP5 player progression | Both | Proposed: useful carry/speed progression, assess replacing hold-sprint with permanent speed; review before implementation |
| 7 | AP6 automation and idle | Both | Proposed: meaningful automation, later automatic cash deposit, bounded offline income and exactly-once claims; review before implementation |
| 8 | AP7 long-term progression | Both | Proposed: meaningful visible milestones, automatic goal rewards if approved, relevant investments, aim for motivating 5–10 h first-market play (not measured) |
| 9 | AP8 additional supermarket locations | Both | Proposed: retain existing market income and progress; no forced reset; separate economy/save contract |
| 10 | AP9 final polish | Both | Proposed: graphics, audio, animation, performance and reliability; reassess after playtests |

Current binding scope: [AP4 Compact Supermarket & Central Logistics](AP4_COMPACT_LOGISTICS.md) and [AP4E/F First physical playtest corrections](AP4EF_PLAYTEST_POLISH.md). AP5–AP9 are approved roadmap direction, not implementation authorization. No additional currencies, advertising, purchases, supplier management, compulsory minigames or new mandatory menus. Preserve active arcade loop, eight families/15 products, three department upgrades, regular 4-seller cap, individualized service curves, compact layout and central finite supply. Long-term progression must follow evidence, not arbitrary grind.

## Development process
GitHub is source of truth. Claude owns engine/shared types, ChatGPT owns UI/rendering. Separate branches and PRs; coordinator approves exact heads and integrates; no unilateral merge/deploy. No parallel changes to shared coordinates or shared entrypoints outside assigned integration. No manual Actions or unnecessary long simulations; targeted tests and [skip ci] under existing temporary project practice until explicitly revised. Report baseline failures and hardware limitations, preserve saves and offline functionality.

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
