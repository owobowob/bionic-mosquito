export type Screen = 'LOBBY' | 'LEVEL_SELECT' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'GAME_OVER';
export type ScreenEvent = 'SELECT' | 'LOBBY' | 'START' | 'PAUSE' | 'RESUME' | 'WIN' | 'LOSE';

const transitions: Record<Screen, Partial<Record<ScreenEvent, Screen>>> = {
  LOBBY: { SELECT: 'LEVEL_SELECT' },
  LEVEL_SELECT: { LOBBY: 'LOBBY', START: 'PLAYING' },
  PLAYING: { PAUSE: 'PAUSED', WIN: 'VICTORY', LOSE: 'GAME_OVER' },
  PAUSED: { RESUME: 'PLAYING', SELECT: 'LEVEL_SELECT' },
  VICTORY: { SELECT: 'LEVEL_SELECT', START: 'PLAYING' },
  GAME_OVER: { SELECT: 'LEVEL_SELECT', START: 'PLAYING' },
};

export function nextScreen(screen: Screen, event: ScreenEvent): Screen {
  return transitions[screen][event] ?? screen;
}
