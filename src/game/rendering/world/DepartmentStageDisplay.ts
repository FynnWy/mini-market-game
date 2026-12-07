import { Group, type Object3D } from 'three';
import { block, material, PALETTE as C } from './WorldKit';

const FINISHES = [C.wood, C.green, 0x508dac, 0x875cb0, 0xe6b64e] as const;
const MAX_VISIBLE_PLACES = 6;
const EFFECT_MS = 480;

/** Add visual modules to a stand's existing counter without changing its footprint. */
export class DepartmentStageDisplay {
  private readonly trim: ReturnType<typeof block>;
  private readonly riser: ReturnType<typeof block>;
  private readonly places: ReturnType<typeof block>[];
  private readonly accent: ReturnType<typeof block>;
  private started = -Infinity;

  constructor(counter: Object3D) {
    const root = new Group();
    root.name = 'department-stage-modules';
    counter.add(root);
    this.trim = block(root, 0, 0.39, 0.385, 1.34, 0.08, 0.028, C.wood);
    this.riser = block(root, 0, 0.59, -0.19, 0.92, 0.07, 0.27, C.cream);
    this.accent = block(root, 0, 0.472, 0.402, 1.31, 0.03, 0.014, C.gold);
    this.places = Array.from({ length: MAX_VISIBLE_PLACES }, (_, index) =>
      block(root, (index - 2.5) * 0.21, 0.573, -0.33, 0.14, 0.021, 0.064, C.mint),
    );
  }

  develop(oldStage: number, newStage: number, time: number, reducedMotion: boolean): void {
    if (newStage > oldStage && !reducedMotion) this.started = time;
  }

  update(stage: number, maxStaff: number, time: number, reducedMotion: boolean): void {
    const age = Math.max(0, (time - this.started) / EFFECT_MS);
    const pulse = !reducedMotion && age < 1 ? Math.sin(age * Math.PI) : 0;
    this.trim.material = material(
      FINISHES[Math.min(FINISHES.length - 1, Math.floor((stage - 1) / 3))],
    );
    this.trim.scale.x = 0.62 + 0.054 * stage;
    this.riser.visible = stage >= 3;
    this.riser.scale.y = 0.07 + 0.009 * stage;
    this.accent.visible = stage >= 7 || pulse > 0;
    this.accent.scale.y = 0.024 + 0.035 * pulse;
    this.places.forEach((place, index) => (place.visible = index < maxStaff));
  }
}
