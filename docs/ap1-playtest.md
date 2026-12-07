# AP1 iPhone playtest

Build from the integration branch with `VITE_API_URL= npm run build:ap1`. Serve its `dist` directory at a dedicated HTTPS origin or scope for the playtest. On iPhone, open that address in Safari and add **Market AP1** to the Home Screen as a web app. Open the installed icon online until “Ready for offline play” appears.

The build mode always supplies `{ ap1: true }` to GameEngine, including after reload, import and reset. The playtest starts with a separate local save and backup key and no cloud connection. The standard `npm run build -- --base=./` uses the Flight Edition gate and its usual save key.

## Playtest route

1. Walk through the tomato patch and carry tomatoes to the stand. Use the marked spot at the stand to serve. Once someone is ready to pay, go to the till and then collect the pile beside it.
2. Tap **Upgrades** beside the tomato stand. Hire the first seller, then try quality, another seller and service speed. The panel names the next automatic expansion; quality 10, 25 and 50 advance the stand's appearance and engine-provided limits.
3. When shoppers queue, visit the staffed stand and till to help. Notice where you can act, whether waiting shoppers are readable, and whether there's a worthwhile task between jobs after five and fifteen minutes.
4. Save progress, close the web app, enable flight mode and reopen from its icon.

The browser test uses the real production engine and walk routes. The first hire is funded by sales and collection from a fresh game. The test funds later quality milestones deliberately to verify all four stages without a long simulation. It confirms offline restart by stopping the HTTP origin and excludes a physical-device performance measurement.
