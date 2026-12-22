import * as T from 'three';
import { HEARING, HUMAN } from '../config/constants';
import type { GameWorldState, WorldAction } from '../core/GameWorld';
import { getSlapCenter } from '../core/HumanAI';
import type { HumanState } from '../core/HumanAI';
import { distance } from '../core/MosquitoPhysics';
import { poseHuman } from './HumanAnimation';
import { CameraRig } from './CameraRig';
import { CombatHud } from './CombatHud';
import { buildBed, buildHelicopter, buildHuman, buildMosquito, buildProboscis, floorDisc, FLOOR_MARK, place, SCALE, sphereEffect } from './ThreeModels';
import { buildRoom } from './ThreeSceneSetup';

function ease(value: number): number {
  const t = T.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function createResident(root: T.Group, human: HumanState) {
  const bed = new T.Group();
  place(bed, human.bedPosition, 0);
  const blanket = buildBed(bed);
  const actor = buildHuman();
  const alert = sphereEffect(HEARING.maxDistance * SCALE, 0xe5b3a3, 0.19, true);
  const outline = sphereEffect(HUMAN.slapRadius * SCALE, 0xff9a88, 0.62, true);
  const fill = sphereEffect(HUMAN.slapRadius * SCALE, 0xff445e, 0.62);
  alert.renderOrder = 1;
  fill.renderOrder = 2;
  outline.renderOrder = 3;
  root.add(bed, actor.body, alert, outline, fill, ...Object.values(actor.glows).map(({ group }) => group));
  return { ...actor, blanket, alert, outline, fill };
}

export class ThreeRenderer {
  private readonly renderer: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly walls = buildRoom(this.scene);
  private readonly rig = new CameraRig();
  private lastCameraTime = 0;
  private readonly actors = new T.Group();
  private readonly mosquito = buildMosquito();
  private readonly viewProboscis = buildProboscis(1).group;
  private readonly viewTip = new T.Vector3();
  private readonly forward = new T.Vector3(0, 0, 1);
  private readonly mosquitoShadow = floorDisc(0.11, 0x0b1020, 0.84);
  private readonly mosquitoMarker = floorDisc(0.17, 0xa8ffd9, 0.77, true);
  private readonly helicopter = buildHelicopter();
  private readonly hud: CombatHud;
  private residents: ReturnType<typeof createResident>[] = [];
  private readonly impacts: { ring: ReturnType<typeof sphereEffect>; at: number }[] = [];
  private readonly headAnchor = new T.Vector3();
  private width = 0;
  private height = 0;

  constructor(private readonly canvas: HTMLCanvasElement, hud: HTMLElement, score: HTMLElement) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.11;
    this.hud = new CombatHud(hud, score);
    this.scene.add(this.actors, this.mosquito.bodyGroup, this.mosquitoShadow, this.mosquitoMarker, this.helicopter.body);
    this.rig.camera.add(this.viewProboscis);
    this.scene.add(this.rig.camera);
    this.viewProboscis.position.set(0, -0.145, -0.17);
    this.viewProboscis.visible = false;
    this.mosquitoMarker.renderOrder = 4;

  }

  cycleCamera() {
    return this.rig.cycle();
  }

  get cameraMode() { return this.rig.mode; }

  moveLook(dx: number, dy: number): void {
    this.rig.look(dx, dy);
  }

  zoomBy(pixels: number): void { this.rig.scroll(pixels); }
  movementYaw(): number { return this.rig.movementYaw(); }
  biteAim() { return this.rig.biteAim(); }

  reset(world: GameWorldState): void {
    this.lastCameraTime = 0;
    const spawn = world.mosquito.position;
    const nearest = world.humans.reduce((best, human) =>
      distance(spawn, human.position) < distance(spawn, best.position) ? human : best);
    this.rig.reset(Math.atan2(spawn.x - nearest.position.x, spawn.y - nearest.position.y));
    this.actors.traverse((object) => {
      if (object instanceof T.Mesh) {
        object.geometry.dispose();
        (object.material as T.Material).dispose();
      }
    });
    this.actors.clear();
    this.impacts.length = 0;
    this.hud.reset();
    this.residents = world.humans.map((human) => createResident(this.actors, human));
    this.mosquito.bodyGroup.rotation.set(0, 0, 0);
  }

  effect(action: WorldAction, time: number): void {
    if (action.type !== 'SLAP') return;
    const ring = sphereEffect(action.target.radius * SCALE, action.hit ? 0xffcfb0 : 0xef5267, 0.82, true);
    place(ring, action.target.center);
    ring.renderOrder = 4;
    this.impacts.push({ ring, at: time });
    this.actors.add(ring);
  }

  private resize(): void {
    const width = this.canvas.clientWidth;
    const height = this.canvas.clientHeight;
    if (!width || !height || (this.width === width && this.height === height)) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.rig.resize(width / height);
  }

  private cinematic(world: GameWorldState, time: number) {
    const { body, rotor, tail } = this.helicopter;
    body.visible = world.status === 'VICTORY_HELICOPTER';
    let board = 0;
    if (body.visible) {
      const passengers = world.humans.filter((human) => human.phase === 'RAGE_QUIT');
      const pickup = passengers.reduce((sum, human) => ({
        x: sum.x + human.position.x / passengers.length,
        y: sum.y + human.position.y / passengers.length,
      }), { x: 0, y: 0 });
      const t = world.animationTimer;
      board = ease((t - 1.43) / 0.91);
      const ascend = ease((t - 2.36) / 1.8);
      place(body, { ...pickup, z: 0 }, 0.89 + 6.2 * (1 - ease(t / 1.43)) + 10 * ascend);
      body.rotation.y = -0.42 + ascend * 0.75;
      rotor.rotation.y = time * 37;
      tail.rotation.x = time * 49;
    }
    return { board, helicopter: body };
  }

  draw(world: GameWorldState, time: number, probabilities: boolean): void {
    this.resize();
    const { board, helicopter } = this.cinematic(world, time);
    const mosquito = world.mosquito.position;
    const { bodyGroup: mosquitoBody, headGroup, wings } = this.mosquito;
    place(mosquitoBody, mosquito);
    const delta = Math.min(0.1, time - this.lastCameraTime);
    this.lastCameraTime = time;
    this.rig.update(mosquitoBody.position, delta, helicopter.visible ? helicopter.position : undefined);
    const camera = this.rig.camera;
    this.walls.northWall.visible = camera.position.z >= -3.01;
    this.walls.westWall.visible = camera.position.x >= -4.01;
    const insideView = !helicopter.visible;
    this.walls.southWall.visible = insideView && camera.position.z <= 3.01;
    this.walls.eastWall.visible = insideView && camera.position.x <= 4.01;
    world.humans.forEach((human, index) => {
      const resident = this.residents[index];
      const { body, head, blanket, alert, outline, fill } = resident;
      const escaped = human.phase === 'RAGE_QUIT';
      const chasing = human.phase === 'CHASING';
      const waking = human.phase === 'WAKING_UP';
      body.visible = !escaped || (helicopter.visible && board < 1);
      poseHuman(resident, human, blanket, time);
      if (escaped && helicopter.visible) {
        body.rotation.x = 0;
        body.position.lerp(helicopter.position, board);
        body.position.y += Math.sin(board * Math.PI) * 0.8;
      }
      alert.visible = !escaped && !waking;
      place(alert, human.position);
      const separation = distance(human.position, mosquito);
      alert.material.color.setHex(chasing ? 0xff7b70 : separation <= HEARING.maxDistance ? 0xedbb86 : 0xb3b9d2);
      outline.visible = fill.visible = !!human.windUp && world.status === 'PLAYING';
      if (human.windUp && outline.visible) {
        const center = getSlapCenter(human.position, human.windUp);
        place(outline, center);
        place(fill, center);
        const progress = human.windUp.progress;
        fill.scale.setScalar(progress);
      }
      head.getWorldPosition(this.headAnchor);
      this.hud.project(human, this.headAnchor, camera, chasing ? 0.39 : 0.34, !escaped);
    });

    const alive = world.status !== 'GAME_OVER';
    this.mosquitoShadow.visible = this.mosquitoMarker.visible = alive;
    const firstPerson = this.rig.mode === 'FIRST_PERSON' && !helicopter.visible;
    mosquitoBody.visible = alive && !firstPerson;
    this.viewProboscis.visible = alive && firstPerson;
    mosquitoBody.rotation.set(0, world.aim.yaw + Math.PI, 0);
    headGroup.rotation.x = -world.aim.pitch;
    if (this.viewProboscis.visible) {
      this.mosquito.tip.getWorldPosition(this.viewTip);
      camera.worldToLocal(this.viewTip).sub(this.viewProboscis.position);
      this.viewProboscis.scale.z = this.viewTip.length();
      this.viewProboscis.quaternion.setFromUnitVectors(this.forward, this.viewTip.normalize());
    }
    place(this.mosquitoShadow, mosquito, FLOOR_MARK);
    place(this.mosquitoMarker, mosquito, FLOOR_MARK);
    wings.forEach((wing, i) => { wing.rotation.z = Math.sin(time * 119) * (i ? 0.84 : -0.84); });

    for (let index = this.impacts.length - 1; index >= 0; index--) {
      const { ring, at } = this.impacts[index];
      const age = time - at;
      ring.material.opacity = Math.max(0, 0.82 * (1 - age / 0.29));
      if (age < 0.29) continue;
      ring.removeFromParent();
      ring.geometry.dispose();
      ring.material.dispose();
      this.impacts.splice(index, 1);
    }
    this.hud.draw(world, probabilities);
    this.renderer.render(this.scene, camera);
  }
}
