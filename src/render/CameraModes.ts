export const CAMERA_MODES = ['FIRST_PERSON', 'THIRD_PERSON'] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];

export const CAMERA_LABELS: Record<CameraMode, string> = {
  FIRST_PERSON: '第一人稱',
  THIRD_PERSON: '第三人稱平視',
};
