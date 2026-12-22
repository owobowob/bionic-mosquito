import { expect, it, vi } from 'vitest';
import { PointerLook } from '../src/input/PointerLook';
import { CameraRig } from '../src/render/CameraRig';

it('routes locked mouse motion and wheel input through both camera modes', () => {
  const document = Object.assign(new EventTarget(), { pointerLockElement: null as unknown });
  const canvas = Object.assign(new EventTarget(), {
    requestPointerLock() {
      document.pointerLockElement = this;
      document.dispatchEvent(new Event('pointerlockchange'));
    },
  });
  vi.stubGlobal('document', document);
  try {
    const rig = new CameraRig();
    const pause = vi.fn();
    const zoom = vi.fn((pixels: number) => rig.scroll(pixels));
    new PointerLook(canvas as unknown as HTMLCanvasElement, {} as HTMLElement, {
      active: () => true, move: (x, y) => rig.look(x, y), zoom, pause,
    });
    canvas.dispatchEvent(new Event('click'));
    expect(document.pointerLockElement).toBe(canvas);
    for (const mode of ['THIRD_PERSON', 'FIRST_PERSON'] as const) {
      expect(rig.mode).toBe(mode);
      const previous = rig.biteAim();
      document.dispatchEvent(Object.assign(new Event('mousemove'), { movementX: 10, movementY: -6 }));
      expect(rig.biteAim().yaw).toBeLessThan(previous.yaw);
      expect(rig.biteAim().pitch).toBeGreaterThan(previous.pitch);
      const wheel = Object.assign(new Event('wheel', { cancelable: true }), { deltaMode: 0, deltaY: -80 });
      canvas.dispatchEvent(wheel);
      expect(wheel.defaultPrevented).toBe(true);
      expect(zoom).toHaveBeenLastCalledWith(-80);
      rig.cycle();
    }
    document.pointerLockElement = null;
    document.dispatchEvent(new Event('pointerlockchange'));
    expect(pause).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});
