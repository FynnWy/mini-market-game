import { GAME_CONFIG } from '../data/gameConfig';
import { AP1_ENGAGEMENT, ap1Enabled } from '../data/departments';
import { formatMoney } from '../data/currency';
import { PRODUCTS, emptyItems } from '../data/products';
import type { CustomerData, GameEvent, GameState } from '../types';
import { distance, orderedQueue } from './CustomerSystem';
import { EconomySystem } from './EconomySystem';
import { checkoutDuration, personalServiceTip, salePrice } from '../data/upgrades';
import { awardSaleXp } from './ProgressionSystem';
import { itemCount } from './InventorySystem';
import { exitRoute, walkRoute } from './Navigation';

export class CheckoutSystem {
  constructor(
    private readonly state: GameState,
    private readonly economy: EconomySystem,
    private readonly emit: (event: GameEvent) => void = () => {},
  ) {}

  update(deltaMs: number): void {
    this.serve(orderedQueue(this.state)[0], deltaMs, false);
    if (!this.state.upgrades.secondCashier) return;
    const second = this.state.customers.find((customer) =>
      ['MOVING_TO_SECOND_CHECKOUT', 'SECOND_QUEUEING', 'SECOND_PAYING'].includes(customer.state),
    );
    this.serve(second, deltaMs, true);
    if (second) return;
    const queue = orderedQueue(this.state);
    const primaryCanWork =
      this.state.cashier ||
      distance(this.state.player, GAME_CONFIG.cashierSpot) <= GAME_CONFIG.interactionRadius;
    const candidate = queue[primaryCanWork ? 1 : 0];
    if (!candidate || candidate.state !== 'QUEUEING' || candidate.path.length) return;
    candidate.state = 'MOVING_TO_SECOND_CHECKOUT';
    candidate.path = walkRoute(this.state, candidate, GAME_CONFIG.secondQueueStart);
  }

  /**
   * AP1: personal help at a staffed till adds the player's own service rate to the cashier's
   * progress. Progress stays with the till, so arriving or leaving never resets the cashier.
   */
  assistFactor(second: boolean): number {
    const staffed = second || this.state.cashier;
    const spot = second ? GAME_CONFIG.secondCashierSpot : GAME_CONFIG.cashierSpot;
    if (
      !ap1Enabled(this.state) ||
      !staffed ||
      distance(this.state.player, spot) > GAME_CONFIG.interactionRadius
    )
      return 1;
    return 1 + checkoutDuration(this.state) / AP1_ENGAGEMENT.checkoutAssistMs;
  }

  private serve(customer: CustomerData | undefined, deltaMs: number, second: boolean): void {
    const point = second ? GAME_CONFIG.secondQueueStart : GAME_CONFIG.queueStart;
    const counter = second ? GAME_CONFIG.secondCheckout : GAME_CONFIG.checkout;
    const id = second ? 'second' : 'store';
    const progress = second ? 'secondCheckoutProgress' : 'checkoutProgress';
    const queueState = second ? 'SECOND_QUEUEING' : 'QUEUEING';
    const payingState = second ? 'SECOND_PAYING' : 'PAYING';
    const ready =
      customer &&
      [queueState, payingState].includes(customer.state) &&
      distance(customer, point) < 3;
    if (
      !ready ||
      (!second &&
        !this.state.cashier &&
        distance(this.state.player, GAME_CONFIG.cashierSpot) > GAME_CONFIG.interactionRadius)
    ) {
      this.state[progress] = 0;
      if (customer?.state === payingState) customer.state = queueState;
      return;
    }
    const basketValue = PRODUCTS.reduce(
      (sum, product) => sum + customer.basket[product.id] * salePrice(this.state, product),
      0,
    );
    // Active play pays best: serving checkout 1 in person adds a tip to the basket value.
    const servedInPerson =
      !second &&
      distance(this.state.player, GAME_CONFIG.cashierSpot) <= GAME_CONFIG.interactionRadius;
    const tip = servedInPerson ? personalServiceTip(basketValue) : 0;
    const amount = basketValue + tip;
    if (!this.economy.canDeposit(id, amount)) {
      this.state[progress] = 0;
      customer.state = queueState;
      return;
    }
    customer.state = payingState;
    this.state[progress] += deltaMs * this.assistFactor(second);
    if (this.state[progress] < checkoutDuration(this.state)) return;
    const stackBefore = this.state.cashStacks[id].amount;
    if (!this.economy.deposit(id, amount, tip)) return;
    this.state.totalServed += 1;
    if (
      (second || this.state.cashier) &&
      distance(
        this.state.player,
        second ? GAME_CONFIG.secondCashierSpot : GAME_CONFIG.cashierSpot,
      ) > GAME_CONFIG.interactionRadius
    ) {
      this.state.career.cashierAwaySales++;
      if (this.state.career.cashierAwaySales >= 2) this.state.career.cashierStockLesson = false;
      if (this.state.career.cashierAwaySales === 2)
        this.emit({
          type: 'notice',
          text: 'Your cashier served two customers while you were away. Collect the cash at checkout.',
          ...this.state.player,
        });
    }
    awardSaleXp(
      this.state,
      itemCount(customer.basket),
      this.emit,
      customer.basket,
      customer.regularId,
    );
    this.state.tutorialStep = Math.max(this.state.tutorialStep, 5);
    this.state[progress] = 0;
    customer.state = 'LEAVING';
    customer.waitTime = 0;
    customer.basket = emptyItems();
    customer.path = exitRoute(this.state, customer);
    this.emit({
      type: 'checkout',
      sale: { amount, cashPoint: id, stackBefore },
      text: `+${formatMoney(amount)}`,
      ...counter,
    });
  }
}
