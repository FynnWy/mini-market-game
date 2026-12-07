# AP1D-B · Rendering the growing market

## Existing scene

- `WorldRenderer.drawEnvironment` draws outdoor ground and paths. `drawMarket` puts a single tiled floor, wall segments from `STORE_WALLS`, a market sign and checkout accents over it. `batchStaticWorld` merges that scenery by material, and replacing a wall or floor currently requires rebuilding that shared batch.
- `StoreDisplays` already gates shelves and yard floors on `shelfBuilt` and uses `unlockedProducts` for stock. It also owns individual machine placeholders. `DepartmentDisplays` owns the AP1 tomato stand. These live groups can stay independent of the building shell.
- `PurchasePadDisplays` derives local offers from `purchasePadViews` and fence/sign visuals from `lockedAreaViews`. The existing market floor extends beneath those displays.

## Integration after the layout contract and engine are merged

1. Read the active zone IDs, geometry, openings and purchase anchors from the shared layout. Leave unbuilt zones as outdoor ground and draw only the next available extension's existing purchase pad at its contract anchor. Reuse ledger status and existing purchase interactions.
2. Keep permanent scenery in the existing static batch. Batch floor, tiles and walls by rebuildable zone or boundary. On a committed layout change, swap the affected batches together in one render update, including any removed wall at a new opening. Dispose the replaced geometry and keep station meshes under their existing owners.
3. Add a brief cosmetic construction cue above the finished floor. A subtle sweep or edge highlight can reveal the new section while its walkable surface and opening already match the engine. Play the cue only on a live unlock. Show restored layouts immediately and skip the cue with reduced motion. Keep the low-power version to one simple effect.
4. Verify the starter area, first and later unlocks, old boundary removal and saved restarts against the shared layout. At 402 × 874, check that the next purchase pad, newly opened passage, existing stations and cash remain visible with the current camera.

The shared layout provides the coordinates. The engine migration determines which scene groups change together on unlock or load.
