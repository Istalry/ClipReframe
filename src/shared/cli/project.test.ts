import { createDefaultSettings } from '../presets/schema';

import { cuesFileSchema, describeIssues, mergeSettings, projectFileSchema } from './project';

const problems = (patch: Record<string, unknown>): string[] => {
  const result = mergeSettings(createDefaultSettings(), patch);
  return result.ok ? [] : result.problems;
};

describe('mergeSettings', () => {
  it('changes only the values it is given', () => {
    const base = createDefaultSettings();
    const result = mergeSettings(base, {
      watermark: { youtube: { enabled: true, text: '@jane' }, size: 80 },
      outro: { path: 'cta.mp4' },
    });
    expect(result).toEqual({
      ok: true,
      settings: {
        ...base,
        watermark: { ...base.watermark, youtube: { enabled: true, text: '@jane' }, size: 80 },
        outro: { path: 'cta.mp4', mode: 'after' },
      },
    });
    expect(base.watermark.size).toBe(60);
  });

  it('removes an outro set by the configuration', () => {
    const base = { ...createDefaultSettings(), outro: { path: 'a.mp4', mode: 'after' as const } };
    expect(mergeSettings(base, { outro: null })).toMatchObject({ settings: { outro: null } });
  });

  it('names an unknown field and the ones that exist, at any depth', () => {
    expect(problems({ watermark: { colour: 'red' }, zoom: 2 })).toEqual([
      expect.stringMatching(/^watermark\.colour: unknown field \(known: youtube, twitch, style/),
      expect.stringMatching(/^zoom: unknown field/),
    ]);
    expect(problems({ outro: { file: 'a.mp4' } })).toEqual([
      'outro.file: unknown field (known: path, mode)',
    ]);
  });

  it('reports where an invalid value is', () => {
    expect(problems({ watermark: { size: 500 } })[0]).toMatch(/^watermark\.size: /);
    expect(problems({ watermark: 'on' })[0]).toMatch(/^watermark: /);
  });
});

describe('project files', () => {
  it('accepts an empty project and refuses unknown parts', () => {
    expect(projectFileSchema.parse({})).toEqual({});
    const result = projectFileSchema.safeParse({ watermark: {} });
    expect(result.success).toBe(false);
    expect(describeIssues(result.error!)[0]).toContain('file: ');
  });

  it('reads cues as a list or as printed by transcribe', () => {
    const cues = [{ start: 0, end: 1, text: 'Hi' }];
    expect(cuesFileSchema.parse(cues)).toEqual(cues);
    expect(cuesFileSchema.parse({ ok: true, command: 'transcribe', cues })).toEqual(cues);
    expect(cuesFileSchema.safeParse({ ok: true }).success).toBe(false);
  });
});
