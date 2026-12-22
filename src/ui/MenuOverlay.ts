import { LEVELS } from '../config/constants';
import type { GameWorldState } from '../core/GameWorld';
import type { ScoreRecords } from '../ScoreRecords';
import type { GameSettings } from './GameSettings';
import { createHelpModal } from './HelpModal';
import type { Screen, ScreenEvent } from './ScreenState';

type SettingsPage = 'volume' | 'game';

interface MenuActions {
  navigate(event: ScreenEvent): void;
  start(level: number): void;
  records(level: number): ScoreRecords;
  settings(): GameSettings;
  changeSettings(settings: GameSettings): void;
}

export class MenuOverlay {
  private settingsPage?: SettingsPage;
  private help?: HTMLDialogElement;
  private screen: Screen = 'LOBBY';
  private world?: GameWorldState;
  private error?: string;
  private readonly title = document.createElement('h2');
  private readonly body = document.createElement('div');

  constructor(private readonly overlay: HTMLElement, private readonly actions: MenuActions) {
    this.title.id = 'menu-title';
    this.body.className = 'menu-body';
    overlay.querySelector('.brief')?.append(this.title, this.body);
  }

  show(screen: Screen, world: GameWorldState): void {
    this.help?.close();
    this.screen = screen;
    this.world = world;
    this.settingsPage = undefined;
    this.error = undefined;
    this.render();
  }

  showError(message: string): void {
    this.error = message;
    this.render();
  }

  closeSettings(): boolean {
    if (!this.settingsPage) return false;
    const page = this.settingsPage;
    this.settingsPage = undefined;
    this.render();
    this.body.querySelector<HTMLButtonElement>('[data-settings="' + page + '"]')?.focus({ preventScroll: true });
    return true;
  }

  private heading(value: string): void {
    this.title.textContent = value;
  }

  private copy(value: string, className?: string): void {
    const paragraph = document.createElement('p');
    paragraph.textContent = value;
    if (className) paragraph.className = className;
    this.body.append(paragraph);
  }

  private button(label: string, action: () => void, secondary = false): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (secondary) button.className = 'secondary';
    button.addEventListener('click', action);
    this.body.append(button);
    return button;
  }

  private settingsButtons(): void {
    this.button('音量設定', () => this.openSettings('volume'), true).dataset.settings = 'volume';
    this.button('遊戲設定', () => this.openSettings('game'), true).dataset.settings = 'game';
  }

  private openSettings(page: SettingsPage): void {
    this.settingsPage = page;
    this.render();
  }

  private renderSettings(page: SettingsPage): void {
    const settings = this.actions.settings();
    this.heading(page === 'volume' ? '音量設定' : '遊戲設定');
    const label = document.createElement('label');
    const input = document.createElement('input');
    label.className = 'setting';
    if (page === 'volume') {
      const output = document.createElement('output');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.id = 'master-volume';
      input.value = String(Math.round(settings.masterVolume * 100));
      output.htmlFor = input.id;
      output.textContent = input.value + '%';
      label.append('主音量 ', output, input);
      input.addEventListener('input', () => {
        output.textContent = input.value + '%';
        this.actions.changeSettings({ ...this.actions.settings(), masterVolume: input.valueAsNumber / 100 });
      });
    } else {
      input.type = 'checkbox';
      input.checked = settings.showSlapProbabilities;
      label.append(input, '顯示揮掌機率表');
      input.addEventListener('change', () => {
        this.actions.changeSettings({ ...this.actions.settings(), showSlapProbabilities: input.checked });
      });
    }
    this.body.append(label);
    this.button('返回', () => this.closeSettings(), true);
    input.focus({ preventScroll: true });
  }

  private levelCards(): void {
    this.heading('選擇關卡');
    const cards = document.createElement('div');
    cards.className = 'level-cards';
    LEVELS.forEach(({ name, humans, label }, index) => {
      const level = index + 1;
      const records = this.actions.records(level);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'level-card';
      const number = document.createElement('small');
      number.textContent = 'LEVEL ' + level;
      const title = document.createElement('strong');
      title.textContent = name;
      const meta = document.createElement('span');
      meta.className = 'level-meta';
      meta.textContent = humans + ' 人 · ' + label;
      const details = document.createElement('span');
      details.className = 'level-records';
      details.textContent = this.recordText(records);
      card.append(number, title, meta, details);
      card.addEventListener('click', () => this.actions.start(level));
      cards.append(card);
    });
    this.body.append(cards);
    this.button('返回大廳', () => this.actions.navigate('LOBBY'), true);
  }

  private recordText(records: ScoreRecords): string {
    const score = records.bestScore === null ? '--' : records.bestScore + ' 分';
    const time = records.bestTime === null ? '--' : records.bestTime.toFixed(2) + ' 秒';
    const bites = records.maxBites === null ? '--' : records.maxBites + ' 次';
    return '最佳分數 ' + score + '\n最短時間 ' + time + '\n最多叮咬 ' + bites;
  }

  private terminal(world: GameWorldState): void {
    const won = this.screen === 'VICTORY';
    this.heading(won ? '逼瘋成功！' : '訊號中斷');
    if (won) {
      this.copy('本局 ' + world.score + ' 分 · ' + world.elapsedTime.toFixed(2)
        + ' 秒 · 叮咬 ' + world.successfulBites + ' 次', 'score-summary');
      this.copy(this.recordText(this.actions.records(world.level)), 'record-summary');
      if (world.level < LEVELS.length) {
        this.button('進入下一關', () => this.actions.start(world.level + 1));
      }
    } else {
      this.copy('機體耐久耗盡。紅圈填滿前要飛出落點。');
    }
    this.button('重玩本關', () => this.actions.start(world.level));
    this.button('返回選關', () => this.actions.navigate('SELECT'), true);
  }

  private render(): void {
    this.overlay.hidden = this.screen === 'PLAYING';
    this.overlay.dataset.screen = this.screen;
    this.body.replaceChildren();
    if (this.overlay.hidden) return;
    if (this.settingsPage) {
      this.renderSettings(this.settingsPage);
      return;
    }

    switch (this.screen) {
      case 'LOBBY':
        this.heading('仿生蚊子模擬器 3D');
        this.copy('近身叮咬、閃過巴掌，直到房內所有人怒氣達到 100%。');
        this.button('開始遊戲', () => this.actions.navigate('SELECT'));
        this.button('遊戲說明', () => {
          this.help ??= createHelpModal();
          this.help.showModal();
        }, true).setAttribute('aria-haspopup', 'dialog');
        this.settingsButtons();
        break;
      case 'LEVEL_SELECT':
        this.levelCards();
        break;
      case 'PAUSED':
        this.heading('遊戲暫停');
        this.button('返回遊戲', () => this.actions.navigate('RESUME'));
        this.settingsButtons();
        this.button('返回選關', () => this.actions.navigate('SELECT'), true);
        break;
      case 'VICTORY':
      case 'GAME_OVER':
        if (this.world) this.terminal(this.world);
        break;
    }
    if (this.error) this.copy(this.error, 'render-error');
    this.body.querySelector('button')?.focus({ preventScroll: true });
  }
}
