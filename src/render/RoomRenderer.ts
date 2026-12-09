import { HEARING, HUMAN, ROOM } from '../config/constants';
import type { HumanState } from '../core/HumanAI';
import { distance } from '../core/MosquitoPhysics';
import type { Vector2 } from '../core/MosquitoPhysics';

export function rounded(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

export function oval(
  ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string, angle = 0,
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
  ctx.fill();
}

export function drawRoom(ctx: CanvasRenderingContext2D): void {
  const { width, height } = ROOM;
  ctx.fillStyle = '#201b22';
  ctx.fillRect(0, 0, width, height);
  const planks = ['#2a2227', '#2e2428', '#2c242a', '#32272c'];
  for (let row = 0; row < 19; row++) {
    for (let col = -1; col < 7; col++) {
      const x = col * 151 + (row % 3) * 47;
      ctx.fillStyle = planks[(row * 3 + col + 4) % planks.length];
      ctx.fillRect(x, row * 34, 149, 32);
      ctx.fillStyle = '#ffffff06';
      ctx.fillRect(x + 7, row * 34 + 4, 128, 1);
    }
  }
  const light = ctx.createRadialGradient(95, 109, 12, 95, 109, 450);
  light.addColorStop(0, '#dca87547');
  light.addColorStop(1, '#dca87500');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);

  rounded(ctx, 20, 22, 128, 75, 8, '#1a1721');
  rounded(ctx, 26, 28, 116, 62, 4, '#283345');
  oval(ctx, 58, 52, 12, 12, '#f2dca1');
  oval(ctx, 64, 49, 11, 11, '#283345');
  for (const [x, y] of [[35, 38], [85, 44], [116, 38], [102, 70], [132, 59]]) {
    oval(ctx, x, y, 1.2, 1.2, '#b7cbd5');
  }
  ctx.fillStyle = '#1a1721';
  ctx.fillRect(81, 28, 5, 62);
  ctx.fillRect(26, 73, 116, 4);

  rounded(ctx, 36, 131, 62, 57, 8, '#49322a');
  oval(ctx, 65, 151, 16, 14, '#f1bb78');
  oval(ctx, 65, 151, 11, 10, '#fbd49c');
  rounded(ctx, 24, 470, 81, 98, 9, '#221b22');
  for (let i = 0; i < 3; i++) rounded(ctx, 30, 478 + i * 27, 69, 21, 4, '#4b3836');
  rounded(ctx, 668, 480, 102, 82, 9, '#604137');
  rounded(ctx, 676, 488, 86, 66, 5, '#785247');
  for (let i = 0; i < 5; i++) rounded(ctx, 686 + i * 13, 499, 7, 24 + (i % 2) * 8, 2, planks[i % 4]);

  rounded(ctx, 140, 453, 507, 66, 28, '#483039');
  ctx.strokeStyle = '#b2776a36';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(149, 460, 489, 52, 22);
  ctx.stroke();
  for (let x = 173; x < 627; x += 28) {
    ctx.save();
    ctx.translate(x, 485);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#b2776a50';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }
  ctx.strokeStyle = '#110f17';
  ctx.lineWidth = 13;
  ctx.strokeRect(0, 0, width, height);
  ctx.strokeStyle = '#7e565035';
  ctx.lineWidth = 1;
  ctx.strokeRect(9, 9, width - 18, height - 18);
}

export function drawPerson(ctx: CanvasRenderingContext2D, x: number, y: number, anger: number): void {
  const skin = anger > 0.8 ? '#f6a085' : '#dfb294';
  oval(ctx, x - 12, y + 1, 9, 23, '#c87969', 0.2);
  oval(ctx, x + 12, y + 1, 9, 23, '#c87969', -0.2);
  rounded(ctx, x - 17, y - 13, 34, 36, 10, '#a96878');
  oval(ctx, x - 30, y, 7, 13, skin, -0.26);
  oval(ctx, x + 30, y, 7, 13, skin, 0.26);
  oval(ctx, x - 8, y + 27, 7, 15, '#748a9e');
  oval(ctx, x + 8, y + 27, 7, 15, '#748a9e');
  oval(ctx, x, y - 24, 15, 16, '#6d4a46');
  oval(ctx, x, y - 21, 13, 12, skin);
  ctx.strokeStyle = '#553941';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const eye of [-1, 1]) {
    ctx.moveTo(x + eye * 7 - 2, y - 22 - anger * eye * 2);
    ctx.lineTo(x + eye * 7 + 2, y - 22 + anger * eye * 2);
  }
  ctx.stroke();
}

export function drawBed(
  ctx: CanvasRenderingContext2D, human: HumanState, blanketLift: number,
): void {
  const { x, y } = human.bedPosition;
  const inBed = human.phase !== 'CHASING' && human.phase !== 'RAGE_QUIT';
  rounded(ctx, x - 66, y - 71, 142, 160, 23, '#0b0c1470');
  rounded(ctx, x - 69, y - 78, 138, 160, 17, '#684841');
  rounded(ctx, x - 62, y - 66, 124, 141, 12, '#b39b92');
  rounded(ctx, x - 54, y - 58, 108, 45, 12, '#c4b5ae');
  rounded(ctx, x - 48, y - 54, 96, 37, 10, '#dfcec2');
  const lift = Math.sin(Math.PI * blanketLift) * 62;
  if (blanketLift < 1) {
    ctx.save();
    ctx.translate(x + lift * 0.7, y + lift);
    ctx.rotate(lift / 110);
    rounded(ctx, -54, inBed ? 12 : 19, 108, 53, 9, '#525e74');
    rounded(ctx, -54, inBed ? 12 : 19, 108, 7, 4, '#8193a6');
    for (let i = -38; i < 45; i += 14) rounded(ctx, i, 27, 2, 33, 1, '#a3b6bf38');
    ctx.restore();
  }
}

export function drawHuman(
  ctx: CanvasRenderingContext2D, human: HumanState, mosquito: Vector2, time: number, turn: number,
): void {
  if (human.phase === 'RAGE_QUIT') return;
  const { x, y } = human.position;
  const separation = distance(human.position, mosquito);
  const alerted = separation <= HUMAN.slapReachRadius;
  const chasing = human.phase === 'CHASING';
  ctx.setLineDash([3, 6]);
  ctx.strokeStyle = chasing ? '#ff997fa6' : alerted ? '#f2ba88aa' : '#b9c9dc55';
  ctx.lineWidth = chasing ? 2 : 1;
  ctx.beginPath();
  ctx.arc(x, y, HEARING.maxDistance, 0, Math.PI * 2);
  ctx.moveTo(x - HEARING.maxDistance, y);
  ctx.lineTo(x + HEARING.maxDistance, y);
  ctx.moveTo(x, y - HEARING.maxDistance);
  ctx.lineTo(x, y + HEARING.maxDistance);
  ctx.stroke();
  ctx.setLineDash([]);
  if (chasing) oval(ctx, x, y + 11, 39 + Math.sin(time * 12) * 5, 32, '#fc635a35');
  const stride = chasing ? Math.sin(time * 25) * 5 : Math.sin(time * 27) * turn * 4;
  drawPerson(ctx, x + stride, y, human.rage / HUMAN.maxRage);
  if (separation <= HUMAN.biteRadius) {
    ctx.strokeStyle = '#ffe0a9';
    ctx.beginPath();
    ctx.arc(x, y, HUMAN.biteRadius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = chasing ? '#ff907d' : alerted ? '#ffc899' : '#e5ccac';
  ctx.font = '700 15px system-ui';
  const cue = chasing ? '追擊 !' : separation <= HUMAN.biteRadius ? 'E · 叮咬' : alerted ? '!' : 'z z';
  ctx.fillText(cue, x + 18, y - 36 + Math.sin(time * 5) * 3);
}
