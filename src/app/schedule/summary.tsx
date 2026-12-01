import React, { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AddScheduleDays } from '../../components/add-schedule-days';
import { Button, Card, H, P, Screen, TextButton, colors, confirm, useAction } from '../../components/ui';
import { api, ApiError, getGroup, scheduleCoverSource } from '../../lib/api';
import { dayLabel, shortDate, type ScheduleDay } from '../../lib/day-labels';
import { useFocusLoad } from '../../lib/effects';
import { loadGroupDays } from '../../lib/group-days';
import { useAccount } from '../../lib/state';
import { uploadAndApplyImage } from '../../lib/uploads';

type Detail = {
  schedule: { id: string; groupId: string; title: string; startDate: string; endDate: string; status: string; version: number; coverAssetId: string | null };
  days: ScheduleDay[];
  plan: { date: string; visitCount: number; photoCount?: number; videoCount?: number }[];
};
type Group = { id: string; ownerUserId: string; activeCount: number };
type MediaCounts = { photos: number; videos: number };

async function readMediaCounts(scheduleId: string) {
  const counts = new Map<string, MediaCounts>();
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ view: 'by_photo', order: 'asc' });
    if (cursor) query.set('cursor', cursor);
    const page = await api<{
      items: { recordDate: string; kind: 'photo' | 'video' }[];
      countsByDate?: (MediaCounts & { date: string })[];
      nextCursor: string | null;
    }>(`/schedules/${scheduleId}/media?${query}`);
    if (page.countsByDate) return new Map(page.countsByDate.map((item) => [item.date, item]));
    for (const item of page.items) {
      const count = counts.get(item.recordDate) ?? { photos: 0, videos: 0 };
      if (item.kind === 'photo') count.photos++;
      else count.videos++;
      counts.set(item.recordDate, count);
    }
    cursor = page.nextCursor;
  } while (cursor);
  return counts;
}

export default function ScheduleSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAccount();
  const [data, setData] = useState<{ detail: Detail; group: Group; groupDates: string[]; counts?: Map<string, MediaCounts>; account: string }>();
  const [notice, setNotice] = useState('');
  const [imageFailed, setImageFailed] = useState(false);
  const loadAction = useAction();
  const coverAction = useAction({ inlineRetry: false });

  function load(live = () => true) {
    return loadAction.run(async () => {
      if (!session) return;
      const detail = await api<Detail>(`/schedules/${id}`);
      const group = await getGroup(detail.schedule.groupId);
      const groupDates = group.ownerUserId === session.userId && detail.schedule.status === 'active'
        ? (await loadGroupDays(group.id)).map((day) => day.date) : [];
      let counts: Map<string, MediaCounts> | undefined;
      let countsFailed = false;
      if (detail.plan.some((day) => day.photoCount === undefined || day.videoCount === undefined)) {
        try { counts = await readMediaCounts(id); }
        catch (error) {
          if (error instanceof ApiError && error.code === 'EXPIRED') counts = new Map();
          else countsFailed = true;
        }
      }
      if (live()) {
        setData({ detail, group, groupDates, counts, account: session.userId });
        setImageFailed(false);
        if (countsFailed) throw new Error('기록 수를 불러오지 못했어요. 다시 시도해 주세요.');
      }
    });
  }

  useFocusLoad(() => {
    let live = true;
    setData(undefined);
    void load(() => live);
    return () => { live = false; };
  }, [id, session?.userId]);

  if (!data || data.account !== session?.userId || data.detail.schedule.id !== id) {
    return <Screen title="일정 요약">{loadAction.errorView}</Screen>;
  }
  const { detail, group, groupDates, counts } = data;
  const schedule = detail.schedule;
  const owner = group.ownerUserId === session?.userId && schedule.status === 'active';
  const openDay = (date: string) => router.push({ pathname: '/schedule/[id]', params: { id, date, scope: 'schedule' } });
  return <Screen title={schedule.title} subtitle="일정 요약">
    <View style={{ aspectRatio: 16 / 9, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.sage, justifyContent: 'center', alignItems: 'center' }}>
      {schedule.coverAssetId && !imageFailed
        ? <Image accessibilityLabel="일정 배경 사진" source={scheduleCoverSource(id, schedule.version)} style={{ width: '100%', height: '100%' }} onError={() => setImageFailed(true)} />
        : <Text style={{ fontSize: 44, color: colors.accent, fontWeight: '900' }}>{[...schedule.title][0] ?? '·'}</Text>}
    </View>
    {owner && <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' }}>
      <TextButton disabled={coverAction.busy} onPress={() => void coverAction.run(async () => {
        const done = await uploadAndApplyImage({ kind: 'scheduleCover', scheduleId: id, expectedVersion: schedule.version });
        if (done) await load();
        if (done !== null) setNotice(done ? '배경 사진을 바꿨어요' : '사진을 확인 중이에요. 파일 전송 상태에서 적용할 수 있어요.');
      })}>배경 사진 변경</TextButton>
      {!!schedule.coverAssetId && <TextButton disabled={coverAction.busy} onPress={() => confirm(
        '기본 배경으로 되돌릴까요?', '이 일정의 배경만 바뀌어요.',
        () => coverAction.run(async () => {
          await api(`/schedules/${id}/cover`, { coverAssetId: null, expectedVersion: schedule.version }, 'PATCH');
          await load();
          setNotice('기본 배경으로 되돌렸어요');
        }),
      )}>기본 배경으로 복원</TextButton>}
    </View>}
    {!!notice && <P>{notice}</P>}
    {coverAction.errorView}
    <P>{shortDate(schedule.startDate)} – {shortDate(schedule.endDate)} · {group.activeCount}명</P>
    <TextButton onPress={() => router.push({ pathname: '/group/manage', params: { id: group.id } })}>함께하는 친구 보기</TextButton>
    {detail.days.map((day) => {
      const plan = detail.plan.find((item) => item.date === day.date);
      const count = plan?.photoCount !== undefined && plan.videoCount !== undefined
        ? { photos: plan.photoCount, videos: plan.videoCount }
        : counts && (counts.get(day.date) ?? { photos: 0, videos: 0 });
      return <Card key={day.date} onPress={() => openDay(day.date)}>
        <P>{shortDate(day.date)}{day.status === 'cancelled' ? ' · 취소된 일정' : ''}</P>
        <H>{dayLabel({ ...day, scheduleTitle: schedule.title, single: detail.days.length === 1 })}</H>
        <P>{plan?.visitCount ? `장소 ${plan.visitCount}곳` : '아직 장소가 없어요'}{count ? ` · 사진 ${count.photos} · 동영상 ${count.videos}` : ''}</P>
      </Card>;
    })}
    {owner && <AddScheduleDays schedule={schedule} ownDays={detail.days} groupDates={groupDates}
      onSaved={(_result, firstDate, count) => { setNotice(`${count}일을 추가했어요`); openDay(firstDate); }}
      onConflict={async () => { await load(); }} />}
    {loadAction.errorView}
    <Button secondary onPress={() => router.back()}>돌아가기</Button>
  </Screen>;
}
