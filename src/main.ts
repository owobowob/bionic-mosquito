import { HEARING, HUMAN, ROOM, WORLD } from './config/constants';
import { SoundEngine } from './audio/SoundEngine';
import { createGameWorld, stepGameWorld } from './core/GameWorld';
import type { GameWorldInput } from './core/GameWorld';
import { getPartPosition } from './core/HumanAI';
import { distance } from './core/MosquitoPhysics';
import { CanvasRenderer, VICTORY_SECONDS } from './render/CanvasRenderer';
import { parts } from './render/RoomRenderer';
import './style.css';

function element<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing element: ' + id);
  return node as T;
}

const canvas = element<HTMLCanvasElement>('room');
const overlay = element('overlay');
const overlayTitle = element('overlay-title');
const overlayCopy = element('overlay-copy');
const overlayButton = element<HTMLButtonElement>('overlay-button');
const levelLabel = element('level');
const renderer = new CanvasRenderer(canvas);
const sound = new SoundEngine();
const keys = new Set<string>();
const controls = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
  'Space', 'KeyR', 'KeyE',
]);

const spawn = { x: ROOM.width / 2, y: ROOM.height / 2 - HEARING.maxDistance - 22 };
const tappedKeys = new Set<string>();
let world = createGameWorld({ mosquitoPosition: spawn });
let started = false;
let dashQueued = false;
let biteQueued = false;
let carry = 0;
let lastFrame: number | undefined;
let time = 0;

function unlockAudio(): void {
  void sound.unlock().catch(() => {
    // The next user gesture can retry a suspended or unavailable context.
  });
}

function showOverlay(title: string, copy: string, button: string): void {
  overlayTitle.textContent = title;
  overlayCopy.textContent = copy;
  overlayButton.textContent = button;
  overlay.hidden = false;
}

function start(level: number): void {
  started = true;
  world = createGameWorld({ level, mosquitoPosition: spawn });
  renderer.reset();
  keys.clear();
  tappedKeys.clear();
  carry = 0;
  dashQueued = false;
  biteQueued = false;
  overlay.hidden = true;
  levelLabel.textContent = '第 ' + level + ' 關 · ' + world.humans.length + ' 名睡眠者';
  canvas.focus({ preventScroll: true });
}

function activateOverlay(): void {
  unlockAudio();
  const nextLevel = world.status === 'VICTORY_HELICOPTER' && world.level < WORLD.humanCountByLevel.length
    ? world.level + 1 : world.level;
  start(nextLevel);
}

overlay.addEventListener('click', activateOverlay);
canvas.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', (event) => {
  unlockAudio();
  if (!controls.has(event.code)) return;
  if (event.code === 'Space' && !overlay.hidden && document.activeElement === overlayButton) return;
  event.preventDefault();
  if (event.code === 'KeyR') {
    if (!event.repeat) start(world.level);
    return;
  }
  if (!started) start(world.level);
  if (world.status !== 'PLAYING' || event.repeat) return;
  keys.add(event.code);
  tappedKeys.add(event.code);
  if (event.code === 'Space') dashQueued = true;
  if (event.code === 'KeyE') biteQueued = true;
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => {
  keys.clear();
  tappedKeys.clear();
  dashQueued = false;
  biteQueued = false;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sound.update(0, time, 0);
});

function pressed(primary: string, alternate: string): number {
  return Number(keys.has(primary) || keys.has(alternate) || tappedKeys.has(primary) || tappedKeys.has(alternate));
}

function nearestHarassment(): GameWorldInput['harassment'] {
  let best: GameWorldInput['harassment'];
  let closest = Infinity;
  for (const human of world.humans) {
    if (human.phase === 'RAGE_QUIT') continue;
    for (const part of parts) {
      const separation = distance(world.mosquito.position, getPartPosition(human, part));
      if (separation >= closest || separation > HUMAN.harassmentRadius) continue;
      closest = separation;
      best = { humanId: human.id, part, bite: separation <= HUMAN.biteRadius };
    }
  }
  return best;
}

function update(): void {
  const input: GameWorldInput = {
    moveDirection: {
      x: pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'),
      y: pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp'),
    },
    dashPressed: dashQueued || keys.has('Space'),
    harassment: biteQueued ? nearestHarassment() : undefined,
  };
  dashQueued = false;
  biteQueued = false;
  tappedKeys.clear();
  world = stepGameWorld(world, input, WORLD.maxStepSeconds);
  for (const action of world.actions) {
    renderer.effect(action, world, time);
    if (action.type === 'SLAP') sound.slap(action.hit);
  }
  if (world.status === 'GAME_OVER') {
    showOverlay('訊號中斷', '機體耐久耗盡。換個部位干擾，或用衝刺離開警告區。', '重新開始');
  }
  if (world.status === 'VICTORY_HELICOPTER' && world.animationTimer >= VICTORY_SECONDS) {
    const hasNext = world.level < WORLD.humanCountByLevel.length;
    showOverlay('逼瘋成功！', hasNext ? '直升機已撤離。下一關會增加睡眠者。' : '已完成所有關卡。',
      hasNext ? '點擊進入下一關' : '重玩本關');
  }
  if (!overlay.hidden) overlayButton.focus({ preventScroll: true });
}

function frame(now: number): void {
  const delta = lastFrame === undefined ? 0 : Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  time += delta;
  if (started && overlay.hidden) {
    carry += delta;
    while (carry >= WORLD.maxStepSeconds && overlay.hidden) {
      update();
      carry -= WORLD.maxStepSeconds;
    }
  }

  const rotor = world.status === 'VICTORY_HELICOPTER' && overlay.hidden
    ? Math.min(1, world.animationTimer * 2, Math.max(0, (4.55 - world.animationTimer) * 1.4)) : 0;
  const audible = !document.hidden && overlay.hidden;
  sound.update(audible && started && world.status === 'PLAYING' ? world.buzzVolume : 0,
    time, audible ? rotor : 0);
  renderer.draw(world, time);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
