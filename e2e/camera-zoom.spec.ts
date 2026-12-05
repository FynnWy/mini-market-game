import { devices, expect, test } from '@playwright/test';
import type { InstancedMesh } from 'three';
import { CAMERA_ZOOM } from '../src/game/data/cameraConfig';
import { GAME_CONFIG } from '../src/game/data/gameConfig';
import { OFFICE } from '../src/game/data/office';
import { emptyItems, plotPosition, productById } from '../src/game/data/products';
import { farmStandSpot, shelfStandSpot } from '../src/game/data/standSpots';

const tomato = productById('tomato')!;
const interactionSpots = [
  { player: farmStandSpot('tomato', 0), work: plotPosition('tomato', 0) },
  { player: shelfStandSpot(tomato), work: tomato.shelf },
  { player: GAME_CONFIG.cashierSpot, work: GAME_CONFIG.storeCash },
];

for (const name of ['iPhone 17 Pro', 'iPhone 17 Pro Max'] as const) {
  test.describe(name, () => {
    const device = devices[name];
    test.use({
      // Installed Flight Edition uses the full portrait screen.
      viewport: device.screen,
      screen: device.screen,
      hasTouch: true,
      isMobile: true,
      deviceScaleFactor: device.deviceScaleFactor,
      locale: 'en-US',
    });

    test('fixed flight framing shows the player, cargo, nearby work and order card', async ({
      page,
    }) => {
      await page.goto('./?debug=true');
      await page.waitForFunction(() => window.__MARKET__?.ready);
      const result = await page.evaluate(
        ({ spots, vault, drivePlayer, driveVehicle, empty }) => {
          const { engine, world, setPaused } = window.__MARKET__;
          setPaused(true);
          const renderZoom = world.camera.zoom;
          engine.state.cameraZoom = 0.75; // Old user preference stored before Flight Edition.
          engine.state.inventory.tomato = 24;
          let frameTime = 100;
          const draw = () => world.update(engine.state, (frameTime += 100), 100);
          const settle = (position: { x: number; y: number }) => {
            engine.state.player = position;
            for (let frame = 0; frame < 4; frame++) draw();
          };
          draw();
          const player = world.scene.getObjectByName('player-character')!;
          const supplies = player.getObjectByName('player-tray-items')!;
          const carry = supplies.children.map((item) => ({
            height: item.position.y,
            scale: item.scale.x,
          }));
          const safe = (point: { x: number; y: number; z: number }) =>
            Math.abs(point.x) < 0.97 && point.y < 0.69 && point.y > -0.64 && Math.abs(point.z) < 1;
          const actorInFrame = () =>
            [0.07, 0.55, 1.06].every((height) => {
              const { x, y } = engine.state.player;
              const point = world.screenPosition(x, y, height);
              return (
                point.visible &&
                point.x > 18 &&
                point.x < innerWidth - 18 &&
                point.y > innerHeight * 0.15 &&
                point.y < innerHeight * 0.82
              );
            });
          const localVisible = (x: number, y: number) => {
            const point = world.screenPosition(x, y, 0.08);
            return point.visible && point.x > 8 && point.x < innerWidth - 8;
          };
          const fixedAfterLegacySave = world.camera.zoom;
          const framing = [1.75, 1.8].map((zoom) => {
            world.camera.zoom = zoom;
            world.camera.updateProjectionMatrix();
            const work = spots.every(({ player: standing, work }) => {
              settle(standing);
              return (
                actorInFrame() &&
                localVisible(work.x, work.y) &&
                supplies.children.every((item) =>
                  safe(item.getWorldPosition(item.position.clone()).project(world.camera)),
                )
              );
            });
            engine.state.upgrades.driveThrough = 1;
            engine.state.driveThroughOrders = [
              {
                id: 1,
                vehicle: 'car',
                state: 'WAITING_FOR_ITEMS',
                ...driveVehicle,
                color: 0xf8b043,
                requested: { ...empty, egg: 1, corn: 1, tomato: 1 },
                delivered: { ...empty },
              },
            ];
            settle(drivePlayer);
            const board = world.scene.getObjectByName('drive:0:order')!;
            const { x, y } = board.children[0].scale;
            const order =
              actorInFrame() &&
              board.visible &&
              [-x / 2, x / 2].every((edge) =>
                [-y / 2, y / 2].every((height) =>
                  safe(
                    board
                      .localToWorld(board.position.clone().set(edge, height, 0))
                      .project(world.camera),
                  ),
                ),
              );
            engine.state.driveThroughOrders = [];
            settle({ x: vault.x + 40, y: vault.y });
            world.showEvent(
              {
                ...vault,
                text: 'Vault pickup',
                type: 'money',
                cashPickup: { amount: 2200, source: 'vault' },
              },
              frameTime,
              true,
              false,
            );
            draw();
            const money = world.scene.getObjectByName('cash-in-flight') as InstancedMesh;
            const matrix = money.matrix.clone();
            const flight = Array.from({ length: money.count }, (_, index) => {
              money.getMatrixAt(index, matrix);
              return (
                safe(player.position.clone().setFromMatrixPosition(matrix).project(world.camera)) &&
                Math.hypot(matrix.elements[0], matrix.elements[2]) > 0.25
              );
            });
            for (let frame = 0; frame < 5; frame++) draw();
            return { work, order, flight: flight.length === 2 && flight.every(Boolean) };
          });
          world.setZoom(renderZoom);
          settle(spots[0].player);
          world.showEvent(
            {
              ...spots[0].work,
              type: 'harvest',
              text: 'Picked up',
              handoff: { actor: 'player', product: 'tomato', action: 'take' },
            },
            frameTime,
            true,
            false,
          );
          draw();
          const handoff = world.scene.getObjectByName('reward-handoff')!;
          return {
            renderZoom,
            fixedAfterLegacySave,
            characterScale: player.scale.x,
            carried: engine.state.inventory.tomato,
            carry,
            framing,
            handoff:
              handoff.scale.x > 1.35 &&
              safe(handoff.getWorldPosition(handoff.position.clone()).project(world.camera)),
          };
        },
        {
          spots: interactionSpots,
          vault: OFFICE.vaultCollect,
          drivePlayer: GAME_CONFIG.driveThroughPlayerSpot,
          driveVehicle: GAME_CONFIG.driveThroughVehicleSpot,
          empty: emptyItems(),
        },
      );
      expect(result.renderZoom).toBe(CAMERA_ZOOM.default);
      expect(result.fixedAfterLegacySave).toBe(CAMERA_ZOOM.default);
      expect(result.characterScale).toBe(1.55);
      expect(result.carried).toBe(24);
      expect(result.carry).toHaveLength(6);
      expect(result.carry[0].scale).toBeGreaterThan(0.8);
      expect(result.carry.at(-1)!.height - result.carry[0].height).toBeGreaterThan(0.24);
      expect(result.framing).toEqual(Array(2).fill({ work: true, order: true, flight: true }));
      expect(result.handoff).toBe(true);

      await page
        .locator('#pause-overlay')
        .evaluate((element) => ((element as HTMLElement).style.display = 'none'));
      await page.locator('#toolbar-toggle').tap();
      await page.locator('#settings-button').tap();
      await expect(page.locator('#effects-volume')).toBeVisible();
      await expect(page.locator('#camera-zoom, #reset-zoom')).toHaveCount(0);
    });
  });
}
