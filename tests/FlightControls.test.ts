import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { rotateLook, worldMove } from '../src/input/FlightControls';
import { CameraRig } from '../src/render/CameraRig';
import { CursorAim } from '../src/render/CursorAim';

describe('3D flight controls', () => {
  it('maps yaw zero and a quarter turn into the camera horizontal basis', () => {
    expect(worldMove(0, 1, 0, 0)).toEqual({ x: 0, y: -1, z: 0 });
    expect(worldMove(0, 0, 1, 1)).toEqual({ x: 1, y: -0, z: 1 });
    const turn = worldMove(Math.PI / 2, 1, 1, -1);
    expect(turn.x).toBeCloseTo(-Math.SQRT1_2);
    expect(turn.y).toBeCloseTo(-Math.SQRT1_2);
    expect(turn.z).toBe(-1);
  });

  it('turns toward mouse motion and clamps both pitch extremes', () => {
    expect(rotateLook(0, 0, 10, 0).yaw).toBeLessThan(0);
    const limit = Math.PI / 2 - 0.05;
    expect(rotateLook(0, 0, 0, -10000).pitch).toBe(limit);
    expect(rotateLook(0, 0, 0, 10000).pitch).toBe(-limit);
  });

  it('points top-down movement toward the cursor at the mosquito altitude', () => {
    const rig = new CameraRig();
    rig.mode = 'CLOSE_TOP_DOWN';
    rig.resize(16 / 9);
    const mosquito = new Vector3(0.7, 1.1, -0.4);
    rig.update(mosquito, 1);
    const target = mosquito.clone().add(new Vector3(0.6, 0, -0.9));
    const projected = target.clone().project(rig.camera);
    const cursor = new CursorAim();
    cursor.point(projected.x, projected.y);
    const heading = cursor.heading(rig.camera, mosquito);
    expect(heading).toBeDefined();
    rig.aimToward(heading!, 2);
    const forward = worldMove(rig.movementYaw(), 1, 0, 0);
    expect(forward.x).toBeCloseTo(0.6 / Math.hypot(0.6, 0.9));
    expect(forward.y).toBeCloseTo(-0.9 / Math.hypot(0.6, 0.9));
    const previousYaw = rig.movementYaw();
    rig.look(100, 0);
    expect(rig.movementYaw()).toBeLessThan(previousYaw);
    rig.update(mosquito, 1);
    expect(rig.camera.rotation.y).not.toBeCloseTo(rig.movementYaw());
  });

  it('clamps zoom and preserves a separate zoom target per mode', () => {
    const rig = new CameraRig();
    const mosquito = new Vector3(0, 1, 0);
    rig.mode = 'FIRST_PERSON';
    rig.scroll(-100000);
    rig.update(mosquito, 1);
    expect(rig.camera.fov).toBeCloseTo(40);
    rig.scroll(100000);
    rig.update(mosquito, 0.01);
    expect(rig.camera.fov).toBeGreaterThan(40);
    expect(rig.camera.fov).toBeLessThan(85);
    rig.update(mosquito, 4);
    expect(rig.camera.fov).toBeCloseTo(85);

    rig.mode = 'THIRD_PERSON';
    rig.scroll(100000);
    rig.update(mosquito, 4);
    expect(Math.hypot(rig.camera.position.x, rig.camera.position.z)).toBeCloseTo(6.8 * Math.cos(0.2));
    rig.mode = 'CLOSE_TOP_DOWN';
    rig.scroll(-100000);
    rig.update(mosquito, 4);
    expect(rig.camera.position.y).toBeCloseTo(0.4 + 5.2 * 0.65);
    rig.mode = 'FIRST_PERSON';
    rig.update(mosquito, 4);
    expect(rig.camera.fov).toBeCloseTo(85);
  });

  it.each(['FIRST_PERSON', 'THIRD_PERSON'] as const)(
    'aligns W and D with the rendered camera in %s',
    (mode) => {
      const rig = new CameraRig();
      const mosquito = new Vector3(1, 2, 3);
      rig.mode = mode;
      rig.reset(0.7);
      rig.look(100, -10000);
      rig.update(mosquito, 1 / 60);
      expect(rig.camera.rotation.order).toBe('YXZ');
      expect(rig.camera.rotation.z).toBe(0);

      const view = rig.camera.getWorldDirection(new Vector3());
      const projected = new Vector3(view.x, 0, view.z).normalize();
      const viewRight = new Vector3(1, 0, 0).applyQuaternion(rig.camera.quaternion);
      const forward = worldMove(rig.movementYaw(), 1, 0, 0);
      const right = worldMove(rig.movementYaw(), 0, 1, 0);
      expect(forward.x).toBeCloseTo(projected.x);
      expect(forward.y).toBeCloseTo(projected.z);
      expect(right.x).toBeCloseTo(viewRight.x);
      expect(right.y).toBeCloseTo(viewRight.z);
      expect(forward.z).toBe(0);
      if (mode === 'FIRST_PERSON') expect(rig.camera.position).toEqual(mosquito);
    },
  );
});
