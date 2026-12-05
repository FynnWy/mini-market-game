# AP1 Department interface contract
Status: initial binding implementation contract for parallel work; provisional balancing, not release approval. Changes to this contract require coordination before either PR changes shared assumptions.

## Scope and behavior
Prototype ID tomato; it maps to existing ProductId tomato and existing shelf/plot. Other stands remain on the current customer flow. Retain stock supply, helper harvest/stock, central checkout and existing sales events. A service slot belongs to one customer; a customer belongs to at most one slot. Waiting customers use stable order, no stock duplication/reservations that can be stranded. At completed service transfer actual available stock into customer basket once; no revenue or XP until existing checkout succeeds. Preserve basket capacity, secondary visits, walkouts/returns and queue routing. If stock absent, wait/leave through existing behavior; release slot when customer leaves. With zero paid sellers, the player can serve by standing in designated reachable service zone; if absent no service; once hired, sellers operate independently. Manual assistance must not double-serve a customer. Test manual starter loop; if untenable, report and propose an alternative rather than silently retuning. Seller staff is distinct from logistics helpers. Speed affects service duration; quality affects price only, except derived milestone stage/capacity/staff limit. No separate stand expansion purchase.

## Pricing and saves
Use existing checkout-time pricing convention in AP1 (no basket quote changes); all prices are safe integers. Existing brand multiplier remains active unchanged for all products, including tomato, and quality adds a prototype-only multiplier through a single authoritative price path. Do not remove or refund brand or change contracts/drive-through semantics without approval; check shared salePrice consumers and preserve their established rules. Any later redistribution of brand progression needs an explicit migration plan. New department fields default safely for old saves, do not overwrite balances/inventory/XP/upgrades. Save/restore in-flight service must either preserve valid progress or reset transient work without changing stock/basket. No automatic purchases on load. Retain PR9 sale/cashPickup events.

## Shared API (Claude owns implementation and types)
Proposed exact new module src/game/data/departments.ts exports DepartmentId = 'tomato', DepartmentUpgrade = 'quality' | 'staff' | 'speed', and read-only DepartmentView, DepartmentUpgradeView and DepartmentCommandResult. UI may use local structural fixtures without importing a not-yet-merged module. No duplicate engine types after integration.

```ts
type DepartmentId = 'tomato';
type DepartmentUpgrade = 'quality' | 'staff' | 'speed';
interface DepartmentUpgradeView {
  kind: DepartmentUpgrade;
  level: number;
  maxLevel: number;
  cost: number | null; // null at max
  available: boolean; // all engine gates incl affordability
  reason?: string;
}
interface DepartmentView {
  id: DepartmentId;
  productId: 'tomato';
  position: { x: number; y: number }; // engine coordinates
  servicePosition: { x: number; y: number };
  qualityLevel: number;
  staffCount: number;
  speedLevel: number;
  developmentStage: number;
  nextStageQuality: number | null;
  salePrice: number;
  serviceDurationMs: number;
  maxStaff: number;
  stock: number;
  stockCapacity: number;
  waitingCustomers: number;
  activeServices: number;
  upgrades: readonly DepartmentUpgradeView[];
}
type DepartmentCommandResult = { ok: true } | { ok: false; reason: string };
```

GameEngine exposes getDepartmentViews(): readonly DepartmentView[] and purchaseDepartmentUpgrade(id, kind): DepartmentCommandResult. Feature disabled => empty views and rejected purchase. Every command validates fresh state and uses existing ledger; UI has no authority. Positions and all economics supplied by engine; no formulas in rendering. Stage/upgrade event may use existing GameEvent upgrade plus typed department payload (id/kind/oldStage/newStage), owned by Claude; coordinate any additional events. Prototype initial quality=1, paid staff=0, speed=1; costs, duration, milestones and caps are configurable proposals to be tested, not product commitments. Keep AP1 tomato stock identity even at stage changes to avoid new product migration; later assortment changes AP2/AP5.

## File boundaries
Claude: src/game/data/departments.ts, new systems/DepartmentSystem.ts, CustomerSystem, CheckoutSystem or price helper, UpgradeSystem, GameEngine, SaveSystem, game/types.ts, logic tests. No main.ts, GameRuntime.ts, WorldRenderer.ts, CSS or PWA edits.
ChatGPT: new isolated src/game/ui/DepartmentPanel.ts, src/game/rendering/world/DepartmentDisplays.ts, dedicated stylesheet/component tests, fixture/demo only; existing CarriedGoods and associated isolated rendering may be improved if it does not need shared wiring. No engine/data/types changes. Keep panel compact, touch accessible, 3 upgrade rows, show price and next stage, disabled reasons, close on demand; preserve scrolling, controls, reduced motion, low power. No live fake UI in main. Fixture tests must be explicitly marked; do not claim end-to-end engine integration.
Coordinator after review assigns integration patch for main.ts/GameRuntime.ts/WorldRenderer.ts, real view and purchase callback, stylesheet imports, event wiring, test gate. Normal gameplay remains Flight Edition until integration approved. Both PRs report integration instructions. Use existing 3D assets; no full renderer rewrite. 
