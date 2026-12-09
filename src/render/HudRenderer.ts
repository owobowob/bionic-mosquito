import { DASH, HUMAN, WORLD } from '../config/constants';
import type { GameWorldState } from '../core/GameWorld';
import { getThreatProbabilities } from '../core/HumanAI';
import { parts, rounded } from './RoomRenderer';

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, color: string, size = 11): void {
  ctx.fillStyle = color;
  ctx.font = '600 ' + size + 'px system-ui';
  ctx.fillText(value, x, y);
}

function meter(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, value: number, color: string): void {
  rounded(ctx, x, y, width, 3, 1.5, '#b3cee22a');
  if (value > 0) rounded(ctx, x, y, width * value, 3, 1.5, color);
}

export function drawHud(ctx: CanvasRenderingContext2D, world: GameWorldState): void {
  const x = 536;
  rounded(ctx, x, 19, 245, 45 + world.humans.length * 79, 12, '#111823ed');
  ctx.strokeStyle = '#a0c7d94a';
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, 'AI 貝氏預判監控', x + 13, 40, '#d8edf0', 14);
  text(ctx, 'THREAT MONITOR', x + 13, 54, '#8eb2bf', 9);

  world.humans.forEach((human, index) => {
    const y = 66 + index * 79;
    const probabilities = getThreatProbabilities(human);
    const rage = human.rage / HUMAN.maxRage;
    rounded(ctx, x + 8, y, 229, 72, 7, '#263243aa');
    text(ctx, '人類 ' + (index + 1), x + 15, y + 13, '#e2ded8', 10);
    text(ctx, human.phase, x + 67, y + 13, rage > 0.6 ? '#ff9c91' : '#a7c4d2', 9);
    text(ctx, Math.round(human.rage) + '%', x + 202, y + 13, '#ffb29c', 9);
    meter(ctx, x + 15, y + 19, 215, rage, '#fa8e80');
    parts.forEach((part, i) => {
      const bx = x + 15 + (i % 2) * 112;
      const by = y + 35 + Math.floor(i / 2) * 20;
      text(ctx, part, bx, by, '#c5d9e1', 9);
      text(ctx, (probabilities[part] * 100).toFixed(1) + '%', bx + 72, by, '#e7f0ec', 9);
      meter(ctx, bx, by + 4, 102, probabilities[part], '#8fd9cd');
    });
  });

  rounded(ctx, 19, 527, 177, 52, 9, '#111823ed');
  text(ctx, '機體耐久', 30, 545, '#cedce6');
  for (let i = 0; i < WORLD.mosquitoHealth; i++) {
    rounded(ctx, 94 + i * 27, 537, 20, 8, 2, i < world.mosquitoHealth ? '#f2a083' : '#503941');
  }
  const ready = world.mosquito.dashRemaining > 0 ? 0 :
    1 - world.mosquito.dashCooldownRemaining / DASH.cooldown;
  text(ctx, '衝刺充能', 30, 566, '#cedce6');
  meter(ctx, 94, 561, 74, ready, '#8fe9d4');
}
