import * as T from 'three';

const up = new T.Vector3(0, 1, 0);

export function buildBiteGlow() {
  const group = new T.Group();
  const material = new T.MeshBasicMaterial({ color: 0x39ff14, transparent: true, opacity: 0.26, depthWrite: false });
  const startCap = new T.Mesh(new T.SphereGeometry(1, 14, 10), material);
  const endCap = new T.Mesh(new T.SphereGeometry(1, 14, 10), material);
  const shaft = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 14), material);
  group.add(startCap, endCap, shaft);
  return { group, shaft, startCap, endCap, material };
}

export function poseBiteGlow(glow: ReturnType<typeof buildBiteGlow>, start: T.Vector3, end: T.Vector3,
  radius: number, time: number): void {
  glow.group.position.copy(end);
  const direction = end.clone().sub(start);
  const length = direction.length();
  const extended = length > 1e-6;
  if (extended) glow.group.quaternion.setFromUnitVectors(up, direction.multiplyScalar(1 / length));
  glow.startCap.visible = glow.shaft.visible = extended;
  glow.startCap.position.y = -length;
  glow.shaft.position.y = -length / 2;
  glow.shaft.scale.set(radius, length, radius);
  glow.startCap.scale.setScalar(radius);
  glow.endCap.scale.setScalar(radius);
  glow.material.opacity = 0.25 + 0.12 * Math.sin(time * 4.5);
}
