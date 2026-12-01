import React, { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useFocusLoad } from '../lib/effects';
import { useAccount } from '../lib/state';
import { monthDays, moveMonth } from '../lib/calendar';
import { todayInSeoul } from '../lib/preferences';
import { groupDays, dayLabel, type GroupDay } from '../lib/day-labels';
import { loadGroupDays } from '../lib/group-days';
import { MonthGrid, MonthHeader } from '../components/period-picker';
import { Screen, Card, H, P, Chip, Button, useAction, colors } from '../components/ui';

type Group = { id: string; name: string };
type MonthData = { account: string; month: string; groups: Group[]; entries: Entry[]; failed: Group[] };
type Entry = GroupDay & { groupId: string; groupName: string };
const localAccess = { handleAccessLossLocally: true };
const GROUP_COLORS = ['#F1706B', '#5B8DEF', '#3FB984', '#F2A33C', '#9B7BEF', '#E36FA8'];
/** C02: only current memberships contribute; preserved personal records remain in Settings. */
export default function Calendar() {
  const { session } = useAccount();
  const [month, setMonth] = useState(todayInSeoul().slice(0, 7));
  const [selected, setSelected] = useState(todayInSeoul());
  const [groupId, setGroupId] = useState('');
  const [data, setData] = useState<MonthData | null>(null);
  const visibleData = data?.account === session?.userId && data?.month === month ? data : null;
  const groups = visibleData?.groups ?? [];
  const entries = visibleData?.entries ?? [];
  const failed = visibleData?.failed ?? [];
  const generation = useRef(0);
  const filterSelection = useRef(0);
  const a = useAction();
  const filterAction = useAction({ inlineRetry: false });
  async function pickGroup(id: string) {
    const selection = ++filterSelection.current;
    setGroupId(id);
    filterAction.clear();
    if (!id) return;
    await filterAction.run(async () => {
      const days = await loadGroupDays(id, localAccess).catch((error) => {
        if (selection === filterSelection.current) throw error;
        return [];
      });
      if (selection !== filterSelection.current) return;
      const today = todayInSeoul();
      const target = days.find((day) => day.date >= today) ?? days.at(-1);
      if (target) {
        setMonth(target.date.slice(0, 7));
        setSelected(target.date);
      }
    });
  }
  async function load(retryFailures = false) {
    if (!session) return;
    const account = session.userId;
    const request = ++generation.current;
    const retained = retryFailures ? visibleData : null;
    try {
      const current: Group[] = [];
      let cursor: string | null = null;
      do {
        const response: { items: Group[]; nextCursor: string | null } =
          await api(`/groups${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
        current.push(...response.items);
        cursor = response.nextCursor;
      } while (cursor);
      const range = monthDays(month);
      const previousGroups = new Set(retained?.groups.map((group) => group.id));
      const toLoad = current.filter((group) => !previousGroups.has(group.id) || retained?.failed.some((item) => item.id === group.id));
      const reloaded = new Set(toLoad.map((group) => group.id));
      const names = new Map(current.map((group) => [group.id, group.name]));
      const next = (retained?.entries ?? [])
        .filter((entry) => names.has(entry.groupId) && !reloaded.has(entry.groupId))
        .map((entry) => ({ ...entry, groupName: names.get(entry.groupId)! }));
      const unavailable = new Set<string>();
      const errors: Group[] = [];
      for (let i = 0; i < toLoad.length && generation.current === request; i += 4) {
        await Promise.all(toLoad.slice(i, i + 4).map(async (group) => {
          try {
            const response = await api(`/groups/${group.id}/calendar?from=${range[0]}&to=${range[41]}`, undefined, 'GET', undefined, {}, localAccess);
            next.push(...groupDays(response.schedules).map((day) => ({ ...day, groupId: group.id, groupName: group.name })));
          } catch (error) {
            if (error instanceof ApiError && (error.httpStatus === 403 || error.httpStatus === 404)) unavailable.add(group.id);
            else errors.push(group);
          }
        }));
      }
      if (generation.current !== request) return;
      const allowed = current.filter((group) => !unavailable.has(group.id));
      setData({ account, month, groups: allowed, entries: next.sort((x, y) => x.date.localeCompare(y.date) || x.groupName.localeCompare(y.groupName)), failed: errors });
      setGroupId((old) => old && !allowed.some((group) => group.id === old) ? '' : old);
    } catch (error) {
      if (generation.current === request) {
        // The membership list could not be verified. Hide the old results until a successful refresh.
        setData(null);
        throw error;
      }
    }
  }
  useFocusLoad(() => {
    setData(null);
    if (session) void a.run(() => load());
    return () => { generation.current++; filterSelection.current++; };
  }, [month, session?.userId]);
  const filtered = entries.filter((d) => !groupId || d.groupId === groupId);
  const labels = Object.fromEntries([...new Set(filtered.map((d) => d.date))].map((date) => {
    const days = filtered.filter((d) => d.date === date);
    return [date, { text: days.length > 1 ? `${days.length}개 일정` : dayLabel(days[0]), cancelled: days.every((d) => d.status === 'cancelled') }];
  }));
  const groupColors = new Map(groups.map((group, index) => [group.id, GROUP_COLORS[index % GROUP_COLORS.length]]));
  const markers: Record<string, { color: string; cancelled: boolean }[]> = {};
  for (const entry of filtered) (markers[entry.date] ??= []).push({
    color: groupColors.get(entry.groupId) ?? colors.accent, cancelled: entry.status === 'cancelled',
  });
  const legend = groups.filter((g) => filtered.some((day) => day.groupId === g.id && day.date.startsWith(month)));
  const shown = selected.startsWith(month) ? filtered.filter((d) => d.date === selected) : [];
  const hasUnknownSelection = failed.some((group) => !groupId || group.id === groupId);
  return <Screen title="모든 모임 일정" tabs back={false}>
    <ScrollView horizontal style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
      <Chip selected={!groupId} onPress={() => { void pickGroup(''); }}>모든 모임</Chip>
      {groups.map((g) => <Chip key={g.id} selected={groupId === g.id} onPress={() => { void pickGroup(g.id); }}>{g.name}</Chip>)}
    </ScrollView>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <MonthHeader month={month} onMove={(n) => {
        filterSelection.current++;
        const next = moveMonth(month, n);
        setMonth(next);
      }} />
      <Chip selected={selected === todayInSeoul() && month === selected.slice(0, 7)} onPress={() => {
        filterSelection.current++;
        const today = todayInSeoul();
        setMonth(today.slice(0, 7));
        setSelected(today);
      }}>오늘</Chip>
    </View>
    <MonthGrid month={month} selected={selected.startsWith(month) ? selected : undefined} labels={labels} markers={markers} onSelect={(date) => {
      filterSelection.current++;
      setSelected(date);
      setMonth(date.slice(0, 7));
    }} />
    {!groupId && legend.length > 1 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {legend.map((g) => <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <View style={{ backgroundColor: groupColors.get(g.id), width: 8, height: 8, borderRadius: 4 }} />
        <Text style={{ color: colors.sub, fontSize: 12 }}>{g.name}</Text>
      </View>)}
    </View>}
    {shown.map((d) => <Card key={`${d.groupId}:${d.scheduleId}:${d.date}`} onPress={() => router.push({ pathname: '/schedule/[id]', params: { id: d.scheduleId, date: d.date } })}>
      <H>{d.groupName}</H><P>{dayLabel(d)}</P>
      <P>{d.status === 'cancelled' ? '취소된 일정' : d.visitCount ? `장소 ${d.visitCount}곳` : '아직 장소가 없어요'}</P>
    </Card>)}
    {visibleData && selected.startsWith(month) && !shown.length && !hasUnknownSelection && <P>선택한 날짜에 일정이 없어요.</P>}
    {!!failed.length && <View accessibilityRole="alert">
      <P>일정을 불러오지 못한 모임 {failed.length}개</P>
      <Button secondary disabled={a.busy} onPress={() => void a.run(() => load(true))}>실패한 모임 다시 시도</Button>
    </View>}
    {a.busy && <P>모임의 일정을 불러오고 있어요.</P>}
    {a.errorView}
    {filterAction.errorView}
    <Button secondary onPress={() => router.push('/mine')}>내가 올린 기록 보기</Button>
  </Screen>;
}
