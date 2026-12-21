export const CAMERA_MODES = ['FIRST_PERSON', 'THIRD_PERSON', 'CLOSE_TOP_DOWN'] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];

export const CAMERA_LABELS: Record<CameraMode, string> = {
  FIRST_PERSON: '第一人稱',
  THIRD_PERSON: '第三人稱平視',
  CLOSE_TOP_DOWN: '近距俯視',
};
