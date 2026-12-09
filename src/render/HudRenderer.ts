import { DASH, HUMAN, WORLD } from '../config/constants';
import type { GameWorldState } from '../core/GameWorld';
import { getThreatProbabilities, QUADRANTS } from '../core/HumanAI';
import type { ScoreRecords } from '../ScoreRecords';
import { rounded } from './RoomRenderer';

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, color: string, size = 11): void {
  ctx.fillStyle = color;
  ctx.font = '600 ' + size + 'px system-ui';
  ctx.fillText(value, x, y);
}

function meter(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, value: number, color: string): void {
  rounded(ctx, x, y, width, 4, 2, '#b3cee22a');
  if (value > 0) rounded(ctx, x, y, width * value, 4, 2, color);
}

export function drawHud(ctx: CanvasRenderingContext2D, world: GameWorldState, records: ScoreRecords): void {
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
    QUADRANTS.forEach((quadrant, i) => {
      const bx = x + 15 + (i % 2) * 112;
      const by = y + 35 + Math.floor(i / 2) * 20;
      text(ctx, quadrant, bx, by, '#c5d9e1', 8);
      ctx.textAlign = 'right';
      text(ctx, (probabilities[quadrant] * 100).toFixed(1) + '%', bx + 102, by, '#e7f0ec', 9);
      ctx.textAlign = 'start';
      meter(ctx, bx, by + 4, 102, probabilities[quadrant], '#8fd9cd');
    });
  });

  rounded(ctx, 19, 512, 208, 67, 9, '#111823ed');
  text(ctx, 'HP', 30, 531, '#cedce6', 12);
  text(ctx, world.hp + ' / ' + WORLD.maxHp, 151, 531, '#ffd6ba');
  meter(ctx, 30, 539, 185, world.hp / WORLD.maxHp, world.hp <= 40 ? '#ff786f' : '#f2a083');
  const ready = world.mosquito.dashRemaining > 0 ? 0 :
    1 - world.mosquito.dashCooldownRemaining / DASH.cooldown;
  text(ctx, '衝刺充能', 30, 565, '#cedce6');
  meter(ctx, 95, 560, 120, ready, '#8fe9d4');

  rounded(ctx, 536, 522, 245, 57, 9, '#111823ed');
  text(ctx, '本局 ' + world.elapsedTime.toFixed(1) + ' 秒 · 叮咬 ' + world.successfulBites
    + (world.score === null ? '' : ' · ' + world.score + ' 分'), 548, 543, '#f2ded1');
  const bestTime = records.bestTime === null ? '—' : records.bestTime.toFixed(2) + ' 秒';
  text(ctx, '最快 ' + bestTime + '  /  最高 ' + (records.highScore ?? '—'), 548, 564, '#a7c4d2');
}
