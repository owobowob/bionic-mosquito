import * as T from 'three';
import { HEARING, HUMAN } from '../config/constants';
import type { GameWorldState, WorldAction } from '../core/GameWorld';
import { getSlapCenter } from '../core/HumanAI';
import type { HumanState } from '../core/HumanAI';
import { distance } from '../core/MosquitoPhysics';
import { findBiteTarget } from '../core/HumanBites';
import { poseHuman } from './HumanAnimation';
import { CameraRig } from './CameraRig';
import { CursorAim } from './CursorAim';
import { CombatHud } from './CombatHud';
import { buildBed, buildHelicopter, buildHuman, buildMosquito, floorDisc, FLOOR_MARK, place, SCALE, sphereEffect } from './ThreeModels';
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
  root.add(bed, actor.body, alert, outline, fill, ...Object.values(actor.glows));
  return { ...actor, blanket, alert, outline, fill };
}

export class ThreeRenderer {
  private readonly renderer: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly walls = buildRoom(this.scene);
  private readonly rig = new CameraRig();
  private readonly cursorAim = new CursorAim();
  private lastCameraTime = 0;
  private readonly actors = new T.Group();
  private readonly mosquito = buildMosquito();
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
    this.scene.add(this.actors, this.mosquito.body, this.mosquitoShadow, this.mosquitoMarker, this.helicopter.body);
    this.mosquitoMarker.renderOrder = 4;

  }

  cycleCamera() {
    this.cursorAim.clear();
    return this.rig.cycle();
  }

  get cameraMode() { return this.rig.mode; }

  moveLook(dx: number, dy: number): void {
    this.cursorAim.clear();
    this.rig.look(dx, dy);
  }

  pointAt(x: number, y: number): void { this.cursorAim.point(x, y); }
  clearAim(): void { this.cursorAim.clear(); }
  zoomBy(pixels: number): void { this.rig.scroll(pixels); }
  movementYaw(): number { return this.rig.movementYaw(); }

  reset(world: GameWorldState): void {
    this.lastCameraTime = 0;
    const spawn = world.mosquito.position;
    const nearest = world.humans.reduce((best, human) =>
      distance(spawn, human.position) < distance(spawn, best.position) ? human : best);
    this.rig.reset(Math.atan2(spawn.x - nearest.position.x, spawn.y - nearest.position.y));
    this.cursorAim.clear();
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
    this.mosquito.body.rotation.set(0, 0, 0);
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
    const { body: mosquitoBody, wings } = this.mosquito;
    const { velocity } = world.mosquito;
    const speed = Math.hypot(velocity.x, velocity.y);
    place(mosquitoBody, mosquito);
    const delta = Math.min(0.1, time - this.lastCameraTime);
    this.lastCameraTime = time;
    this.rig.update(mosquitoBody.position, delta, helicopter.visible ? helicopter.position : undefined);
    const camera = this.rig.camera;
    if (this.rig.mode === 'CLOSE_TOP_DOWN' && world.status === 'PLAYING') {
      const heading = this.cursorAim.heading(camera, mosquitoBody.position);
      if (heading !== undefined) this.rig.aimToward(heading, delta);
    }
    this.walls.northWall.visible = camera.position.z >= -3.01;
    this.walls.westWall.visible = camera.position.x >= -4.01;
    const insideView = this.rig.mode !== 'CLOSE_TOP_DOWN' && !helicopter.visible;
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
    mosquitoBody.visible = alive && (helicopter.visible || this.rig.mode !== 'FIRST_PERSON');
    mosquitoBody.rotation.y = this.rig.yaw + Math.PI;
    mosquitoBody.rotation.x = Math.min(speed / 850, 0.35);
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
    const biteReady = !!findBiteTarget(world.humans, mosquito);
    this.hud.draw(world, probabilities, biteReady && world.biteCooldownRemaining <= 0 && world.status === 'PLAYING');
    this.renderer.render(this.scene, camera);
  }
}
