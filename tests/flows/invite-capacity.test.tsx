import React from 'react';
import { test, expect } from 'vitest';
import { act, create } from 'react-test-renderer';
import { fixtures } from './setup';
import { setParams } from './router';
import { ApiError } from '../../src/lib/api';
import Invite from '../../src/app/invite';
const text = (node: any): string => typeof node === 'string' ? node : (node.children ?? []).map(text).join('');
// F05: a full group may free up, so capacity is retryable unlike a revoked or expired invite.
test('capacity rejection after preview keeps the join action for a retry', async () => {
  setParams({ code: 'ABCD2345' });
  fixtures.api.mockImplementation(async (path) => {
    if (path.startsWith('/invite-preview')) return { groupName: '모임', alreadyMember: false };
    if (path === '/invitations/join') throw new ApiError('CAPACITY_FULL');
    throw Error(path);
  });
  let tree: any;
  try {
    await act(async () => { tree = create(<Invite />); });
    const join = tree.root.findAll((n: any) => n.type === 'button' && text(n) === '모임 참여하기 →')[0];
    await act(async () => join.props.onPress());
    expect(JSON.stringify(tree.toJSON())).toContain('모임 정원(10명)이 다 찼어요.');
    expect(tree.root.findAll((n: any) => n.type === 'button' && text(n) === '모임 참여하기 →')).toHaveLength(1);
    expect(tree.root.findAll((n: any) => n.type === 'button' && text(n) === '닫기')).toHaveLength(0);
  } finally { if (tree) await act(async () => tree.unmount()); }
});

test('the keyboard checks a valid normalized code and a revoked join clears the pending preview', async () => {
  fixtures.api.mockImplementation(async (path) => {
    if (path === '/invite-preview?tokenOrCode=C4MPUS27') return { groupName: '모임', alreadyMember: false };
    if (path === '/invitations/join') throw new ApiError('INVITE_REVOKED');
    throw Error(path);
  });
  let tree: any;
  try {
    await act(async () => { tree = create(<Invite />); });
    const field = () => tree.root.findAll((n: any) => n.type === 'TextInput' && n.props.accessibilityLabel === '초대 코드 또는 링크')[0];
    await act(async () => field().props.onChangeText(' c4m-pus27 extra '));
    expect(field().props.value).toBe('C4MPUS27');
    await act(async () => field().props.onSubmitEditing());
    expect(fixtures.storage.has('atp.pending-invite')).toBe(true);
    const join = tree.root.findAll((n: any) => n.type === 'button' && text(n) === '모임 참여하기 →')[0];
    await act(async () => join.props.onPress());
    expect(fixtures.storage.has('atp.pending-invite')).toBe(false);
    expect(JSON.stringify(tree.toJSON())).toContain('취소된 초대예요');
  } finally { if (tree) await act(async () => tree.unmount()); }
});
