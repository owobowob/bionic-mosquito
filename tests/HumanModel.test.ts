import { Box3, Group, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { biteRegion, getBitePosition } from '../src/core/HumanBites';
import { poseHuman } from '../src/render/HumanAnimation';
import { createHuman } from '../src/core/HumanAI';
import { buildBed, buildHuman, place, poseLeg } from '../src/render/ThreeModels';
import { HUMAN_STANDING_CHEST_Z } from '../src/config/constants';

describe('human model alignment', () => {
  const human = createHuman('resident', { x: 400, y: 300 });

  it('places the enlarged head on the pillow, clear of the headboard', () => {
    const bed = new Group();
    place(bed, human.bedPosition);
    buildBed(bed);
    const { body, head } = buildHuman();
    place(body, human.position);
    body.rotation.x = -Math.PI / 2;
    const bounds = new Box3().setFromObject(body, true);
    const face = new Box3().setFromObject(head, true);
    const pillow = new Box3().setFromObject(bed.getObjectByName('pillow')!, true);
    const board = new Box3().setFromObject(bed.getObjectByName('headboard')!, true);
    expect(bounds.min.z).toBeGreaterThan(board.max.z);
    expect(face.getCenter(body.position.clone()).z).toBeGreaterThan(pillow.min.z);
    expect(face.getCenter(body.position.clone()).z).toBeLessThan(pillow.max.z);
    expect(face.min.y).toBeCloseTo(pillow.max.y, 1);
  });

  it('aligns the animated hand and cue with the core point in both poses', () => {
    const slap = { offsetX: 23, offsetY: -10, offsetZ: 12, quadrant: 'TOP_RIGHT' as const, radius: 34 };
    const blanket = new Group();
    const model = buildHuman();
    const standing = { ...human, phase: 'CHASING' as const, facing: 0.7,
      position: { ...human.position, z: HUMAN_STANDING_CHEST_Z } };
    for (const pose of [human, standing]) {
      for (const progress of [0, 0.5, 1]) {
        const active = { ...pose, windUp: { ...slap, progress } };
        poseHuman(model, active, blanket, 0);
        const expected = new Object3D();
        place(expected, getBitePosition(active, 'LEFT_HAND'));
        expect(model.arms[0].localToWorld(new Vector3(0, -0.3, 0)).distanceTo(expected.position)).toBeLessThan(1e-6);
        expect(model.glows.LEFT_HAND.group.position.distanceTo(expected.position)).toBeLessThan(1e-6);
      }
    }
  });

  it('keeps capsule endpoints aligned during the wake animation', () => {
    const waking = { ...human, phase: 'WAKING_UP' as const, wakeUpProgress: 0.7 };
    const model = buildHuman();
    poseHuman(model, waking, new Group(), 0);
    const expected = new Object3D();
    const { start, end } = biteRegion(waking, 'LEFT_HAND');
    place(expected, start);
    expect(model.arms[0].getWorldPosition(new Vector3()).distanceTo(expected.position)).toBeLessThan(1e-6);
    place(expected, end);
    expect(model.glows.LEFT_HAND.group.position.distanceTo(expected.position)).toBeLessThan(1e-6);
    expect(model.glows.LEFT_HAND.group.visible).toBe(false);
  });

  it('keeps the standing sole on the floor and clears the floor during strides', () => {
    const { body, legs } = buildHuman();
    place(body, { ...human.position, z: HUMAN_STANDING_CHEST_Z });
    expect(new Box3().setFromObject(body, true).min.y).toBeCloseTo(0, 6);
    poseLeg(legs[0], 0.32);
    poseLeg(legs[1], -0.32);
    expect(new Box3().setFromObject(body, true).min.y).toBeGreaterThanOrEqual(-0.000001);
  });
});
