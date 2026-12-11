import * as T from 'three';
import { MONEY_TIERS, moneyTier } from '../../src/game/data/currency';
import { MarketCamera } from './camera';
import {
  bakeryPoint,
  beltPoint,
  cashPoint,
  color,
  createMarket,
  loaf,
  note,
  palletPoint,
  Pieces,
  producePoint,
  shadow,
  tomato,
} from './art';
import {
  shopperLimit,
  type FixtureMarket,
  type MarketEvent,
  type Point,
  type Stand,
} from './fixture';

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const shirts = [
  0x4c879f, 0xb24e4b, 0x776b9b, 0xc2834b, 0x417f73, 0x8e5961, 0x6a905a, 0xc78b42, 0x707da3,
];
const skins = [0xe9b080, 0xbf865f, 0xd4a37c, 0x8e5947, 0xf5c69c];
const hair = [0x4d3730, 0x2d2726, 0x9a613d, 0x634437];

function actor(parent: T.Object3D, index: number, role: 'player' | 'shopper' | 'staff') {
  const root = new T.Group();
  const body = new T.Group();
  root.add(body);
  parent.add(root);
  shadow(root, 0, 0, 0.7, 0.6);
  if (role === 'player') {
    const ring = new T.Mesh(
      new T.RingGeometry(0.302, 0.338, 32),
      new T.MeshBasicMaterial({ color: 0xf7e4a5, polygonOffset: true, polygonOffsetFactor: -1 }),
    );
    ring.position.y = 0.022;
    ring.rotation.x = -Math.PI / 2;
    root.add(ring);
  }
  const skin = skins[index % skins.length];
  const shirt =
    role === 'staff'
      ? index === 3 || index === 6
        ? 0xffe7c5
        : 0xe5eddb
      : role === 'player'
        ? 0x267469
        : shirts[index % shirts.length];
  const p = new Pieces();
  p.soft(shirt, 0, 0.47, 0, 0.4, 0.32, 0.27);
  p.soft(color.ink, 0, 0.3, -0.015, 0.34, 0.16, 0.25);
  p.soft(skin, 0, 0.665, 0.006, 0.178, 0.12, 0.143);
  p.soft(skin, 0, 0.81, 0.006, 0.307, 0.292, 0.289);
  p.soft(hair[index % hair.length], 0, 0.924, -0.012, 0.32, 0.125, 0.301);
  p.soft(hair[index % hair.length], 0, 0.837, -0.142, 0.268, 0.127, 0.065);
  p.ball(skin, -0.163, 0.81, 0.02, 0.069, 0.086, 0.055);
  p.ball(skin, 0.163, 0.81, 0.02, 0.069, 0.086, 0.055);
  for (const s of [-1, 1]) p.ball(0x41332c, s * 0.061, 0.821, 0.149, 0.03, 0.03, 0.02);
  p.ball(0xf3b995, 0, 0.776, 0.151, 0.074, 0.026, 0.016);
  if (role !== 'shopper') {
    const cap =
      role === 'player'
        ? 0x287a68
        : index === 4
          ? 0x385956
          : index === 3 || index === 6
            ? 0x516a9f
            : 0x308659;
    p.ball(cap, 0, 0.975, -0.015, 0.359, 0.158, 0.36);
    p.soft(cap, 0, 0.935, 0.139, 0.29, 0.041, 0.18);
    p.soft(role === 'player' ? 0xeac181 : cap, 0, 0.51, 0.148, 0.265, 0.26, 0.028);
    p.box(color.chalk, 0, 0.579, 0.161, 0.093, 0.027, 0.02);
    if (role === 'staff') {
      p.box(cap, 0, 0.467, -0.143, 0.29, 0.042, 0.022);
      for (const side of [-1, 1])
        p.box(cap, side * 0.093, 0.589, -0.135, 0.043, 0.126, 0.022, side * 0.1);
    }
  } else if (index % 3 === 1) {
    p.soft(shirts[index % shirts.length], 0, 0.965, -0.045, 0.34, 0.097, 0.335);
    p.soft(shirts[index % shirts.length], 0, 0.95, 0.12, 0.28, 0.035, 0.178);
  }
  p.commit(body);
  const arms: T.Group[] = [];
  const legs: T.Group[] = [];
  for (const s of [-1, 1]) {
    const arm = new T.Group();
    arm.position.set(s * 0.23, 0.57, 0.002);
    body.add(arm);
    arms.push(arm);
    const sleeve = new Pieces();
    sleeve.soft(shirt, 0, -0.061, 0, 0.115, 0.134, 0.121);
    sleeve.soft(skin, 0, -0.165, 0.025, 0.089, 0.148, 0.096);
    sleeve.ball(skin, 0, -0.235, 0.028, 0.098, 0.091, 0.102);
    sleeve.commit(arm);
    const leg = new T.Group();
    leg.position.set(s * 0.099, 0.286, 0);
    body.add(leg);
    legs.push(leg);
    const shoe = new Pieces();
    shoe.soft(color.ink, 0, -0.107, -0.004, 0.133, 0.227, 0.145);
    shoe.soft(0x453e37, 0, -0.236, 0.05, 0.143, 0.09, 0.224);
    shoe.commit(leg);
  }
  const animate = (t: number, moving: boolean, work: number, carrying: boolean) => {
    const swing = moving ? Math.sin(t * 13) * 0.58 : 0;
    body.position.y = moving ? Math.abs(Math.sin(t * 13)) * 0.024 : 0;
    body.rotation.x = work * 0.16;
    body.rotation.y = Math.sin(t * 5) * work * 0.145;
    legs[0].rotation.x = swing;
    legs[1].rotation.x = -swing;
    arms[0].rotation.x = carrying ? -1.27 : -swing - work * 0.82;
    arms[1].rotation.x = carrying ? -1.27 : swing - work * 1.69;
    arms[0].rotation.z = 0.04;
    arms[1].rotation.z = -0.04;
  };
  return { root, body, animate };
}

class Display {
  private readonly models = new Map<string, T.Group>();
  private current?: T.Group;
  constructor(
    private readonly root: T.Object3D,
    private readonly draw: (parts: Pieces, n: number, variant: number) => void,
  ) {}
  update(n: number, variant = 0) {
    const key = `${n}:${variant}`;
    let model = this.models.get(key);
    if (!model) {
      const parts = new Pieces();
      this.draw(parts, n, variant);
      model = parts.commit();
      this.models.set(key, model);
    }
    if (model === this.current) return;
    this.current?.removeFromParent();
    this.current = model;
    this.root.add(model);
  }
}

type FlightType = 'produce' | 'bread' | 'money';
interface Flight {
  model: T.Group;
  from: T.Vector3;
  target: () => T.Vector3;
  age: number;
  duration: number;
  arc: number;
  pickup: number;
}
const vegetable = (p: Pieces) => tomato(p, 0, 0, 0, 0.29);
const bill = (p: Pieces) => note(p, 0, 0, 0, 0.37, true);
const baked = (p: Pieces) => loaf(p, 0, 0, 0, 0.34);
function spawn(parent: T.Object3D, draw: (p: Pieces) => void) {
  const p = new Pieces();
  draw(p);
  const g = p.commit();
  parent.add(g);
  return g;
}

export class MarketScene {
  readonly scene = new T.Scene();
  readonly camera: MarketCamera;
  readonly renderer: T.WebGLRenderer;
  private readonly surroundings = new Map<boolean, T.Group>();
  private stage: T.Group | undefined;
  private readonly player: ReturnType<typeof actor>;
  private readonly staff: ReturnType<typeof actor>[];
  private readonly customers: ReturnType<typeof actor>[];
  private readonly bags: T.Group[];
  private readonly carryRoot = new T.Group();
  private readonly carry: Display;
  private readonly wallet: Display;
  private readonly stock: Record<Stand, Display>;
  private readonly pallet: Display;
  private readonly till: Display;
  private readonly beltItems: Record<Stand, T.Group>;
  private readonly light: T.Group;
  private readonly flights: Flight[] = [];
  private readonly pools: Record<FlightType, T.Group[]>;
  private readonly picks: T.Mesh[];
  private pending = 0;
  private settle = 0;
  private buzz = 0;
  visibleGoods = 0;
  private w = 1;
  private h = 1;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly low: boolean,
    private readonly reduced: boolean,
  ) {
    this.camera = new MarketCamera(reduced);
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: !low,
      alpha: false,
      powerPreference: low ? 'low-power' : 'default',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1 : 1.55));
    this.renderer.outputColorSpace = T.SRGBColorSpace;
    this.scene.background = new T.Color(0x9eb887);
    const hemi = new T.HemisphereLight(0xfff2d5, 0x627875, 2.38);
    this.scene.add(hemi);
    const sun = new T.DirectionalLight(0xffe6c6, 2.23);
    sun.position.set(-5, 12, 7);
    this.scene.add(sun);
    const bounce = new T.DirectionalLight(0xc5e1e2, 0.55);
    bounce.position.set(6, 7, -6);
    this.scene.add(bounce);
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.player = actor(this.scene, 1, 'player');
    this.player.root.scale.setScalar(1.19);
    this.staff = [
      actor(this.scene, 2, 'staff'),
      actor(this.scene, 5, 'staff'),
      actor(this.scene, 3, 'staff'),
      actor(this.scene, 6, 'staff'),
      actor(this.scene, 4, 'staff'),
    ];
    this.staff.forEach(({ root }) => root.scale.setScalar(1.14));
    this.customers = Array.from({ length: shopperLimit }, (_, i) => {
      const visual = actor(this.scene, i, 'shopper');
      visual.root.scale.setScalar(1.04 + (i % 3) * 0.035);
      return visual;
    });
    this.bags = this.customers.map((visual) =>
      spawn(visual.body, (p) => {
        p.soft(color.woodLight, 0.21, 0.23, 0.16, 0.2, 0.25, 0.19);
        p.soft(0xf0cd91, 0.21, 0.38, 0.16, 0.11, 0.06, 0.105);
      }),
    );
    this.player.body.add(this.carryRoot);
    this.carry = new Display(this.carryRoot, (p, n) => {
      if (!n) return;
      p.soft(color.woodDark, 0, 0.35, 0.3, 0.48, 0.082, 0.37);
      p.soft(color.woodLight, 0, 0.4, 0.31, 0.43, 0.036, 0.34);
      for (let i = 0; i < n; i++)
        tomato(p, i % 2 ? 0.105 : -0.105, 0.48 + Math.floor(i / 2) * 0.185, 0.315, 0.22, i % 3);
    });
    this.wallet = new Display(this.player.body, (p, n, tier) => {
      if (!n) return;
      p.soft(0xba864f, 0, 0.48, -0.205, 0.34, 0.29, 0.12);
      p.box(color.woodDark, 0, 0.36, -0.246, 0.39, 0.066, 0.22);
      for (let i = 0; i < n; i++) note(p, 0, 0.42 + i * 0.067, -0.25, 0.33, true, tier);
    });
    this.stock = {
      tomato: new Display(this.scene, (p, n, developed) => {
        for (let i = 0; i < n; i++) {
          const x = producePoint.x + ((i % 3) - 1) * 0.8;
          if (developed && i >= 21)
            tomato(
              p,
              x + (Math.floor((i - 21) / 3) - 1) * 0.235,
              1.42,
              producePoint.z - 0.54,
              0.255,
              i,
            );
          else jumpTomato(p, x, producePoint.z, Math.floor(i / 3), i + Math.floor(i / 3));
        }
      }),
      bakery: new Display(this.scene, (p, n, developed) => {
        for (let i = 0; i < n; i++) {
          const j = Math.floor(i / 3);
          if (developed && i >= 15) {
            const slot = i - 15;
            if (slot < 9)
              loaf(
                p,
                bakeryPoint.x - 0.4 + ((slot % 5) - 2) * 0.343,
                slot < 5 ? 1.56 : 1.16,
                bakeryPoint.z - 1.96,
                0.38,
                Math.PI / 2,
                i % 3,
              );
            else
              loaf(
                p,
                bakeryPoint.x + 1.42,
                1.19,
                bakeryPoint.z - 0.23 + (slot - 10) * 0.28,
                0.35,
                Math.PI / 2,
                i % 3,
              );
            continue;
          }
          loaf(
            p,
            bakeryPoint.x + ((i % 3) - 1) * 0.82 + (j % 2 ? 0.156 : -0.156),
            0.96 + Math.floor(j / 2) * 0.028,
            bakeryPoint.z + 0.34 - Math.floor(j / 2) * 0.32,
            0.36,
            0,
            i % 3,
          );
        }
      }),
    };
    this.pallet = new Display(this.scene, (p, n) => {
      for (let i = 0; i < n; i++)
        tomato(
          p,
          palletPoint.x - 0.31 + (i % 4) * 0.203,
          0.36,
          palletPoint.z - 0.27 + Math.floor(i / 4) * 0.26,
          0.235,
          i % 3,
        );
    });
    this.till = new Display(this.scene, (p, n) => {
      for (let i = 0; i < n; i++)
        note(p, cashPoint.x - 0.025, 0.98 + i * 0.045, cashPoint.z, 0.31, i >= 3);
    });
    this.beltItems = {
      tomato: spawn(this.scene, vegetable),
      bakery: spawn(this.scene, baked),
    };
    this.light = spawn(this.scene, (p) =>
      p.box(0x95e8a9, beltPoint.x, 0.941, beltPoint.z + 0.43, 0.78, 0.014, 0.15),
    );
    this.pools = {
      produce: Array.from({ length: low ? 3 : 7 }, () => spawn(this.scene, vegetable)),
      bread: [spawn(this.scene, baked)],
      money: Array.from({ length: low ? 2 : 4 }, () => spawn(this.scene, bill)),
    };
    Object.values(this.pools)
      .flat()
      .forEach((g) => (g.visible = false));
    this.picks = [producePoint, bakeryPoint].map((at, i) => {
      const object = new T.Mesh(
        new T.BoxGeometry(2.68, 1.08, 1.54),
        new T.MeshBasicMaterial({ visible: false }),
      );
      object.position.set(at.x, 0.59, at.z);
      object.name = i ? 'bakery' : 'tomato';
      this.scene.add(object);
      return object;
    });
    this.setStage(false);
  }
  setStage(developed: boolean) {
    let room = this.surroundings.get(developed);
    if (!room) {
      room = createMarket(developed);
      this.surroundings.set(developed, room);
    }
    this.stage?.removeFromParent();
    this.stage = room;
    this.scene.add(room);
    this.pending = 0;
    this.settle = 0;
    this.buzz = 0;
    for (const flight of this.flights) flight.model.visible = false;
    this.flights.length = 0;
    this.resize();
  }
  resize() {
    const box = this.renderer.domElement.getBoundingClientRect();
    this.w = box.width;
    this.h = box.height;
    this.camera.resize(this.w, this.h);
    this.renderer.setSize(this.w, this.h, false);
  }
  project(x: number, y: number, z: number) {
    const p = v(x, y, z).project(this.camera);
    return { x: ((p.x + 1) * this.w) / 2, y: ((1 - p.y) * this.h) / 2 };
  }
  pick(x: number, y: number): Stand | undefined {
    const b = this.renderer.domElement.getBoundingClientRect();
    const ray = new T.Raycaster();
    ray.setFromCamera(
      new T.Vector2(((x - b.left) / this.w) * 2 - 1, 1 - ((y - b.top) / this.h) * 2),
      this.camera,
    );
    return ray.intersectObjects(this.picks, false)[0]?.object.name as Stand | undefined;
  }

  private fly(
    type: FlightType,
    from: T.Vector3,
    target: Flight['target'],
    index: number,
    pickup = 0,
  ) {
    const model = this.pools[type].find(
      (object, slot) => !object.visible && (slot > 0 || type !== 'produce' || pickup > 0),
    );
    if (!model) return false;
    model.visible = true;
    model.position.copy(from);
    model.scale.setScalar(1);
    this.flights.push({
      model,
      from,
      target,
      age: -index * 0.075,
      duration: 0.45 + index * 0.014,
      arc: type === 'money' ? 0.41 : pickup ? 0.83 : 0.61,
      pickup,
    });
    return true;
  }
  private targetForPlayer(y: number, z: number) {
    this.player.root.updateWorldMatrix(true, false);
    return this.player.root.localToWorld(v(0, y, z));
  }
  private apply(event: MarketEvent, market: FixtureMarket) {
    if (event.kind === 'pick') {
      if (this.reduced) return;
      // A paid-for slot remains visually empty until its flight settles at the moving tray.
      const free = this.pools.produce.filter((object) => !object.visible).length;
      const paths = Math.min(free, event.count);
      for (let i = 0; i < paths; i++) {
        const count = 1 + (i === paths - 1 ? event.count - paths : 0);
        this.fly(
          'produce',
          v(palletPoint.x + ((i % 3) - 1) * 0.2, 0.43, palletPoint.z),
          () => this.targetForPlayer(0.57, 0.34),
          i,
          count,
        );
        this.pending += count;
      }
    } else if (event.kind === 'restock' || event.kind === 'return') {
      for (let i = this.flights.length - 1; i >= 0; i--)
        if (this.flights[i].pickup) {
          this.flights[i].model.visible = false;
          this.flights.splice(i, 1);
        }
      this.pending = 0;
      if (!this.reduced) {
        const at = event.kind === 'restock' ? producePoint : palletPoint;
        for (let i = 0; i < Math.min(event.count, this.low ? 2 : 3); i++)
          this.fly(
            'produce',
            this.targetForPlayer(0.64, 0.31),
            () => v(at.x, event.kind === 'restock' ? 0.97 : 0.41, at.z),
            i,
          );
      }
    } else if (event.kind === 'handoff') {
      const at = event.stand === 'tomato' ? producePoint : bakeryPoint;
      if (!this.reduced)
        this.fly(
          event.stand === 'bakery' ? 'bread' : 'produce',
          v(at.x, 0.95, at.z),
          () => {
            const shopper = market.shoppers[event.shopper];
            return v(shopper.x, 0.45, shopper.z);
          },
          0,
        );
    } else if (event.kind === 'sale') {
      this.buzz = 0.23;
      if (!this.reduced)
        for (let i = 0; i < (this.low ? 1 : 2); i++)
          this.fly(
            'money',
            v(beltPoint.x, 0.98, beltPoint.z + 0.57),
            () => v(cashPoint.x, 1.06, cashPoint.z),
            i,
          );
    } else if (event.kind === 'cash' && !this.reduced) {
      for (let i = 0; i < (this.low ? 1 : 3); i++)
        this.fly(
          'money',
          v(cashPoint.x, 1.18, cashPoint.z),
          () => this.targetForPlayer(0.62, -0.23),
          i,
        );
    }
  }
  draw(market: FixtureMarket, dt: number, t: number, moving: boolean) {
    const p = market.player;
    this.player.root.position.set(p.x, 0, p.z);
    this.player.root.rotation.y = market.heading;
    this.player.animate(t, moving, 0, market.carry > 0);
    for (const event of market.events) this.apply(event, market);
    market.events.length = 0;
    this.settle = Math.max(0, this.settle - dt * 4);
    this.buzz = Math.max(0, this.buzz - dt);
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const flight = this.flights[i];
      flight.age += dt;
      const ratio = T.MathUtils.clamp(flight.age / flight.duration, 0, 1);
      if (ratio === 1) {
        flight.model.visible = false;
        this.flights.splice(i, 1);
        if (flight.pickup) {
          this.pending = Math.max(0, this.pending - flight.pickup);
          this.settle = 1;
        }
        continue;
      }
      flight.model.position.copy(flight.from).lerp(flight.target(), ratio);
      flight.model.position.y += Math.sin(ratio * Math.PI) * flight.arc;
      flight.model.rotation.set(0.18 + ratio * 1.1, t * 3.2, ratio * 0.38);
    }
    this.visibleGoods = Math.max(0, market.carry - this.pending);
    this.carry.update(this.visibleGoods);
    this.carryRoot.scale.setScalar(1 + Math.sin(this.settle * Math.PI) * 0.057);
    this.wallet.update(
      market.money ? Math.min(5, 1 + Math.floor(Math.log10(market.money + 1))) : 0,
      Math.max(0, MONEY_TIERS.indexOf(moneyTier(market.money)) - 1),
    );
    this.stock.tomato.update(market.stock.tomato, Number(market.developed));
    this.stock.bakery.update(market.stock.bakery, Number(market.developed));
    this.pallet.update(Math.min(12, market.pallet));
    this.till.update(market.cash ? Math.min(5, 1 + Math.floor(market.cash / 9)) : 0);
    this.staff.forEach((staff, i) => {
      const position = [
        [-2.73, -1.13],
        [-3.65, -1.13],
        [2.66, -2.37],
        [3.62, -2.38],
        [3.47, 2.06],
      ][i];
      const stand = i < 2 ? 'tomato' : 'bakery';
      staff.root.visible = i === 4 || (i % 2) + 1 <= market.sellerCount(stand);
      staff.root.position.set(position[0], 0, position[1]);
      staff.root.rotation.y = i === 4 ? -Math.PI / 2 : 0;
      const progress = i === 4 ? market.scan : market.workProgress(stand);
      const motion =
        i === 4
          ? Math.sin(progress * Math.PI) * (0.65 + 0.35 * Math.sin(progress * 15))
          : i % 2 === 0
            ? Math.sin(progress * Math.PI) * (0.65 + 0.35 * progress)
            : Math.max(0, Math.sin(progress * Math.PI * 2)) * 0.66;
      staff.animate(t, false, this.reduced ? 0 : motion, false);
    });
    this.customers.forEach((actor, i) => {
      const shopper = market.shoppers[i];
      actor.root.visible = Boolean(shopper);
      if (!shopper) return;
      actor.root.position.set(shopper.x, 0, shopper.z);
      actor.root.rotation.y = shopper.heading;
      const work =
        !this.reduced &&
        !shopper.moving &&
        shopper.phase === 'checkout' &&
        Math.abs(shopper.z - 2.79) < 0.16
          ? Math.sin(market.scan * Math.PI) * 0.4
          : 0;
      actor.animate(t + i * 0.12, shopper.moving && !this.reduced, work, shopper.bag);
      this.bags[i].visible = shopper.bag;
    });
    const scan = market.scan;
    this.beltItems.tomato.visible = market.scanProduct === 'tomato' && scan > 0;
    this.beltItems.bakery.visible = market.scanProduct === 'bakery' && scan > 0;
    const beltItem = this.beltItems[market.scanProduct];
    beltItem.position.set(beltPoint.x, 0.99, beltPoint.z - 0.98 + Math.min(1, scan * 1.18) * 1.9);
    beltItem.rotation.y = 0.26;
    this.light.visible = (market.scan > 0.55 && market.scan < 0.78) || this.buzz > 0;
    this.renderer.render(this.scene, this.camera);
  }
  get flightCount() {
    return this.flights.length;
  }
}
function jumpTomato(p: Pieces, x: number, z: number, slot: number, variant: number) {
  const row = Math.floor(slot / 3);
  tomato(p, x + ((slot % 3) - 1) * 0.205, 0.926 + row * 0.079, z + 0.4 - row * 0.28, 0.27, variant);
}

export const markPoint = (stand: Stand): Point => (stand === 'tomato' ? producePoint : bakeryPoint);
