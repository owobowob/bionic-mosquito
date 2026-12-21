import * as T from 'three';
import { HEARING, HUMAN } from '../config/constants';
import type { GameWorldState, WorldAction } from '../core/GameWorld';
import { getSlapCenter } from '../core/HumanAI';
import type { HumanState } from '../core/HumanAI';
import { distance } from '../core/MosquitoPhysics';
import { CameraRig } from './CameraRig';
import { CombatHud } from './CombatHud';
import { buildBed, buildHelicopter, buildHuman, buildMosquito, floorDisc, FLOOR_MARK, place, SCALE } from './ThreeModels';
import { buildRoom } from './ThreeSceneSetup';

function ease(value: number): number {
  const t = T.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function createResident(root: T.Group, human: HumanState) {
  const bed = new T.Group();
  place(bed, human.bedPosition, 0);
  buildBed(bed);
  const actor = buildHuman();
  const alert = floorDisc(HEARING.maxDistance * SCALE, 0xe5b3a3, 0.46, true);
  const outline = floorDisc(HUMAN.slapRadius * SCALE, 0xff9a88, 0.98, true);
  const fill = floorDisc(HUMAN.slapRadius * SCALE, 0xff445e, 0.65);
  alert.renderOrder = 1;
  fill.renderOrder = 2;
  outline.renderOrder = 3;
  root.add(bed, actor.body, alert, outline, fill);
  return { ...actor, alert, outline, fill };
}

export class ThreeRenderer {
  private readonly renderer: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly walls = buildRoom(this.scene);
  private readonly rig = new CameraRig();
  private facing = 0;
  private lastCameraTime = 0;
  private readonly actors = new T.Group();
  private readonly mosquito = buildMosquito();
  private readonly mosquitoShadow = floorDisc(0.11, 0x0b1020, 0.84);
  private readonly mosquitoMarker = floorDisc(0.17, 0xa8ffd9, 0.77, true);
  private readonly helicopter = buildHelicopter();
  private readonly hud: CombatHud;
  private residents: ReturnType<typeof createResident>[] = [];
  private readonly impacts: { ring: ReturnType<typeof floorDisc>; at: number }[] = [];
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
    return this.rig.cycle();
  }

  reset(world: GameWorldState): void {
    this.rig.reset();
    this.lastCameraTime = 0;
    const spawn = world.mosquito.position;
    const nearest = world.humans.reduce((best, human) =>
      distance(spawn, human.position) < distance(spawn, best.position) ? human : best);
    this.facing = Math.atan2(nearest.position.x - spawn.x, nearest.position.y - spawn.y);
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
    const ring = floorDisc(action.target.radius * SCALE, action.hit ? 0xffcfb0 : 0xef5267, 0.82, true);
    place(ring, action.target.center, FLOOR_MARK + 0.004);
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
      place(body, pickup, 0.89 + 6.2 * (1 - ease(t / 1.43)) + 10 * ascend);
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
    if (speed > 1) this.facing = Math.atan2(velocity.x, velocity.y);
    place(mosquitoBody, mosquito, 1.04 + Math.sin(time * 13) * 0.032);
    const delta = Math.min(0.1, time - this.lastCameraTime);
    this.lastCameraTime = time;
    this.rig.update(mosquitoBody.position, this.facing, delta, helicopter.visible ? helicopter.position : undefined);
    const camera = this.rig.camera;
    this.walls.northWall.visible = camera.position.z >= -3.01;
    this.walls.westWall.visible = camera.position.x >= -4.01;
    const insideView = this.rig.mode !== 'CLOSE_TOP_DOWN' && !helicopter.visible;
    this.walls.southWall.visible = insideView && camera.position.z <= 3.01;
    this.walls.eastWall.visible = insideView && camera.position.x <= 4.01;
    let biteReady = false;
    world.humans.forEach((human, index) => {
      const resident = this.residents[index];
      const { body, head, arms, legs, alert, outline, fill } = resident;
      const escaped = human.phase === 'RAGE_QUIT';
      const chasing = human.phase === 'CHASING';
      const standing = chasing || distance(human.position, human.bedPosition) > 7 || escaped;
      body.visible = !escaped || (helicopter.visible && board < 1);
      body.rotation.x = standing ? 0 : -Math.PI / 2;
      body.rotation.y = chasing ? Math.atan2(mosquito.x - human.position.x, mosquito.y - human.position.y) : 0;
      place(body, human.position, standing ? 0.02 : 0.53);
      const stride = chasing ? Math.sin(time * 18) * 0.53 : 0;
      arms.forEach((arm, i) => { arm.rotation.x = chasing ? -0.75 + stride * (i ? 1 : -1) : 0; });
      legs.forEach((leg, i) => { leg.rotation.x = stride * (i ? -1 : 1); });
      head.material.color.setHex(chasing ? 0xff806b : 0xe6ac83);
      if (escaped && helicopter.visible) {
        body.position.lerp(helicopter.position, board);
        body.position.y += Math.sin(board * Math.PI) * 0.8;
      }
      alert.visible = !escaped;
      place(alert, human.position, FLOOR_MARK);
      const separation = distance(human.position, mosquito);
      alert.material.color.setHex(chasing ? 0xff7b70 : separation <= HEARING.maxDistance ? 0xedbb86 : 0xb3b9d2);
      outline.visible = fill.visible = !!human.windUp && world.status === 'PLAYING';
      if (human.windUp && outline.visible) {
        const center = getSlapCenter(human.position, human.windUp);
        place(outline, center, FLOOR_MARK);
        place(fill, center, FLOOR_MARK);
        const progress = human.windUp.progress;
        fill.scale.set(progress, 1, progress);
      }
      const anchor = body.position.clone();
      if (!standing) anchor.z -= 0.72;
      this.hud.project(human, anchor, camera, standing ? 1.24 : 0.28, !escaped);
      biteReady ||= !escaped && separation <= HUMAN.biteRadius;
    });

    const alive = world.status !== 'GAME_OVER';
    this.mosquitoShadow.visible = this.mosquitoMarker.visible = alive;
    mosquitoBody.visible = alive && (helicopter.visible || this.rig.mode !== 'FIRST_PERSON');
    mosquitoBody.rotation.y = this.facing;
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
    this.hud.draw(world, probabilities, biteReady && world.biteCooldownRemaining <= 0 && world.status === 'PLAYING');
    this.renderer.render(this.scene, camera);
  }
}
