import { describe, it, expect } from 'bun:test';
import en from '../../../messages/en/editor.json';
import ru from '../../../messages/ru/editor.json';
import {
  PlanLimitError,
  planLimitErrorFrom,
  planLimitMessage,
} from '../../../app/lib/plan-limit-error';

const t = (key: string) => key;

describe('planLimitErrorFrom', () => {
  it('builds a PlanLimitError from a PLAN_LIMIT_REACHED body', () => {
    const err = planLimitErrorFrom({ error: 'Storage limit reached', code: 'PLAN_LIMIT_REACHED', limit: 'storage' });
    expect(err).toBeInstanceOf(PlanLimitError);
    expect(err?.message).toBe('Storage limit reached');
    expect(err?.limit).toBe('storage');
  });

  it('ignores other errors', () => {
    expect(planLimitErrorFrom({ error: 'Upload failed' })).toBeNull();
    expect(planLimitErrorFrom({ code: 'SUBSCRIPTION_REQUIRED' })).toBeNull();
    expect(planLimitErrorFrom(null)).toBeNull();
    expect(planLimitErrorFrom('oops')).toBeNull();
  });
});

describe('planLimitMessage', () => {
  it('maps each limit to its translation key', () => {
    expect(planLimitMessage(new PlanLimitError('x', 'storage'), t)).toBe('planLimit.storage');
    expect(planLimitMessage(new PlanLimitError('x', 'bandwidth'), t)).toBe('planLimit.bandwidth');
    expect(planLimitMessage(new PlanLimitError('x', 'presigned_upload'), t)).toBe('planLimit.generic');
  });

  it('returns null for errors that are not plan limits', () => {
    expect(planLimitMessage(new Error('Upload failed'), t)).toBeNull();
    expect(planLimitMessage('x', t)).toBeNull();
  });

  it('has en and ru messages for every key', () => {
    for (const messages of [en, ru]) {
      expect(Object.keys(messages.planLimit).sort()).toEqual(['bandwidth', 'generic', 'storage']);
      for (const value of Object.values(messages.planLimit)) expect(value.length).toBeGreaterThan(10);
    }
  });
});
