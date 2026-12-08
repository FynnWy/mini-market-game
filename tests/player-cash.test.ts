import { Color, Group, type InstancedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import {
  CASH_FLIGHT_MS,
  PURCHASE_FLIGHT_MS,
  RewardEffects,
} from '../src/game/rendering/world/RewardEffects';
import { PlayerCash, playerCashShape } from '../src/game/rendering/world/PlayerCash';
import { createInitialState } from '../src/game/systems/SaveSystem';
import { MONEY_TIERS } from '../src/game/data/currency';

describe('AP1 player cash', () => {
  it('grows through all currency tiers and stays bounded in both power modes', () => {
    const amounts = [0, 5, 25, 100, 999, 1000, 1e6, 1e9, 1e12, Number.MAX_SAFE_INTEGER];
    const heights = amounts.map((amount) => playerCashShape(amount, false).height);
    expect(heights[0]).toBe(0);
    expect(heights[2]).toBeGreaterThan(heights[1]);
    expect(heights[5]).toBeGreaterThan(heights[4]);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    expect(heights.at(-1)).toBeLessThan(0.8);
    for (const tier of MONEY_TIERS) {
      expect(playerCashShape(tier.value, false).tier).toBe(tier);
      expect(playerCashShape(tier.value, false).count).toBeLessThanOrEqual(8);
      expect(playerCashShape(tier.value, true).count).toBeLessThanOrEqual(5);
    }
    for (const amount of [-1, NaN, Infinity])
      expect(playerCashShape(amount, false)).toMatchObject({ height: 0, count: 0 });
  });

  it('settles spending, hides an empty stack and follows the player with the existing bundle colors', () => {
    const player = new Group();
    const cash = new PlayerCash(player);
    const target = new Vector3();
    const notes = player.getObjectByName('player-cash') as InstancedMesh;
    const stack = player.getObjectByName('player-cash-stack')!;
    cash.update(1e9, 0, false, false);
    const full = cash.target(target).y;
    const color = new Color();
    notes.getColorAt(0, color);
    expect(color.getHex()).toBe(MONEY_TIERS[3].color);
    cash.update(25, 10, true, false);
    cash.update(25, 90, true, false);
    expect(notes.count).toBeLessThanOrEqual(5);
    expect(cash.target(target).y).toBeLessThan(full);
    cash.update(0, 100, true, false);
    expect(stack.visible).toBe(true);
    cash.update(0, 350, true, false);
    expect(notes.count).toBe(0);
    expect(stack.visible).toBe(false);
    cash.update(1000, 365, false, true);
    expect(stack.visible).toBe(true);
    expect(notes.count).toBeGreaterThan(0);
    const old = cash.target(target).clone();
    player.position.x = 2;
    expect(cash.target(target).x).toBeCloseTo(old.x + 2);
    cash.update(0, 370, false, true);
    expect(stack.visible).toBe(false);
    cash.update(0, 375, false, false);
    expect(stack.visible).toBe(false);
  });

  it('scales the visible AP2 stack and keeps collection targeting its top', () => {
    const full = new PlayerCash(new Group());
    const player = new Group();
    const compact = new PlayerCash(player, 0.66);
    full.update(1e9, 0, false, true);
    compact.update(1e9, 0, false, true);
    const notes = player.getObjectByName('player-cash') as InstancedMesh;
    const stack = player.getObjectByName('player-cash-stack')!;
    const expectedHeight = playerCashShape(1e9, false).height * 0.66;
    expect(stack.scale.x).toBe(0.66);
    expect(compact.target(new Vector3()).y).toBeCloseTo(0.19 + expectedHeight + 0.035);
    expect(compact.target(new Vector3()).y).toBeLessThan(full.target(new Vector3()).y);
    expect(notes.count).toBe(playerCashShape(1e9, false).count);
  });

  it('lands payment at the pad, scales larger debits and preserves arriving pickups', () => {
    const { cashStacks } = createInitialState();
    const scene = new Group();
    const effects = new RewardEffects(scene);
    const from = new Vector3(1, 0.6, 1);
    const pad = new Vector3(3, 0.18, 5);
    const player = new Vector3(20, 1, 20);
    const bills = scene.getObjectByName('cash-in-flight') as InstancedMesh;
    const sparks = scene.getObjectByName('reward-sparks') as InstancedMesh;
    const matrix = bills.matrix.clone();

    effects.purchase(40, from, pad, 0, false);
    effects.update(220, player, cashStacks);
    expect(bills.count).toBe(3);
    effects.update(PURCHASE_FLIGHT_MS - 1, player, cashStacks);
    bills.getMatrixAt(0, matrix);
    expect(new Vector3().setFromMatrixPosition(matrix).distanceTo(pad)).toBeLessThan(0.02);
    effects.update(PURCHASE_FLIGHT_MS + 35, player, cashStacks);
    expect(bills.count).toBe(0);
    expect(sparks.count).toBeGreaterThan(0);

    effects.purchase(1e6, from, pad, 700, false);
    effects.update(920, player, cashStacks);
    expect(bills.count).toBe(5);
    const color = new Color();
    bills.getColorAt(0, color);
    expect(color.getHex()).toBe(MONEY_TIERS[2].color);
    expect(effects.fly(20, pad, 930, false)).toBe(true);
    expect(effects.pendingPickupAmount()).toBe(20);
    effects.update(1030, player, cashStacks);
    expect(bills.count).toBe(8);
    effects.update(930 + CASH_FLIGHT_MS, player, cashStacks);
    expect(effects.pendingPickupAmount()).toBe(0);

    effects.purchase(1e6, from, pad, 1500, true);
    effects.update(1670, player, cashStacks);
    expect(bills.count).toBe(4);
    effects.update(1680, player, cashStacks, true);
    expect(bills.count).toBe(0);
  });
});
