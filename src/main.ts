import { getLevel, HEARING, INITIAL_MOSQUITO_Z, ROOM, WORLD } from './config/constants';
import { SoundEngine } from './audio/SoundEngine';
import { createGameWorld, stepGameWorld } from './core/GameWorld';
import { FLIGHT_KEYS, FlightKeyboard } from './input/FlightKeyboard';
import { PointerLook } from './input/PointerLook';
import { readScoreRecords, recordVictory } from './ScoreRecords';
import type { ScoreRecords } from './ScoreRecords';
import { CAMERA_LABELS } from './render/CameraModes';
import type { ThreeRenderer } from './render/ThreeRenderer';
import { readSettings, saveSettings } from './ui/GameSettings';
import { MenuOverlay } from './ui/MenuOverlay';
import { nextScreen } from './ui/ScreenState';
import type { Screen, ScreenEvent } from './ui/ScreenState';
import './style.css';

function element<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error('Missing element: ' + id);
  return node as T;
}

function localStorageOrUndefined(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

const canvas = element<HTMLCanvasElement>('room');
const pauseButton = element<HTMLButtonElement>('pause');
const levelLabel = element('level');
const battle = element('battle');
const combatHud = element('combat-hud');
const combatScore = element('combat-score');
const cameraButton = element<HTMLButtonElement>('camera-mode');
const cameraLabel = element('camera-label');
const crosshair = element('crosshair');
let renderer: ThreeRenderer | undefined;
let starting = false;
const sound = new SoundEngine();
const storage = localStorageOrUndefined();
const records = new Map<number, ScoreRecords>();
let settings = readSettings(storage);
sound.setMasterVolume(settings.masterVolume);

const keyboard = new FlightKeyboard();
const spawn = { x: ROOM.width / 2, y: ROOM.height / 2 - HEARING.maxDistance - 22, z: INITIAL_MOSQUITO_Z };
let world = createGameWorld({ mosquitoPosition: spawn });
let screen: Screen = 'LOBBY';
let carry = 0;
let lastFrame: number | undefined;
let time = 0;
const pointer = new PointerLook(canvas, element('pointer-hint'), {
  active: () => screen === 'PLAYING' && world.status === 'PLAYING' && !!renderer,
  move: (dx, dy) => renderer?.moveLook(dx, dy),
  point: (x, y) => { if (renderer?.cameraMode === 'CLOSE_TOP_DOWN') renderer.pointAt(x, y); },
  clearAim: () => renderer?.clearAim(),
  zoom: (pixels) => renderer?.zoomBy(pixels),
  pause: () => navigate('PAUSE'),
});

const menu = new MenuOverlay(element('overlay'), {
  navigate,
  start: (level) => { void start(level); },
  records: recordsFor,
  settings: () => settings,
  changeSettings(next) {
    settings = next;
    sound.setMasterVolume(next.masterVolume);
    saveSettings(next, storage);
  },
});

function recordsFor(level: number): ScoreRecords {
  return records.get(level) ?? readScoreRecords(level, storage);
}

function unlockAudio(): void {
  void sound.unlock().catch(() => {
    // A later user gesture can retry the context.
  });
}

function renderScreen(): void {
  const playing = screen === 'PLAYING';
  battle.hidden = !playing;
  canvas.inert = !playing;
  pauseButton.hidden = !playing;
  levelLabel.textContent = 'Level ' + world.level + ' · ' + getLevel(world.level).name;
  menu.show(screen, world);
  pointer.refresh();
  updateCrosshair();
  if (playing) canvas.focus({ preventScroll: true });
}

function navigate(event: ScreenEvent): void {
  const next = nextScreen(screen, event);
  if (next === screen) return;
  screen = next;
  keyboard.clear();
  carry = 0;
  if (screen !== 'PLAYING') {
    pointer.release();
    sound.update(0, time, 0);
  }
  renderScreen();
}

async function start(level: number): Promise<void> {
  if (starting) return;
  const restart = screen === 'PLAYING';
  if (!restart && nextScreen(screen, 'START') !== 'PLAYING') return;
  unlockAudio();
  if (!renderer) {
    const origin = screen;
    starting = true;
    try {
      const { ThreeRenderer } = await import('./render/ThreeRenderer');
      if (screen !== origin) return;
      renderer = new ThreeRenderer(canvas, combatHud, combatScore);
    } catch (error) {
      console.error('Failed to initialize Three.js', error);
      menu.showError('無法啟動 3D 畫面。請重新整理，並確認瀏覽器支援 WebGL 2。');
      return;
    } finally {
      starting = false;
    }
  }
  world = createGameWorld({ level, mosquitoPosition: spawn, randomSeed: Math.random() * 2 ** 32 });
  renderer.reset(world);
  keyboard.clear();
  carry = 0;
  time = 0;
  if (restart) renderScreen();
  else navigate('START');
}

function updateCrosshair(): void {
  crosshair.hidden = screen !== 'PLAYING' || world.status !== 'PLAYING' || renderer?.cameraMode !== 'FIRST_PERSON';
}

function cycleCamera(): void {
  if (!renderer || screen !== 'PLAYING') return;
  const mode = renderer.cycleCamera();
  pointer.refresh();
  updateCrosshair();
  const label = CAMERA_LABELS[mode];
  cameraLabel.textContent = label;
  cameraButton.setAttribute('aria-label', '切換視角，目前為' + label);
  canvas.focus({ preventScroll: true });
}

cameraButton.addEventListener('click', cycleCamera);
pauseButton.addEventListener('click', () => navigate('PAUSE'));
canvas.addEventListener('pointerdown', unlockAudio);
window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && !event.repeat) {
    if (menu.closeSettings()) return;
    if (screen === 'PLAYING') navigate('PAUSE');
    else if (screen === 'PAUSED') navigate('RESUME');
    return;
  }
  if (screen !== 'PLAYING' || !FLIGHT_KEYS.has(event.code)) return;
  if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return;
  event.preventDefault();
  if (event.repeat) return;
  if (event.code === 'KeyV') {
    cycleCamera();
    return;
  }
  unlockAudio();
  if (event.code === 'KeyR') {
    void start(world.level);
    return;
  }
  if (world.status !== 'PLAYING') return;
  keyboard.press(event.code);
});
window.addEventListener('keyup', (event) => keyboard.release(event.code));
window.addEventListener('blur', () => keyboard.clear());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    keyboard.clear();
    sound.update(0, time, 0);
  }
  lastFrame = undefined;
  carry = 0;
});

function update(): void {
  const input = keyboard.consume(renderer?.movementYaw() ?? 0);
  const previousScore = world.score;
  world = stepGameWorld(world, input, WORLD.maxStepSeconds);
  if (previousScore === null && world.score !== null) {
    pointer.release();
    updateCrosshair();
    records.set(world.level, recordVictory(world.level, recordsFor(world.level), {
      elapsedTime: world.elapsedTime, score: world.score, successfulBites: world.successfulBites,
    }, storage));
  }
  for (const action of world.actions) {
    renderer?.effect(action, time);
    if (action.type === 'SLAP') sound.slap(action.hit);
  }
  if (world.status === 'GAME_OVER') navigate('LOSE');
  if (world.status === 'VICTORY_HELICOPTER' && world.animationTimer >= WORLD.victorySeconds) navigate('WIN');
}

function frame(now: number): void {
  const delta = lastFrame === undefined ? 0 : Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;
  const active = screen === 'PLAYING' && !document.hidden;
  if (active) {
    carry += delta;
    while (carry >= WORLD.maxStepSeconds && screen === 'PLAYING') {
      carry -= WORLD.maxStepSeconds;
      time += WORLD.maxStepSeconds;
      update();
    }
  }
  const audible = screen === 'PLAYING' && !document.hidden;
  const rotor = audible && world.status === 'VICTORY_HELICOPTER'
    ? Math.min(1, world.animationTimer * 2, Math.max(0, (4.55 - world.animationTimer) * 1.4)) : 0;
  sound.update(audible && world.status === 'PLAYING' ? world.buzzVolume : 0, time, rotor);
  if (screen === 'PLAYING' && !document.hidden) renderer?.draw(world, time, settings.showSlapProbabilities);
  requestAnimationFrame(frame);
}

renderScreen();
requestAnimationFrame(frame);
