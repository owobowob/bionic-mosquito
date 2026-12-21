import * as T from 'three';
import { BITE_PARTS, getBitePosition } from '../core/HumanBites';
import { wakeDestination } from '../core/HumanAI';
import type { HumanState } from '../core/HumanAI';
import { buildHuman, place } from './ThreeModels';

type Model = ReturnType<typeof buildHuman>;
const down = new T.Vector3(0, -1, 0);
const spot = new T.Object3D();
const destination = new T.Object3D();

export function poseHuman(model: Model, human: HumanState, blanket: T.Group, time: number): void {
  const { body, arms, head, glows } = model;
  const upright = human.phase === 'CHASING';
  const waking = human.phase === 'WAKING_UP';
  const progress = human.wakeUpProgress;
  body.rotation.set(upright ? 0 : -Math.PI / 2, upright ? human.facing : 0, 0);
  place(body, human.position);
  if (waking) {
    const sit = T.MathUtils.smoothstep(progress, 0, 0.55);
    const rise = T.MathUtils.smoothstep(progress, 0.5, 1);
    const target = wakeDestination(human);
    place(destination, target);
    body.rotation.x += sit * Math.PI / 2;
    body.position.lerp(destination.position, rise);
    body.position.y += Math.sin(Math.PI * rise) * (human.onFloor ? 0.18 : 0.45);
  }
  const throwOpen = human.onFloor ? 1 : waking ? T.MathUtils.smoothstep(progress, 0.15, 0.65) : 0;
  blanket.position.set(throwOpen * 0.24, throwOpen * 0.08, throwOpen * 0.38);
  blanket.rotation.set(throwOpen * -0.66, throwOpen * 0.4, 0);
  head.material.color.setHex(upright ? 0xff806b : 0xe6ac83);

  arms.forEach((arm, index) => {
    arm.rotation.set(0, 0, 0);
    arm.scale.y = 1;
    if (waking || (!human.windUp && !human.slapRecovery)) return;
    const part = index === 0 ? 'LEFT_HAND' : 'RIGHT_HAND';
    place(spot, getBitePosition(human, part));
    const direction = arm.parent!.worldToLocal(spot.position).sub(arm.position);
    const length = direction.length();
    if (length > 1e-6) arm.quaternion.setFromUnitVectors(down, direction.multiplyScalar(1 / length));
    arm.scale.y = length / 0.3;
  });

  for (const part of BITE_PARTS) {
    const glow = glows[part];
    glow.visible = !waking && human.phase !== 'RAGE_QUIT';
    if (!glow.visible) continue;
    place(spot, getBitePosition(human, part));
    glow.position.copy(spot.position);
    const pulse = 0.5 + 0.5 * Math.sin(time * 4.5);
    glow.material.opacity = 0.24 + pulse * 0.18;
    glow.scale.setScalar(0.92 + pulse * 0.18);
  }
}

