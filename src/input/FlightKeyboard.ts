import type { GameWorldInput } from '../core/GameWorld';
import { worldMove } from './FlightControls';

const bindings = [
  ['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown'], ['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight'],
  ['Space'], ['ShiftLeft', 'ShiftRight'],
] as const;

export const FLIGHT_KEYS = new Set<string>([...bindings.flat(), 'KeyQ', 'KeyR', 'KeyE', 'KeyV']);

export class FlightKeyboard {
  private readonly held = new Set<string>();
  private readonly tapped = new Set<string>();

  press(code: string): void {
    this.held.add(code);
    this.tapped.add(code);
  }

  release(code: string): void { this.held.delete(code); }

  clear(): void {
    this.held.clear();
    this.tapped.clear();
  }

  private active(keys: readonly string[]): number {
    return Number(keys.some((key) => this.held.has(key) || this.tapped.has(key)));
  }

  consume(yaw: number): GameWorldInput {
    const [forward, backward, left, right, up, down] = bindings.map((keys) => this.active(keys));
    const input = {
      moveDirection: worldMove(yaw, forward - backward, right - left, up - down),
      dashPressed: this.active(['KeyQ']) === 1,
      bitePressed: this.tapped.has('KeyE'),
    };
    this.tapped.clear();
    return input;
  }
}
