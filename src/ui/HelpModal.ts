import { CHASE_SPEED_RATIO, FALL_ASLEEP_RAGE, FIRST_PERSON_SCORE_MULTIPLIER, HEARING,
  HUMAN, RAGE_DECAY_PER_SECOND, SCORE, WAKE_UP_DURATION, WORLD } from '../config/constants';
import './help-modal.css';

const controls = [
  ['WASD／方向鍵', '依鏡頭的水平朝向前進、後退、左右移動'],
  ['Space／Shift', '上升／下降'],
  ['Q', '衝刺'],
  ['E', '近身叮咬'],
  ['V', '切換第一人稱／第三人稱平視'],
  ['點擊遊戲畫面後移動滑鼠', '鎖定滑鼠並轉動視角'],
  ['滑鼠滾輪', '向上拉近、向下拉遠，調整視野角或跟拍距離'],
  ['Esc', '解鎖滑鼠並暫停，再按一次繼續'],
  ['R', '重玩本關'],
] as const;

function append<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement, tag: K, content?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  parent.append(element);
  return element;
}

function section(parent: HTMLElement, title: string, ...paragraphs: string[]): HTMLElement {
  const content = append(parent, 'section');
  append(content, 'h3', title);
  for (const paragraph of paragraphs) append(content, 'p', paragraph);
  return content;
}

export function createHelpModal(): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = 'help-modal';
  dialog.setAttribute('aria-labelledby', 'help-title');

  const head = append(dialog, 'header');
  head.className = 'help-header';
  const title = append(head, 'h2', '遊戲說明');
  title.id = 'help-title';
  const close = append(head, 'button', '×');
  close.type = 'button';
  close.className = 'secondary help-close';
  close.setAttribute('aria-label', '關閉遊戲說明');
  close.autofocus = true;
  close.addEventListener('click', () => dialog.close());

  const scroll = append(dialog, 'div');
  scroll.className = 'help-scroll';
  scroll.tabIndex = 0;
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', '遊戲說明內容');
  dialog.addEventListener('close', () => { scroll.scrollTop = 0; });

  section(scroll, '遊戲目標', '飛近人類累積怒氣，讓關卡中所有目標都達到 ' + HUMAN.maxRage
    + '%，逼他們搭直升機逃離房間。');
  const table = append(section(scroll, '操作按鍵'), 'table');
  const header = append(append(table, 'thead'), 'tr');
  append(header, 'th', '按鍵或動作').scope = 'col';
  append(header, 'th', '操作').scope = 'col';
  const rows = append(table, 'tbody');
  for (const [key, action] of controls) {
    const row = append(rows, 'tr');
    append(row, 'th', key).scope = 'row';
    append(row, 'td', action);
  }
  section(scroll, '叮咬與紅光口器',
    '頭部、雙臂和雙腿的螢光綠區域可叮咬。把紅光口器尖端靠近綠色區域，看到畫面中央右側的「[E] 可叮咬」就按 E。',
    '成功叮咬增加 ' + HUMAN.biteRage + ' 點怒氣、回復 ' + WORLD.biteHealing
    + ' HP 並累計一次叮咬。叮咬冷卻為 ' + HUMAN.biteCooldown + ' 秒。');
  section(scroll, '人類 AI 與狀態',
    '聽覺與揮掌觸及範圍都是以胸口為中心的 3D 球體，半徑 ' + HEARING.maxDistance
    + ' 單位。AI 會依蚊子在球內各水平象限的停留時間更新貝氏揮掌機率。',
    '人類從熟睡、煩躁進到揮掌階段。怒氣超過 ' + HUMAN.chaseThreshold + '% 時，會先花 ' + WAKE_UP_DURATION
    + ' 秒起床，期間無敵、不累積怒氣、不移動也不攻擊。起床後以蚊子水平最高速度的 '
    + CHASE_SPEED_RATIO * 100 + '% 追逐，紅色預警球隨人類移動，手臂伸向落掌位置。',
    '離開警戒球時，怒氣基準每秒減少 ' + RAGE_DECAY_PER_SECOND + ' 點。追逐中的人類降至 '
    + FALL_ASLEEP_RAGE + '% 或更低時，會原地躺下睡覺。');
  section(scroll, '生命值與計分',
    '開局有 ' + WORLD.maxHp + ' HP，巴掌命中扣 ' + WORLD.slapDamage + ' HP。紅色預警球填滿前可以飛出落點。',
    '通關分數依耗時、成功叮咬數和當前缺少的 HP 計算，上下限為 ' + SCORE.min.toLocaleString('en-US')
    + ' 到 ' + SCORE.max.toLocaleString('en-US') + '。第一人稱即時分數乘以 ' + FIRST_PERSON_SCORE_MULTIPLIER
    + '，通關倍率依達成勝利當下的視角決定。');

  const footer = append(dialog, 'footer');
  footer.className = 'help-footer';
  const back = append(footer, 'button', '返回大廳');
  back.type = 'button';
  back.addEventListener('click', () => dialog.close());
  document.body.append(dialog);
  return dialog;
}
