import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { rotateLook, worldMove } from '../src/input/FlightControls';
import { CameraRig } from '../src/render/CameraRig';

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

  it.each(['FIRST_PERSON', 'THIRD_PERSON', 'CLOSE_TOP_DOWN'] as const)(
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
