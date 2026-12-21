import * as T from 'three';
import { box } from './ThreeModels';

export function buildRoom(scene: T.Scene) {
  scene.background = new T.Color(0x121727);
  scene.add(new T.HemisphereLight(0xa7bbff, 0x503322, 1.65));

  const moon = new T.DirectionalLight(0xc1d8ff, 2.15);
  moon.position.set(-3, 8, -4.5);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, far: 21 });
  moon.shadow.normalBias = 0.025;
  scene.add(moon);

  box(scene, 0x372831, 0, -0.21, 0, 8.2, 0.4, 6.19);
  const wood = [0x6b493c, 0x765044, 0x694737, 0x785448, 0x614338];
  for (let row = 0; row < 15; row++) {
    const first = row % 2 ? 0.65 : 1.3;
    for (let start = 0, col = 0; start < 7.99; col++) {
      const length = Math.min(col === 0 ? first : 1.3, 8 - start);
      const plank = box(scene, wood[(row * 3 + col * 7) % wood.length], start + length / 2 - 4,
        -0.04, -2.8 + row * 0.4, length - 0.015, 0.08, 0.389);
      plank.castShadow = false;
      start += length;
    }
  }

  const northWall = new T.Group();
  const westWall = new T.Group();
  const southWall = new T.Group();
  const eastWall = new T.Group();
  scene.add(northWall, westWall, southWall, eastWall);
  box(southWall, 0x474259, 0, 0.73, 3.08, 8.2, 1.46, 0.15);
  box(southWall, 0x77606a, 0, 0.105, 2.985, 8.01, 0.21, 0.08);
  box(eastWall, 0x484650, 4.085, 0.66, 0, 0.15, 1.32, 6.15);
  box(eastWall, 0x77606a, 3.985, 0.105, 0, 0.08, 0.21, 6.01);
  box(northWall, 0x42465f, 0, 0.74, -3.08, 8.2, 1.48, 0.15);
  box(westWall, 0x484650, -4.085, 0.55, 0, 0.15, 1.1, 6.15);
  box(northWall, 0x77606a, 0, 0.105, -2.985, 8.01, 0.21, 0.08);
  box(westWall, 0x77606a, -3.985, 0.105, 0, 0.08, 0.21, 6.01);
  box(northWall, 0x242a44, -1.9, 0.86, -2.975, 1.55, 0.97, 0.075);
  const pane = box(northWall, 0x436b9c, -1.9, 0.86, -2.925, 1.35, 0.77, 0.025);
  pane.material.emissive.setHex(0x28476f);
  const crescent = new T.Mesh(new T.CircleGeometry(0.145, 12), new T.MeshBasicMaterial({ color: 0xe9ce95 }));
  crescent.position.set(-2.21, 0.966, -2.907);
  northWall.add(crescent);
  const mask = new T.Mesh(new T.CircleGeometry(0.125, 12), new T.MeshBasicMaterial({ color: 0x557cb0 }));
  mask.position.set(-2.14, 1.012, -2.9);
  northWall.add(mask);
  box(northWall, 0x262b41, -1.9, 0.86, -2.902, 0.055, 0.81, 0.02);
  box(northWall, 0x262b41, -1.9, 0.82, -2.902, 1.36, 0.045, 0.02);
  box(northWall, 0x71545e, -1.9, 0.38, -2.88, 1.67, 0.08, 0.22);

  box(scene, 0x775362, 0, 0.013, 1.88, 4.2, 0.025, 0.91);
  box(scene, 0x915e66, 0, 0.028, 1.88, 3.96, 0.008, 0.71);
  for (let i = -4; i <= 4; i++) {
    const tuft = box(scene, 0xab7780, i * 0.4, 0.035, 1.88, 0.13, 0.006, 0.13);
    tuft.rotation.y = Math.PI / 4;
  }

  const lampX = 3.35;
  const lampZ = -0.94;
  box(scene, 0x674a4c, lampX, 0.22, lampZ, 0.63, 0.44, 0.57);
  box(scene, 0x957077, lampX, 0.41, lampZ + 0.29, 0.5, 0.11, 0.02);
  box(scene, 0xa07b56, lampX, 0.59, lampZ, 0.045, 0.31, 0.045);
  const shade = new T.Mesh(new T.CylinderGeometry(0.13, 0.24, 0.24, 6),
    new T.MeshStandardMaterial({ color: 0xffc27d, emissive: 0xa45528, emissiveIntensity: 0.65, flatShading: true }));
  shade.position.set(lampX, 0.78, lampZ);
  scene.add(shade);
  const lamp = new T.PointLight(0xffaa58, 7, 5.5, 2);
  lamp.position.set(lampX, 0.99, lampZ);
  scene.add(lamp);
  return { northWall, westWall, southWall, eastWall };
}
