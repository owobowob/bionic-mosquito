import * as T from 'three';
import { DASH, FIRST_PERSON_SCORE_MULTIPLIER, HUMAN, WORLD } from '../config/constants';
import type { GameWorldState } from '../core/GameWorld';
import { getThreatProbabilities, QUADRANTS } from '../core/HumanAI';
import type { HumanState } from '../core/HumanAI';

const biteLabels = { HEAD: '頭部', LEFT_HAND: '左臂', RIGHT_HAND: '右臂', LEFT_FOOT: '左腿', RIGHT_FOOT: '右腿' };

const phases = {
  SLEEPING: '熟睡', RESTLESS: '煩躁', SLAPPING: '揮掌', WAKING_UP: '起床中', CHASING: '狂暴追擊', RAGE_QUIT: '逃離',
};

function child(parent: HTMLElement, tag: string, className: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  parent.append(element);
  return element;
}

export class CombatHud {
  private readonly score: HTMLElement;
  private readonly health: HTMLElement;
  private readonly odds: HTMLElement;
  private readonly hints: HTMLElement;
  private readonly markers = new Map<string, ReturnType<CombatHud['createMarker']>>();
  private readonly projected = new T.Vector3();
  private readonly cameraSpace = new T.Vector3();

  constructor(private readonly root: HTMLElement, score: HTMLElement) {
    this.score = score;
    this.health = child(root, 'div', 'combat-health');
    this.odds = child(root, 'div', 'combat-odds');
    this.hints = child(root, 'div', 'combat-hint');
  }

  reset(): void {
    for (const marker of this.markers.values()) marker.group.remove();
    this.markers.clear();
  }

  draw(world: GameWorldState, probabilities: boolean): void {
    this.score.textContent = '分數 ' + world.currentScore.toLocaleString('en-US') + '　·　'
      + world.elapsedTime.toFixed(1) + ' 秒　·　叮咬 ' + world.successfulBites
      + (world.firstPerson ? '　·　第一人稱 ×' + FIRST_PERSON_SCORE_MULTIPLIER : '');
    const dash = world.mosquito.dashRemaining > 0 ? 0 : 1 - world.mosquito.dashCooldownRemaining / DASH.cooldown;
    this.health.textContent = 'HP ' + world.hp + ' / ' + WORLD.maxHp + '　·　衝刺 ' + Math.round(dash * 100) + '%';
    this.health.style.setProperty('--hp', world.hp / WORLD.maxHp * 100 + '%');
    const part = world.canBiteTarget?.part;
    this.hints.hidden = !part;
    if (part) this.hints.textContent = '[E] 可叮咬 · ' + biteLabels[part];
    this.odds.hidden = !probabilities;
    if (probabilities) {
      this.odds.textContent = '揮掌機率　左上／右上／左下／右下\n' + world.humans.map((human, index) => {
        const odds = getThreatProbabilities(human);
        return (index + 1) + '　' + QUADRANTS.map((key) => (odds[key] * 100).toFixed(1) + '%').join('　');
      }).join('\n');
    }
  }

  private createMarker() {
    const group = child(this.root, 'div', 'rage-marker');
    child(group, 'div', '').textContent = '怒氣值';
    const track = child(group, 'div', 'rage-track');
    const fill = child(track, 'i', 'rage-fill');
    for (const threshold of [HUMAN.restlessThreshold, HUMAN.slappingThreshold, HUMAN.chaseThreshold]) {
      child(track, 'i', 'rage-tick').style.left = threshold + '%';
    }
    const phase = child(group, 'div', '');
    return { group, fill, phase };
  }

  project(human: HumanState, position: T.Vector3, camera: T.Camera, offset: number, visible: boolean): void {
    const marker = this.markers.get(human.id) ?? this.createMarker();
    this.markers.set(human.id, marker);
    marker.group.hidden = !visible;
    if (!visible) return;
    this.projected.copy(position);
    this.projected.y += offset;
    const depth = this.cameraSpace.copy(this.projected).applyMatrix4(camera.matrixWorldInverse).z;
    this.projected.project(camera);
    const { x, y, z } = this.projected;
    marker.group.hidden = depth >= 0 || Math.abs(x) > 1 || Math.abs(y) > 1 || Math.abs(z) > 1;
    if (marker.group.hidden) return;
    marker.group.style.left = (this.projected.x * 50 + 50) + '%';
    marker.group.style.top = (50 - this.projected.y * 50) + '%';
    marker.fill.style.width = (human.rage / HUMAN.maxRage * 100) + '%';
    marker.phase.textContent = '狀態：' + phases[human.phase];
  }
}
