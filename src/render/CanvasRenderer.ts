import { HUMAN, ROOM } from '../config/constants';
import type { GameWorldState, WorldAction } from '../core/GameWorld';
import { getPartPosition } from '../core/HumanAI';
import { clamp } from '../core/MosquitoPhysics';
import type { Vector2 } from '../core/MosquitoPhysics';
import { drawHud } from './HudRenderer';
import { drawBed, drawPerson, drawRoom, oval, rounded } from './RoomRenderer';

export const VICTORY_SECONDS = 4.9;

function smooth(value: number): number {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function drawMosquito(ctx: CanvasRenderingContext2D, world: GameWorldState, time: number): void {
  const { position, velocity, dashRemaining } = world.mosquito;
  const angle = Math.hypot(velocity.x, velocity.y) > 3 ? Math.atan2(velocity.y, velocity.x) : -Math.PI / 2;
  oval(ctx, position.x + 4, position.y + 8, 12, 7, '#070d18a0');
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.rotate(angle);
  if (dashRemaining > 0) {
    for (let i = 0; i < 4; i++) oval(ctx, -17 - i * 8, 0, 10 - i, 2.4, '#9ef4d9' + ['b0','70','40','20'][i]);
  }
  const flap = 0.57 + 0.28 * Math.sin(time * 105);
  for (const sign of [-1, 1]) {
    oval(ctx, -4, sign * (6 + flap * 5), 13, 3.4, '#9edbec95', -sign * flap);
    oval(ctx, -5, sign * (6 + flap * 5), 8, 1, '#e0fbffb0', -sign * flap);
    ctx.strokeStyle = '#a6d8d5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, sign * 3);
    ctx.lineTo(-9, sign * 8);
    ctx.lineTo(-14, sign * 9);
    ctx.stroke();
  }
  oval(ctx, -3, 0, 11, 4.7, '#12333a');
  oval(ctx, 0, 0, 8.5, 4.5, '#38ac9f');
  oval(ctx, 7, 0, 5, 4.4, '#94ffe0');
  ctx.strokeStyle = '#d1ffec';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(19, 0);
  ctx.stroke();
  ctx.restore();
}

function drawSlap(ctx: CanvasRenderingContext2D, position: Vector2, age: number, hit: boolean): void {
  const fade = Math.max(0, 1 - age / 0.42);
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.globalAlpha = fade;
  ctx.strokeStyle = hit ? '#ff9a8f' : '#f87268';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, HUMAN.slapRadius + age * 32, 0, Math.PI * 2);
  ctx.stroke();
  oval(ctx, 0, 3, 9, 11, '#f9857b', -0.35);
  for (let i = 0; i < 4; i++) oval(ctx, -7 + 5 * i, -8 - Math.sin(i) * 4, 2.5, 7, '#f9857b', 0.2 * i - 0.42);
  oval(ctx, -9, 4, 3, 7, '#f9857b', -0.85);
  ctx.restore();
}

function drawHelicopter(ctx: CanvasRenderingContext2D, world: GameWorldState, time: number): void {
  const passengers = world.humans.filter((human) => human.phase === 'RAGE_QUIT');
  if (!passengers.length) return;
  const t = world.animationTimer;
  const land = smooth((t - 0.22) / 1.35);
  const board = smooth((t - 1.22) / 0.85);
  const depart = smooth((t - 2.13) / 2.15);
  const pickupX = passengers.reduce((sum, human) => sum + human.position.x, 0) / passengers.length;
  const pickupY = passengers.reduce((sum, human) => sum + human.position.y, 0) / passengers.length - 19;
  const x = pickupX - (1 - land) * 70 + depart * (ROOM.width + 110 - pickupX);
  const y = pickupY - (1 - land) * (pickupY + 90) - depart * (pickupY + 100);
  if (board < 1) {
    for (const human of passengers) {
      const jump = Math.sin(Math.PI * smooth(t / 0.83)) * 54 + Math.sin(Math.PI * board) * 30;
      drawPerson(ctx, human.position.x + (x - human.position.x) * board,
        human.position.y + (y - human.position.y) * board - jump, 1);
    }
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-depart * 0.22);
  oval(ctx, 0, 20 + depart * 45, 45, 8, '#070b155a');
  ctx.strokeStyle = '#eee1b4';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-27, 18);
  ctx.lineTo(31, 18);
  ctx.moveTo(-14, 10);
  ctx.lineTo(-14, 18);
  ctx.moveTo(19, 10);
  ctx.lineTo(19, 18);
  ctx.stroke();
  rounded(ctx, -58, -6, 49, 8, 4, '#d78e4c');
  oval(ctx, -56, -7, 6, 10, '#edb963');
  oval(ctx, 0, 0, 32, 17, '#efab5e');
  oval(ctx, 12, -4, 17, 11, '#233b50');
  if (board === 1) {
    for (let i = 0; i < passengers.length; i++) oval(ctx, 7 + i * 10, -4, 4, 5, '#f5ad90');
  }
  rounded(ctx, -5, -28, 5, 16, 2, '#f4c983');
  oval(ctx, -2, -27, 48, 3.7, '#b5e1e67c');
  const blade = 4 + Math.abs(Math.sin(time * 71)) * 45;
  oval(ctx, -2, -27, blade, 1.5, '#e4fdffbf');
  ctx.restore();
}

export class CanvasRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private slaps: { position: Vector2; at: number; hit: boolean }[] = [];
  private readonly turns = new Map<string, number>();
  private shakeAt = -Infinity;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D is unavailable');
    this.ctx = context;
  }

  reset(): void {
    this.slaps = [];
    this.turns.clear();
    this.shakeAt = -Infinity;
  }

  effect(action: WorldAction, world: GameWorldState, time: number): void {
    if (action.type === 'TURN') {
      this.turns.set(action.humanId, time);
      return;
    }
    const human = world.humans.find((candidate) => candidate.id === action.humanId);
    if (!human) return;
    this.slaps.push({ position: getPartPosition(human, action.part), at: time, hit: action.hit });
    if (action.hit) this.shakeAt = time;
  }

  draw(world: GameWorldState, time: number): void {
    const { ctx, canvas } = this;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const box = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(box.width * ratio));
    const height = Math.max(1, Math.round(box.height * ratio));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    ctx.setTransform(width / ROOM.width, 0, 0, height / ROOM.height, 0, 0);
    ctx.fillStyle = '#19161e';
    ctx.fillRect(0, 0, ROOM.width, ROOM.height);

    const shake = Math.max(0, 1 - (time - this.shakeAt) / 0.24) * 5;
    ctx.save();
    ctx.translate(Math.sin(time * 119) * shake, Math.cos(time * 102) * shake * 0.6);
    drawRoom(ctx);
    for (const human of world.humans) {
      const turn = Math.max(0, 1 - (time - (this.turns.get(human.id) ?? -Infinity)) / 0.32);
      const lift = human.phase === 'RAGE_QUIT' ? smooth(world.animationTimer / 0.8) : 0;
      drawBed(ctx, human, world.mosquito.position, time, turn, human.phase !== 'RAGE_QUIT', lift);
    }
    this.slaps = this.slaps.filter(({ at }) => time - at < 0.42);
    this.slaps.forEach(({ position, at, hit }) => drawSlap(ctx, position, time - at, hit));
    if (world.status !== 'GAME_OVER') drawMosquito(ctx, world, time);
    if (world.status === 'VICTORY_HELICOPTER') drawHelicopter(ctx, world, time);
    ctx.restore();
    drawHud(ctx, world);
  }
}
