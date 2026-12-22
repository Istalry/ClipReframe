import { updateStateSchema } from './state';

describe('updateStateSchema', () => {
  it('rejects a state without its version', () => {
    expect(updateStateSchema.safeParse({ status: 'idle' }).success).toBe(true);
    expect(updateStateSchema.safeParse({ status: 'ready' }).success).toBe(false);
  });
});
