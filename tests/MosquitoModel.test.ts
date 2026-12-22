import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { proboscisTip } from '../src/core/HumanBites';
import { buildMosquito, place } from '../src/render/ThreeModels';

it('keeps the body level and aligns the pitched head tip with core collision', () => {
  const model = buildMosquito();
  const position = { x: 340, y: 243, z: 97 };
  const aim = { yaw: 0.71, pitch: -0.42 };
  place(model.bodyGroup, position);
  model.bodyGroup.rotation.y = aim.yaw + Math.PI;
  model.headGroup.rotation.x = -aim.pitch;
  const expected = buildMosquito().bodyGroup;
  place(expected, proboscisTip(position, aim));
  expect(model.tip.getWorldPosition(new Vector3()).distanceTo(expected.position)).toBeLessThan(1e-9);
  expect(model.bodyGroup.rotation.x).toBe(0);
  expect(model.bodyGroup.rotation.z).toBe(0);
});
