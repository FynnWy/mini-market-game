# AP1B presentation handoff

The 55-second reference clip shows a short circuit from production to delivery, collection and an investment on the floor. Around 00:06–00:18, physical bread piles signal supply, the player carries bread to the counter and customers keep arriving. Around 00:21–00:33, the player collects coins and spends them at a nearby upgrade. Later, an order bubble communicates quantity and a full destination visibly interrupts the flow.

## Use this reference for later packages

- Test a busy scene with customers moving, waiting and receiving service. Make the next useful action recognizable from the world before adding instructions.
- Show stock, work in progress, and money with objects near their sources. Give actions short feedback on arrival or completion. When the destination is blocked or empty, show why at the destination.
- Keep production, carrying, service, collection and investment close enough to make a short useful route. Automation should leave a worthwhile way to help under pressure.
- Use one local action or message per bottleneck. Prioritize a legible portrait viewport and bounded objects over exaggerated stacks or extra HUD panels. Use the existing Mini Market models and style.
- Treat the clip as a presentation reference. Confirm sustained demand and a useful active loop through the ENG-04 engine scenarios and the owner's integrated playtest.

## Integration

- Import `styles/department-panel.css` only with the approved prototype. Instantiate `DepartmentPanel` with `(id, kind) => engine.purchaseDepartmentUpgrade(id, kind)` and `DepartmentTrigger` with that panel. Pass real views from `engine.getDepartmentViews()` to both. Use the existing camera projection and in-viewport touch bounds for the trigger; block gameplay input through the existing dialog lifecycle.
- Pass the same views, animation clock, low-power and reduced-motion flags to `DepartmentDisplays`. Supply the renderer's existing engine-to-world projection. Once integrated, render the prototype stand in place of the old tomato shelf while retaining its normal stocking interactions. Leave customers to the real world renderer.
- Replace the local structural contract in `DepartmentPresentation.ts` with type imports from Claude's contract module at integration. Refresh the dialog from the authoritative view after a purchase. Pass the engine's disabled or rejected reason through unchanged.
- Stock, waiting customers, and active services are enough for factual stand signals. “Help here” is an affordance, without a claim about whether the player is currently accelerating the service. Call `CheckoutQueueCue.update(state.customers, prototypeEnabled)` at presentation cadence with the existing cashier spot. It counts only stationary primary-queue customers; color reflects whether a customer is currently paying. Coordinate any need for an authoritative helper/throughput indicator before extending shared fields.
- `e2e/fixtures/ap1b.html` is a development-only fixture. It uses synthetic customer positions and no live department logic. Run `e2e/ap1b-department.spec.ts` against Vite dev. The normal gameplay entry point and the shipped build stay on the reviewed Flight Edition until approved integration.

## Fixture evidence

The iPhone portrait fixture puts up to 48 customers through the existing renderer and shows 8 waiting and 2 active at the supplied stand. In the Chromium low-power comparison, the same frame used 457 draw calls with the department and 400 with just its visuals hidden. That is a renderer measurement, not an FPS result on a physical iPhone. The stress case sends 36 existing cash events across three checkouts and 12 produce handoff events; active effects respect existing limits, clear, and show each ledger-backed pile total.
