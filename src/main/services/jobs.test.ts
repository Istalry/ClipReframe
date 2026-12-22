import { JobRegistry } from './jobs';

describe('JobRegistry', () => {
  it('aborts a cancelled job', () => {
    const jobs = new JobRegistry();
    const signal = jobs.start('a');
    expect(jobs.cancel('a')).toBe(true);
    expect(signal.aborted).toBe(true);
    expect(jobs.cancel('a')).toBe(false);
  });

  it('reports user jobs until they have really finished', () => {
    const jobs = new JobRegistry();
    jobs.start('proxy');
    expect(jobs.hasUserJob()).toBe(false);
    jobs.startUserJob('export');
    expect(jobs.hasUserJob()).toBe(true);
    jobs.cancelAll();
    expect(jobs.hasUserJob()).toBe(true);
    jobs.finish('export');
    expect(jobs.hasUserJob()).toBe(false);
  });
});
