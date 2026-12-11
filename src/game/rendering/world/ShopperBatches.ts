import {
  DynamicDrawUsage,
  Frustum,
  InstancedMesh,
  Matrix4,
  Mesh,
  Sphere,
  type Camera,
  type Group,
  type Object3D,
  type Raycaster,
} from 'three';

const SOURCE_LAYER = 1;
const DRAW_LAYER = 2;

/** Keep the authored meshes and walking rig as the source for animation and tap occlusion. */
export class ShopperBatches {
  private readonly shoppers: Group[] = [];
  private readonly batches = new Map<string, InstancedMesh>();
  private readonly frustum = new Frustum();
  private readonly projection = new Matrix4();
  private readonly shopperBounds = new Sphere(undefined, 0.95);

  constructor(
    private readonly parent: Object3D,
    camera: Camera,
    tapRay: Raycaster,
  ) {
    camera.layers.enable(DRAW_LAYER);
    tapRay.layers.enable(SOURCE_LAYER);
  }

  add(shopper: Group): void {
    this.shoppers.push(shopper);
    shopper.traverse((part) => {
      if (part instanceof Mesh && !Array.isArray(part.material)) part.layers.set(SOURCE_LAYER);
    });
  }

  update(camera: Camera): void {
    this.frustum.setFromProjectionMatrix(
      this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    for (const batch of this.batches.values()) batch.count = 0;
    for (const shopper of this.shoppers) {
      if (!shopper.visible) continue;
      this.shopperBounds.center.copy(shopper.position);
      this.shopperBounds.center.y += 0.43;
      if (!this.frustum.intersectsSphere(this.shopperBounds)) continue;
      shopper.updateMatrixWorld();
      shopper.traverseVisible((part) => {
        if (
          part instanceof Mesh &&
          !Array.isArray(part.material) &&
          part.layers.isEnabled(SOURCE_LAYER)
        ) {
          if (this.frustum.intersectsObject(part)) this.stamp(part);
        }
      });
    }
    for (const batch of this.batches.values()) {
      batch.visible = batch.count > 0;
      if (batch.visible) {
        batch.instanceMatrix.clearUpdateRanges();
        batch.instanceMatrix.addUpdateRange(0, batch.count * 16);
        batch.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private stamp(part: Mesh): void {
    const material = part.material;
    if (Array.isArray(material)) return;
    const key = `${part.geometry.id}:${material.uuid}`;
    let batch = this.batches.get(key);
    if (!batch || batch.count === batch.instanceMatrix.count) {
      const capacity = batch ? batch.count * 2 : 16;
      const larger = new InstancedMesh(part.geometry, material, capacity);
      larger.name = 'shopper-mesh-batch';
      larger.layers.set(DRAW_LAYER);
      // The visible instances were already culled against this frame's camera.
      larger.frustumCulled = false;
      larger.instanceMatrix.setUsage(DynamicDrawUsage);
      larger.count = batch?.count ?? 0;
      if (batch) {
        larger.instanceMatrix.array.set(batch.instanceMatrix.array);
        batch.removeFromParent();
        batch.dispose();
      }
      this.parent.add(larger);
      this.batches.set(key, larger);
      batch = larger;
    }
    batch.setMatrixAt(batch.count++, part.matrixWorld);
  }
}
