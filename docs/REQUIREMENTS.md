# Requirements and acceptance criteria
Status: AP1 approved to implement; later requirements are backlog, not release authorization. Numbers, prices and future product choices are provisional. See DEPARTMENT_CONTRACT.md.

| ID | Requirement | Acceptance / scope |
|---|---|---|
| DEP-01 | Staffed local departments | AP1 tomato stand; shoppers queue, obtain stock through service and then pay centrally. |
| DEP-02 | Quality upgrade | Raises integer unit price only via engine; no credit before payment. |
| DEP-03 | Staff count upgrade | More simultaneous service slots up to derived cap. |
| DEP-04 | Service speed upgrade | Shorter service time, unchanged quantities and revenue per item. |
| DEP-05 | Automatic quality milestones | Derived development stage, capacity, staff cap and visual stand change; no fourth upgrade. Prototype may keep tomato identity; new assortment is AP2/AP5. |
| UX-01 | Physical purchases | Existing unlock pads retained; new building purchases physical. |
| UX-02 | Local upgrades | Tap stand, compact three-row panel, no mandatory category navigation. |
| UX-03 | Exactly three local upgrades | Quality, staff, speed; Manage fallback permitted. |
| UX-04 | Bulk upgrades | x1/x10/MAX, respecting all gates and exact ledger; AP4. |
| UX-05 | Minimal HUD and guidance | Relevant arrows and information on demand; AP4. |
| SAT-01 | Growing carried goods | Visible distinction small/full/large loads, bounded models. |
| SAT-02 | Visible carried cash | Visual only, reflects spendable balance, bounded models. |
| SAT-03 | Flying goods/cash | Preserve PR9, clear effects on cancellation/reload. |
| SAT-04 | Physical investment animation | Committed purchase triggers feedback, never controls booking. |
| SAT-05 | Visible rewards and expansion | Milestone construction feedback; reduced motion and low power respected. |
| AUT-01 | Manual start | Player can supply and serve prototype before hiring; no startup deadlock. |
| AUT-02 | Early staff | First seller affordable through real sales; visible relief. |
| AUT-03 | Automated production and transport | Reuse farm/helper systems, later improve bottlenecks. |
| AUT-04 | Automated checkout | Preserve existing cashiers and central ledger. |
| AUT-05 | Cash room to account | Later unlock automatic deposit, preserve cash in transit. |
| ECO-01 | Department economics | Independent levels and measurable throughput. |
| ECO-02 | Rising values | Quality increases price with milestone jumps; tune using real engine. |
| ECO-03 | Money tiers | Preserve K/M/B/T and safe integer ledger. |
| ECO-04 | Bottlenecks | Demand, stock, service, checkout; test actual throughput. |
| ECO-05 | Active play valuable | Keep manual assistance meaningful, not compulsory forever. |
| EXP-01 | Compact start | Retain short Flight Edition routes. |
| EXP-02 | Visible physical growth | New stand appearance and later building expansion. |
| EXP-03 | New sales areas | Extend only after prototype product test. |
| EXP-04 | Parking | Later backlog, reuse demand system. |
| EXP-05 | Floors/locations | Optional endgame, separate approval. |
| PLY-01 | Carry capacity | Preserve existing upgrades; simplify access later. |
| PLY-02 | Walking speed | Later permanent speed upgrades, no premature sprint removal. |
| PLY-03 | Short routes | Avoid needless trips, queue deadlocks and unreachable pads. |
| PLY-04 | Less repetition | Automation plus local/bulk upgrades. |
| PLY-05 | Role evolution | Later player mainly invests, expands and assists. |
| TEC-01 | Offline | Installed build cold-starts offline with saved progress. |
| TEC-02 | Saves | Migration preserves cash, goods, owned upgrades, XP and valid customer baskets; no reset. |
| TEC-03 | iPhone | Pro portrait primary; touch and scrolling intact. |
| TEC-04 | No monetization | No ads, paid currencies, network requirement. |
| TEC-05 | Performance | Bounded objects, focused regression tests and measured render cost. |

## AP1 release gate
One integrated tomato prototype. Tests: no-stock, no-staff, manual service, hire/speed/quality, concurrent sellers, checkout/withdrawal, customer walkout, save during service and restore, old save compatibility, existing non-prototype customers and cash feedback. Use headless tests for logic and targeted iPhone/WebKit tests for UI. Verify first earnings and first seller attainable; compare baseline progression rather than arbitrarily retuning the economy. No broad content expansion or release until coordinator review and owner playtest.

## Mandatory AP1 engagement amendment
See [AP1_ACTIVE_DEMAND.md](AP1_ACTIVE_DEMAND.md) for ENG-01–05. These requirements extend the AP1 release gate following the owner's flight playtest; demand and meaningful active assistance must be addressed in AP1, not deferred.
