import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Raycaster,
  Scene,
} from 'three';
import { expect, it } from 'vitest';
import { ShopperBatches } from '../src/game/rendering/world/ShopperBatches';

it('batches visible shopper meshes with full transforms and retains their tap geometry', () => {
  const scene = new Scene();
  const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 25);
  camera.position.set(0, 0, 5);
  camera.updateMatrixWorld();
  const ray = new Raycaster();
  const rendered = new ShopperBatches(scene, camera, ray);
  const geometry = new BoxGeometry(0.3, 0.4, 0.2);
  const material = new MeshStandardMaterial();
  const shoppers = [-0.5, 0.5, 10].map((x) => {
    const group = new Group();
    group.position.x = x;
    const body = new Mesh(geometry, material);
    group.add(body);
    scene.add(group);
    rendered.add(group);
    return { group, body };
  });
  rendered.update(camera);
  const batch = scene.getObjectByName('shopper-mesh-batch')!;
  expect(batch).toMatchObject({ count: 2, visible: true, geometry, material });
  expect(camera.layers.test(shoppers[0].body.layers)).toBe(false);
  expect(ray.layers.test(shoppers[0].body.layers)).toBe(true);
  expect(ray.layers.test(batch.layers)).toBe(false);
  shoppers[0].group.visible = false;
  shoppers[1].body.visible = false;
  rendered.update(camera);
  expect(batch).toMatchObject({ count: 0, visible: false });
});
