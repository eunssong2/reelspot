import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import type { components } from '../../contracts/generated';
import { api, ApiError } from '../lib/api';
import { moveMonth } from '../lib/calendar';
import type { ScheduleDay } from '../lib/day-labels';
import { MonthGrid, MonthHeader } from './period-picker';
import { Button, P, Sheet, s, useAction } from './ui';

type Result = components['schemas']['DayChangeResult'];
const DAY_LIMIT = 30;

export function AddScheduleDays({
  schedule, ownDays, groupDates, onSaved, onConflict,
}: {
  schedule: { id: string; version: number; startDate: string; endDate: string };
  ownDays: ScheduleDay[];
  groupDates: string[];
  onSaved: (result: Result, firstDate: string, count: number) => void;
  onConflict: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(schedule.endDate.slice(0, 7));
  const [picked, setPicked] = useState<string[]>([]);
  const saving = useRef(false);
  const action = useAction({ inlineRetry: false });
  const remaining = Math.max(0, DAY_LIMIT - ownDays.length);
  const unavailable = new Set([...groupDates, ...ownDays.map((day) => day.date)]);
  const selected = picked.filter((date) => !unavailable.has(date));
  const first = selected.find((day) => day < schedule.startDate) ?? schedule.startDate;
  const last = [...selected].reverse().find((day) => day > schedule.endDate) ?? schedule.endDate;
  const fitsPeriod = Date.parse(last) - Date.parse(first) <= 365 * 86_400_000;
  const valid = selected.length > 0 && selected.length <= remaining && fitsPeriod;

  async function add() {
    if (saving.current || !valid) return;
    saving.current = true;
    try {
      await action.run(async () => {
        let result: Result;
        try {
          result = await api<Result>(`/schedules/${schedule.id}/days`, {
            dates: selected, expectedVersion: schedule.version,
          });
        } catch (error) {
          if (error instanceof ApiError && ['SCHEDULE_DATE_TAKEN', 'SCHEDULE_DAY_LIMIT', 'VERSION_CONFLICT'].includes(error.code)) {
            await onConflict().catch(() => undefined);
          }
          throw error;
        }
        setOpen(false);
        onSaved(result, selected[0], selected.length);
      });
    } finally {
      saving.current = false;
    }
  }

  return <>
    {remaining > 0 && <Button secondary onPress={() => {
      setPicked([]);
      setMonth(schedule.endDate.slice(0, 7));
      action.clear();
      setOpen(true);
    }}>일정 추가</Button>}
    <Sheet visible={open} title="일정 추가" onClose={() => {
      if (!saving.current) setOpen(false);
    }}>
      <P>{selected.length ? `${selected.length}일 선택 · ${remaining}일까지 추가 가능` : '추가할 날짜를 눌러 주세요. 여러 날도 고를 수 있어요.'}</P>
      <MonthHeader month={month} onMove={(offset) => {
        if (!saving.current) setMonth(moveMonth(month, offset));
      }} />
      <MonthGrid month={month} selectedDates={new Set(selected)} disabledDates={unavailable}
        onSelect={(date) => {
          if (saving.current) return;
          action.clear();
          setPicked((old) => {
            const available = old.filter((day) => !unavailable.has(day));
            if (available.includes(date)) return available.filter((day) => day !== date);
            return available.length < remaining ? [...available, date].sort() : available;
          });
          setMonth(date.slice(0, 7));
        }} />
      {!fitsPeriod && <P>처음과 마지막 날짜 사이의 기간은 366일까지예요.</P>}
      {action.errorView}
      <View style={s.row}>
        <Button secondary disabled={action.busy} onPress={() => setOpen(false)}>취소</Button>
        <Button disabled={!valid || action.busy} onPress={add}>{selected.length ? `${selected.length}일 추가` : '날짜를 선택하세요'}</Button>
      </View>
    </Sheet>
  </>;
}
