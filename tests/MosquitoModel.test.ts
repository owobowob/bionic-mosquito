import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { proboscisTip } from '../src/core/HumanBites';
import { buildMosquito, buildProboscis, place } from '../src/render/ThreeModels';

it('keeps the body level and aligns the pitched head tip with core collision', () => {
  const model = buildMosquito();
  const position = { x: 340, y: 243, z: 97 };
  const aim = { yaw: 0.71, pitch: -0.42 };
  place(model.bodyGroup, position);
  model.bodyGroup.rotation.y = aim.yaw + Math.PI;
  model.headGroup.rotation.x = -aim.pitch;
  const expected = buildMosquito().bodyGroup;
  place(expected, proboscisTip(position, aim));
  model.proboscisMesh.geometry.computeBoundingBox();
  const meshEnd = model.proboscisMesh.geometry.boundingBox!.max.z;
  expect(model.proboscisMesh.localToWorld(new Vector3(0, 0, meshEnd)).distanceTo(expected.position)).toBeLessThan(1e-7);
  expect(model.tip.getWorldPosition(new Vector3()).distanceTo(expected.position)).toBeLessThan(1e-9);
  expect(model.bodyGroup.rotation.x).toBe(0);
  expect(model.bodyGroup.rotation.z).toBe(0);
});

it('draws both red proboscis layers as unoccluded foreground geometry', () => {
  const { proboscisMesh, glow } = buildProboscis(1);
  expect(proboscisMesh.material.color.getHex()).toBe(0xff2222);
  expect(glow.material.opacity).toBeLessThan(1);
  for (const mesh of [proboscisMesh, glow]) {
    expect(mesh.material.depthTest).toBe(false);
    expect(mesh.material.depthWrite).toBe(false);
    expect(mesh.renderOrder).toBe(999);
  }
});
