import React from 'react';
import { test, expect, vi } from 'vitest';
import { act, create } from 'react-test-renderer';
import { GenerateStep } from '../../src/vlog/OutputSteps';
import { emptyDraft, type VlogDay } from '../../src/vlog/model';
import { setRenderHandler, type RenderOutcome, type RenderRequest } from '../../src/vlog/vlogBridge';
import { VlogProvider } from '../../src/vlog/VlogProvider';
import { VlogFlowScreen } from '../../src/vlog/VlogFlowScreen';
test('current generation returning cancelled leaves the spinner and allows retry', async () => {
  const ctx: any = { draft: emptyDraft('group'), group: { name: '모임' }, timeline: { scenes: [], totalSec: 0, itemCount: 0, aspect: 'portrait' }, revalidate: async () => {}, toast: vi.fn(), back: vi.fn(), close: vi.fn(), replace: vi.fn(), update: vi.fn() };
  setRenderHandler(async () => ({ status: 'cancelled' }));
  let tree: any;
  try {
    await act(async () => { tree = create(<GenerateStep ctx={ctx} />); });
    expect(tree.root.findAllByType('ActivityIndicator')).toHaveLength(0);
    expect(tree.root.findAll((n: any) => n.type === 'Pressable' && n.props.accessibilityLabel === '다시 생성')).toHaveLength(1);
    expect(ctx.toast).toHaveBeenCalledWith('영상 생성이 중단됐어요. 다시 시도해 주세요.');
  } finally { if (tree) await act(async () => tree.unmount()); setRenderHandler(null); }
});

test.each(['places', 'media'])('quick build from %s starts one render with the prepared draft', async (step) => {
  const group = { id: 'group', name: '모임' };
  const days: VlogDay[] = [{
    key: 'day', date: '2026-12-01', title: '일정', mediaCount: 1,
    places: [{ key: 'visit', place: { id: 'visit', name: '장소' }, media: [{ item: { id: 'photo', kind: 'photo', imageUrl: '' } }] }],
  }];
  let finish!: (outcome: RenderOutcome) => void;
  const render = vi.fn((_request: RenderRequest) => new Promise<RenderOutcome>((resolve) => { finish = resolve; }));
  const revalidate = vi.fn(async () => {});
  setRenderHandler(render);
  let tree: ReturnType<typeof create> | undefined;
  const button = (label: string) => tree!.root.findAllByType('Pressable' as any)
    .find((node) => String(node.props.accessibilityLabel).includes(label))!;
  try {
    await act(async () => {
      tree = create(<VlogProvider groupId={group.id} userId="user">
        <VlogFlowScreen group={group} days={days} revalidate={revalidate} nav={{ back: vi.fn() }} />
      </VlogProvider>);
    });
    await act(async () => button('장소 1곳').props.onPress());
    await act(async () => button('1일의 장소 선택').props.onPress());
    if (step === 'media') await act(async () => button('1곳의 사진·동영상 선택').props.onPress());
    const start = button('기본 설정으로 바로 만들기').props.onPress;
    await act(async () => { start(); start(); });
    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledTimes(1);
    const [title, place, end] = render.mock.calls[0][0].timeline.scenes;
    expect(title.kind).toBe('title');
    expect(place.clips.map((clip) => clip.itemId)).toEqual(['photo']);
    expect(end.endCard).toBe(true);
    expect(JSON.stringify(tree!.toJSON())).toContain('브이로그를 만들고 있어요');
    await act(async () => finish({ status: 'done', uri: 'file:///vlog.mp4', durationSec: 7 }));
    expect(JSON.stringify(tree!.toJSON())).toContain('갤러리에 저장');
  } finally { if (tree) await act(async () => tree!.unmount()); setRenderHandler(null); }
});
