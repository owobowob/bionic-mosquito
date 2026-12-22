import * as T from 'three';
import { HUMAN_BITE_PARTS, HUMAN_BODY_SCALE, HUMAN_STANDING_CHEST_Z, HUMAN_LIMB_JOINTS, MOSQUITO_NECK_OFFSET, PROBOSCIS_OFFSET, ROOM } from '../config/constants';
import { buildBiteGlow } from './BiteGlow';
import { BITE_PARTS } from '../core/HumanBites';
import type { BitePart } from '../core/HumanBites';
import type { Vector3 } from '../core/MosquitoPhysics';

export const SCALE = 0.01;
export const FLOOR_MARK = 0.05;

export function place(object: T.Object3D, point: Vector3, height = point.z * SCALE): void {
  object.position.set((point.x - ROOM.width / 2) * SCALE, height, (point.y - ROOM.height / 2) * SCALE);
}

function solid(parent: T.Object3D, geometry: T.BufferGeometry, color: number, x: number, y: number, z: number) {
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, flatShading: true, roughness: 0.83 }));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function box(parent: T.Object3D, color: number, x: number, y: number, z: number,
  width: number, height: number, depth: number,
) {
  return solid(parent, new T.BoxGeometry(width, height, depth), color, x, y, z);
}

function gem(parent: T.Object3D, color: number, x: number, y: number, z: number,
  width: number, height: number, depth: number,
) {
  const mesh = solid(parent, new T.IcosahedronGeometry(1, 1), color, x, y, z);
  mesh.scale.set(width, height, depth);
  return mesh;
}

export function buildBed(parent: T.Object3D): T.Group {
  box(parent, 0x432b2d, 0, 0.15, 0.16, 1.18, 0.3, 1.86);
  box(parent, 0x654057, 0, 0.35, -0.72, 1.24, 0.7, 0.12).name = 'headboard';
  box(parent, 0xb8a69a, 0, 0.33, 0.16, 1.1, 0.16, 1.76);
  box(parent, 0xebd8bd, 0, 0.445, -0.42, 0.74, 0.13, 0.38).name = 'pillow';
  const blanket = new T.Group();
  parent.add(blanket);
  box(blanket, 0x425c70, 0, 0.43, 0.48, 1.1, 0.1, 1.04);
  box(blanket, 0x76908f, 0, 0.485, 0.03, 1.11, 0.024, 0.14);
  for (const x of [-0.41, 0.41]) box(blanket, 0x648087, x, 0.487, 0.37, 0.025, 0.02, 0.59);
  return blanket;
}

const hipHeight = 0.46;
const soleFront = 0.146;
const soleBack = -0.074;

export function poseLeg(leg: T.Group, stride: number): void {
  leg.rotation.x = stride;
  const sin = Math.sin(stride);
  const soleDepth = hipHeight * Math.cos(stride) + Math.max(soleFront * sin, soleBack * sin);
  leg.position.y = Math.max(hipHeight, soleDepth);
}

export function buildHuman() {
  const body = new T.Group();
  body.scale.setScalar(HUMAN_BODY_SCALE);
  const anatomy = new T.Group();
  const chest = HUMAN_STANDING_CHEST_Z * SCALE / HUMAN_BODY_SCALE;
  anatomy.position.y = -chest;
  body.add(anatomy);
  const { x, y, z } = HUMAN_BITE_PARTS.HEAD;
  const head = gem(anatomy, 0xe6ac83, x, y, z, 0.17, 0.185, 0.163);
  gem(anatomy, 0x452e31, 0, 1.02, 0.056, 0.174, 0.142, 0.15);
  for (const side of [-1, 1]) {
    box(anatomy, 0x573640, side * 0.061, 0.942, 0.206, 0.057, 0.017, 0.024);
  }
  gem(anatomy, 0x9a626c, 0, chest, 0, 0.22, 0.233, 0.125);
  const arms = [-1, 1].map((side) => {
    const arm = new T.Group();
    const hand = side < 0 ? HUMAN_BITE_PARTS.LEFT_HAND : HUMAN_BITE_PARTS.RIGHT_HAND;
    const joint = side < 0 ? HUMAN_LIMB_JOINTS.LEFT_HAND : HUMAN_LIMB_JOINTS.RIGHT_HAND;
    arm.position.set(joint.x, joint.y, joint.z);
    gem(arm, 0xc58977, 0, -0.14, 0, 0.067, 0.192, 0.066);
    gem(arm, 0xe6ac83, 0, hand.y - joint.y, 0, 0.072, 0.075, 0.065);
    anatomy.add(arm);
    return arm;
  });
  const legs = [-1, 1].map((side) => {
    const leg = new T.Group();
    const foot = side < 0 ? HUMAN_BITE_PARTS.LEFT_FOOT : HUMAN_BITE_PARTS.RIGHT_FOOT;
    const joint = side < 0 ? HUMAN_LIMB_JOINTS.LEFT_FOOT : HUMAN_LIMB_JOINTS.RIGHT_FOOT;
    leg.position.set(joint.x, joint.y, joint.z);
    box(leg, 0x607586, 0, -0.21, 0, 0.13, 0.44, 0.15);
    box(leg, 0x3b3645, 0, foot.y - hipHeight, foot.z, 0.14, 0.08, 0.22);
    anatomy.add(leg);
    return leg;
  });
  const glows = Object.fromEntries(BITE_PARTS.map((part) => [part, buildBiteGlow()])) as Record<BitePart, ReturnType<typeof buildBiteGlow>>;
  return { body, head, arms, legs, glows };
}

export function buildProboscis(length: number) {
  const group = new T.Group();
  const layer = (tipRadius: number, baseRadius: number, color: number, opacity: number) => {
    const geometry = new T.CylinderGeometry(tipRadius, baseRadius, length, 12);
    geometry.rotateX(Math.PI / 2);
    geometry.translate(0, 0, length / 2);
    const material = new T.MeshBasicMaterial({
      color, opacity, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.renderOrder = 999;
    group.add(mesh);
    return mesh;
  };
  const glow = layer(0.012, 0.027, 0xff3434, 0.22);
  glow.name = 'proboscisGlow';
  const proboscisMesh = layer(0.006, 0.017, 0xff2222, 1);
  proboscisMesh.name = 'proboscisMesh';
  return { group, proboscisMesh, glow };
}

export function buildMosquito() {
  const bodyGroup = new T.Group();
  const headGroup = new T.Group();
  const neck = MOSQUITO_NECK_OFFSET * SCALE;
  const reach = (PROBOSCIS_OFFSET - MOSQUITO_NECK_OFFSET) * SCALE;
  headGroup.position.z = neck;
  bodyGroup.add(headGroup);
  gem(bodyGroup, 0x274b52, 0, 0, -0.105, 0.09, 0.075, 0.23);
  gem(bodyGroup, 0x53b29c, 0, 0, 0.06, 0.115, 0.092, 0.12);
  gem(headGroup, 0x69cfb4, 0, 0.025, 0.17 - neck, 0.077, 0.067, 0.082);
  for (const side of [-1, 1]) gem(headGroup, 0xa3ffe3, side * 0.049, 0.044, 0.086, 0.034, 0.041, 0.042);
  const lance = buildProboscis(0.26);
  lance.group.position.z = reach - 0.26;
  headGroup.add(lance.group);
  const tip = new T.Object3D();
  tip.position.z = reach;
  headGroup.add(tip);
  const wings = [-1, 1].map((side) => {
    const wing = new T.Group();
    gem(wing, 0x9bcada, side * 0.21, 0.01, -0.045, 0.26, 0.019, 0.096);
    for (let i = 0; i < 3; i++) {
      const leg = box(bodyGroup, 0x5c948e, side * 0.105, -0.043, -0.08 + i * 0.084, 0.16, 0.019, 0.024);
      leg.rotation.y = side * 0.43;
    }
    bodyGroup.add(wing);
    return wing;
  });
  return { bodyGroup, headGroup, wings, tip, proboscisMesh: lance.proboscisMesh };
}

export function buildHelicopter() {
  const body = new T.Group();
  gem(body, 0xdf924d, 0, 0, 0, 0.52, 0.35, 0.6);
  gem(body, 0x375e72, 0, 0.095, 0.295, 0.42, 0.274, 0.37);
  box(body, 0xab6747, 0, 0.002, -0.73, 0.14, 0.14, 0.92);
  box(body, 0xdf924d, 0, 0.14, -1.11, 0.12, 0.43, 0.25);
  for (const side of [-1, 1]) {
    box(body, 0xd9b99f, side * 0.36, -0.32, 0, 0.06, 0.285, 0.07);
    box(body, 0xd9b99f, side * 0.36, -0.45, 0, 0.065, 0.06, 1.08);
  }
  const rotor = new T.Group();
  rotor.position.y = 0.46;
  box(rotor, 0xd3e5dd, 0, 0, 0, 2.55, 0.035, 0.13);
  box(rotor, 0x799c9c, 0, 0, 0, 0.125, 0.03, 2.05);
  const tail = new T.Group();
  tail.position.set(0.095, 0.14, -1.11);
  box(tail, 0xc6d6d4, 0, 0, 0, 0.03, 0.52, 0.075);
  box(tail, 0x799c9c, 0, 0, 0, 0.03, 0.075, 0.47);
  body.add(rotor, tail);
  return { body, rotor, tail };
}

export function sphereEffect(radius: number, color: number, opacity: number, wireframe = false) {
  const geometry = new T.SphereGeometry(radius, 24, 16);
  const material = new T.MeshBasicMaterial({ color, opacity, wireframe, transparent: true, depthWrite: false });
  return new T.Mesh(geometry, material);
}

export function floorDisc(radius: number, color: number, opacity: number, ring = false) {
  const geometry = ring ? new T.RingGeometry(radius * 0.95, radius, 64) : new T.CircleGeometry(radius, 64);
  geometry.rotateX(-Math.PI / 2);
  const material = new T.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false, depthTest: false });
  return new T.Mesh(geometry, material);
}
