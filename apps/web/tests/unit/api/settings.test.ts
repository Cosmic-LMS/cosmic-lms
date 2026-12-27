import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { updateProfileSettings, ProfileSaveError } from '@/app/api/settings';

const originalFetch = global.fetch;
const mockFetch = mock(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) })) as any;

Object.assign(mockFetch, {
    preconnect: mock(),
    keepalive: mock(),
});

describe('updateProfileSettings', () => {
    beforeEach(() => {
        global.fetch = mockFetch;
        mockFetch.mockReset();
    });

    afterEach(() => {
        global.fetch = originalFetch;
    });

    it('returns the saved profile', async () => {
        const profile = { firstName: 'Name', lastName: null, avatarUrl: null, timezone: 'Europe/Moscow' };
        mockFetch.mockResolvedValue({ ok: true, status: 200, json: async () => ({ profile }) });

        expect(await updateProfileSettings({ firstName: 'Name' })).toEqual(profile as any);
        expect(mockFetch.mock.calls[0][0]).toContain('/settings/profile');
    });

    it('surfaces per-field validation errors so the form can point at the field', async () => {
        mockFetch.mockResolvedValue({
            ok: false,
            status: 400,
            json: async () => ({
                error: 'firstName: firstName must be max 100 characters',
                details: [
                    { field: 'firstName', message: 'firstName must be max 100 characters', code: 'too_big', max: 100 },
                    { field: 'timezone', message: 'Invalid IANA timezone name', code: 'custom' },
                ],
            }),
        });

        const error = await updateProfileSettings({ firstName: 'x' }).catch((e) => e);
        expect(error).toBeInstanceOf(ProfileSaveError);
        expect(error.status).toBe(400);
        expect(error.fields).toEqual({
            firstName: { code: 'too_big', max: 100 },
            timezone: { code: 'custom', max: undefined },
        });
    });

    it('still rejects with no field details when the body is not JSON', async () => {
        mockFetch.mockResolvedValue({ ok: false, status: 403, json: async () => { throw new Error('not json'); } });

        const error = await updateProfileSettings({ firstName: 'x' }).catch((e) => e);
        expect(error).toBeInstanceOf(ProfileSaveError);
        expect(error.status).toBe(403);
        expect(error.fields).toEqual({});
    });
});
