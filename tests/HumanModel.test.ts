import { Box3, Group } from 'three';
import { describe, expect, it } from 'vitest';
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

  it('keeps the standing sole on the floor and clears the floor during strides', () => {
    const { body, legs } = buildHuman();
    place(body, { ...human.position, z: HUMAN_STANDING_CHEST_Z });
    expect(new Box3().setFromObject(body, true).min.y).toBeCloseTo(0, 6);
    poseLeg(legs[0], 0.32);
    poseLeg(legs[1], -0.32);
    expect(new Box3().setFromObject(body, true).min.y).toBeGreaterThanOrEqual(-0.000001);
  });
});
