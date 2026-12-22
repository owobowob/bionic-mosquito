import * as T from 'three';
import { BITE_PARTS, biteRegion, getBitePosition } from '../core/HumanBites';
import { humanPose } from '../core/HumanPose';
import { poseBiteGlow } from './BiteGlow';
import type { HumanState } from '../core/HumanAI';
import { buildHuman, place, SCALE } from './ThreeModels';

type Model = ReturnType<typeof buildHuman>;
const down = new T.Vector3(0, -1, 0);
const spot = new T.Object3D();
const endPoint = new T.Object3D();

export function poseHuman(model: Model, human: HumanState, blanket: T.Group, time: number): void {
  const { body, arms, head, glows } = model;
  const upright = human.phase === 'CHASING';
  const waking = human.phase === 'WAKING_UP';
  const progress = human.wakeUpProgress;
  const pose = humanPose(human);
  body.rotation.set(pose.tilt, pose.yaw, 0);
  place(body, pose.position);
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
    glow.group.visible = !waking && human.phase !== 'RAGE_QUIT';
    const { start, end, radius } = biteRegion(human, part);
    place(spot, start);
    place(endPoint, end);
    poseBiteGlow(glow, spot.position, endPoint.position, radius * SCALE, time);
  }
}

