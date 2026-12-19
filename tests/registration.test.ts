import { describe, expect, it } from 'vitest';

import { registrationGate } from '../src/lib/server/registration';

describe('registrationGate', () => {
it('falls back to the environment when the store has no opinion', () => {
expect(registrationGate(undefined, 'letmein')).toEqual({ mode: 'invite', code: 'letmein' });
expect(registrationGate(null, '')).toEqual({ mode: 'open', code: '' });
expect(registrationGate(undefined, undefined)).toEqual({ mode: 'open', code: '' });
});

it('lets the store reopen registration while the environment still has a code', () => {
expect(registrationGate({ mode: 'open' }, 'letmein')).toEqual({ mode: 'open', code: '' });
});

it('requires the stored code in invite mode', () => {
expect(registrationGate({ mode: 'invite', code: '  friends  ' }, '')).toEqual({
mode: 'invite',
code: 'friends'
});
});

it('treats an invite mode with no code as open rather than locking everyone out', () => {
expect(registrationGate({ mode: 'invite', code: '   ' }, 'letmein')).toEqual({
mode: 'open',
code: ''
});
});
});
