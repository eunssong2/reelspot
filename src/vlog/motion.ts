export type MotionId = 'none' | 'zoomIn' | 'zoomOut' | 'panLeft' | 'panRight' | 'panUp' | 'panDown';

export interface MotionPreset {
  id: MotionId;
  label: string;
  desc: string;
}

/**
 * 사진이 보이는 동안 아주 천천히 움직이게 한다(정지 사진을 영상처럼 보이게 하는 연출).
 * 동영상은 이미 움직이므로 사진에만 적용한다.
 */
export const MOTIONS: MotionPreset[] = [
  { id: 'none', label: '없음', desc: '사진이 그대로 멈춰 있어요' },
  { id: 'zoomIn', label: '천천히 확대', desc: '사진이 서서히 커져요' },
  { id: 'zoomOut', label: '천천히 축소', desc: '사진이 서서히 작아져요' },
  { id: 'panLeft', label: '왼쪽으로', desc: '사진이 왼쪽으로 밀려요' },
  { id: 'panRight', label: '오른쪽으로', desc: '사진이 오른쪽으로 밀려요' },
  { id: 'panUp', label: '위로', desc: '사진이 위로 밀려요' },
  { id: 'panDown', label: '아래로', desc: '사진이 아래로 밀려요' },
];
export const motionOf = (id?: MotionId): MotionPreset => MOTIONS.find((m) => m.id === id) ?? MOTIONS[0];

/** 움직임을 넣을 때 사진을 미리 키워 두는 정도. 밀거나 작아져도 빈 곳이 보이지 않게 한다. */
export const MOTION_ZOOM = 0.14;

/** 사진을 어떻게 놓을지. tx·ty 는 화면 폭·높이에 대한 비율이라 미리보기와 출력에서 같게 보인다. */
export interface MotionFrame {
  scale: number;
  tx: number;
  ty: number;
}

/** 사진이 보이는 동안 흐른 비율(0~1)에서의 사진 크기·위치. */
export function motionAt(id: MotionId | undefined, p: number): MotionFrame {
  const t = Math.max(0, Math.min(1, p));
  const z = MOTION_ZOOM;
  // 밀기는 미리 키워 둔 만큼(양옆 z/2)을 한쪽 끝에서 다른 끝까지 지나간다.
  const half = z / 2;
  switch (id) {
    case 'zoomIn':
      return { scale: 1 + z * t, tx: 0, ty: 0 };
    case 'zoomOut':
      return { scale: 1 + z * (1 - t), tx: 0, ty: 0 };
    case 'panLeft':
      return { scale: 1 + z, tx: half * (1 - 2 * t), ty: 0 };
    case 'panRight':
      return { scale: 1 + z, tx: half * (2 * t - 1), ty: 0 };
    case 'panUp':
      return { scale: 1 + z, tx: 0, ty: half * (1 - 2 * t) };
    case 'panDown':
      return { scale: 1 + z, tx: 0, ty: half * (2 * t - 1) };
    default:
      return { scale: 1, tx: 0, ty: 0 };
  }
}

