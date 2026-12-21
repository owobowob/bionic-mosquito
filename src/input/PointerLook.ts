interface PointerLookOptions {
  active(): boolean;
  move(dx: number, dy: number): void;
  point(x: number, y: number): void;
  clearAim(): void;
  zoom(pixels: number): void;
  pause(): void;
}

export class PointerLook {
  private locked = false;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly hint: HTMLElement,
    private readonly options: PointerLookOptions) {
    canvas.addEventListener('click', () => {
      if (!options.active() || document.pointerLockElement === canvas) return;
      try {
        void Promise.resolve(canvas.requestPointerLock()).catch(() => this.failed());
      } catch {
        this.failed();
      }
    });
    canvas.addEventListener('pointermove', (event) => {
      if (this.locked || !options.active()) return;
      const { left, top, width, height } = canvas.getBoundingClientRect();
      if (width > 0 && height > 0) {
        options.point(2 * (event.clientX - left) / width - 1, 1 - 2 * (event.clientY - top) / height);
      }
    });
    canvas.addEventListener('pointerleave', () => options.clearAim());
    canvas.addEventListener('wheel', (event) => {
      if (!options.active()) return;
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
      options.zoom(event.deltaY * unit);
    }, { passive: false });
    document.addEventListener('pointerlockerror', () => this.failed());
    document.addEventListener('pointerlockchange', () => {
      const wasLocked = this.locked;
      this.locked = document.pointerLockElement === canvas;
      options.clearAim();
      if (this.locked && !options.active()) this.release();
      else if (wasLocked && !this.locked && options.active()) options.pause();
      this.refresh();
    });
    document.addEventListener('mousemove', (event) => {
      if (document.pointerLockElement === canvas && options.active()) options.move(event.movementX, event.movementY);
    });
  }

  private failed(): void {
    if (this.options.active()) this.hint.textContent = '瀏覽器未能鎖定滑鼠，點擊畫面可重試。';
  }

  refresh(): void {
    this.hint.hidden = !this.options.active() || this.locked;
    this.hint.textContent = '點擊畫面鎖定滑鼠視角（Esc 解鎖並暫停）';
  }

  release(): void {
    this.locked = false;
    this.options.clearAim();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.refresh();
  }
}
