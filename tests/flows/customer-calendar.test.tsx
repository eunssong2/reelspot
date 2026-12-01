import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, expect, test, vi } from 'vitest';
import { fixtures } from './setup';
import { router } from './router';
import Calendar from '../../src/app/calendar';
vi.mock('../../src/components/period-picker',()=>({MonthHeader: (props:any)=><month {...props}/>,MonthGrid:(props:any)=><grid {...props}/>}));
let tree:any;
afterEach(async()=>{if(tree)await act(async()=>tree.unmount());vi.useRealTimers();});
test('global calendar paginates memberships, counts same-date schedules and filters without losing their real route',async()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date('2026-11-06T00:00:00Z'));
 fixtures.api.mockImplementation(async(path:string)=>{
  if(path==='/groups')return {items:[{id:'a',name:'모임 A'}],nextCursor:'next'};
  if(path==='/groups?cursor=next')return {items:[{id:'b',name:'모임 B'}],nextCursor:null};
  const id=path.includes('/groups/a/')?'a':'b';
  return {schedules:[{id:`schedule-${id}`,title:`일정 ${id}`,status:'active',days:[{date:'2026-11-06',dayNo:1,title:null,status:'active',visitCount:0}]}]};
 });
 await act(async()=>{tree=create(<Calendar/>);});
 expect(tree.root.findByType('grid').props.labels['2026-11-06'].text).toBe('2개 일정');
 const chip=tree.root.findAllByType('chip').find((x:any)=>x.props.children==='모임 B');
 await act(async()=>chip.props.onPress());
 expect(tree.root.findByType('grid').props.labels['2026-11-06'].text).toBe('일정 b');
 expect(tree.root.findAllByType('card')).toHaveLength(1);
 await act(async()=>tree.root.findByType('card').props.onPress());
 expect(router.push).toHaveBeenCalledWith({pathname:'/schedule/[id]',params:{id:'schedule-b',date:'2026-11-06'}});
});

test('one group failure keeps other cards and retry fetches the failed group only', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-06T00:00:00Z'));
  let failed = true;
  fixtures.api.mockImplementation(async (path: string) => {
    if (path === '/groups') return { items: [{ id: 'a', name: '모임 A' }, { id: 'b', name: '모임 B' }], nextCursor: null };
    const id = path.startsWith('/groups/a/') ? 'a' : 'b';
    if (id === 'b' && failed) throw new Error('B 조회 실패');
    return { schedules: [{ id: `schedule-${id}`, title: id, status: 'active', days: [
      { date: '2026-11-06', dayNo: 1, title: null, status: 'active', visitCount: 2 },
    ] }] };
  });
  await act(async () => { tree = create(<Calendar />); });
  expect(tree.root.findAllByType('card')).toHaveLength(1);
  expect(JSON.stringify(tree.toJSON())).toContain('장소 2곳');
  const retry = tree.root.findAllByType('button').find((item: any) => item.props.children === '실패한 모임 다시 시도');
  expect(retry).toBeTruthy();
  failed = false;
  fixtures.api.mockClear();
  await act(async () => { retry.props.onPress(); });
  expect(tree.root.findAllByType('card')).toHaveLength(2);
  expect(fixtures.api.mock.calls.filter(([path]) => path.includes('/calendar?')).map(([path]) => path.split('?')[0])).toEqual(['/groups/b/calendar']);
  await act(async () => { tree.root.findByType('month').props.onMove(1); });
  expect(tree.root.findByType('grid').props.selected).toBeUndefined();
  expect(tree.root.findAllByType('card')).toHaveLength(0);
  await act(async () => { tree.root.findByType('month').props.onMove(-1); });
  expect(tree.root.findByType('grid').props.selected).toBe('2026-11-06');
});
