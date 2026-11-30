import React from 'react';
import { act, create } from 'react-test-renderer';
import { expect, test, vi } from 'vitest';
import { PlaceMap } from '../../src/components/place-map';

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: { kakaoJsKey: 'fixture-key' } } } }));
vi.mock('react-native-webview', () => ({ WebView: () => <map /> }));

test('map shows recovery after 15 seconds without an SDK response', async () => {
  vi.useFakeTimers();
  let tree: ReturnType<typeof create> | undefined;
  try {
    await act(async () => {
      tree = create(<PlaceMap center={{ lat: 37.5665, lng: 126.978 }} places={[]} onSelect={() => {}} onRegion={() => {}} />);
    });
    await act(async () => vi.advanceTimersByTimeAsync(14_999));
    expect(JSON.stringify(tree!.toJSON())).not.toContain('지도 다시 시도');
    await act(async () => vi.advanceTimersByTimeAsync(1));
    expect(JSON.stringify(tree!.toJSON())).toContain('지도 다시 시도');
  } finally {
    if (tree) await act(async () => tree!.unmount());
    vi.useRealTimers();
  }
});
