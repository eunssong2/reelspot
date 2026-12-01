import { useRef, useState } from 'react';
import { PanResponder, type View } from 'react-native';
import type { Rect } from './types';

type DragOptions = {
  rects?: Rect[];
  width: number;
  height: number;
  enabled: boolean;
  onSwap: (from: number, to: number) => void;
};

export function useSplitCellDrag(options: DragOptions) {
  const current = useRef(options);
  current.current = options;
  const preview = useRef<View>(null);
  const origin = useRef<{ x: number; y: number; cell: number } | null>(null);
  const [target, setTarget] = useState<number>();
  function hit(screenX: number, screenY: number) {
    const bounds = origin.current;
    const { rects, width, height } = current.current;
    if (!bounds || !rects) return -1;
    const x = (screenX - bounds.x) / width;
    const y = (screenY - bounds.y) / height;
    for (let i = rects.length - 1; i >= 0; i--) {
      const [left, top, w, h] = rects[i];
      if (x >= left && x <= left + w && y >= top && y <= top + h) return i;
    }
    return -1;
  }

  const responder = useRef<ReturnType<typeof PanResponder.create>>(null);
  if (!responder.current) responder.current = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, touch) => current.current.enabled && Boolean(origin.current)
      && touch.numberActiveTouches === 1 && Math.hypot(touch.dx, touch.dy) >= 8,
    onPanResponderMove: (_, touch) => {
      const cell = hit(touch.moveX, touch.moveY);
      setTarget(cell >= 0 ? cell : undefined);
    },
    onPanResponderRelease: (_, touch) => {
      const from = origin.current?.cell, to = hit(touch.moveX, touch.moveY);
      origin.current = null;
      setTarget(undefined);
      if (current.current.enabled && from !== undefined && to >= 0 && to !== from) current.current.onSwap(from, to);
    },
    onPanResponderTerminate: () => { origin.current = null; setTarget(undefined); },
  });
  return {
    preview, target, panHandlers: responder.current.panHandlers,
    begin: (cell: number) => {
      origin.current = null;
      if (current.current.enabled) preview.current?.measureInWindow((x, y) => { origin.current = { x, y, cell }; });
    },
  };
}
