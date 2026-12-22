import { cliArguments, parseCommand } from './args';

const job = {
  video: 'in.mp4',
  config: null,
  useDefaultConfig: true,
  project: null,
  cues: null,
  start: null,
  end: null,
};

describe('cliArguments', () => {
  it('returns what follows --cli, wherever Electron puts it', () => {
    expect(cliArguments(['app.exe'])).toBeNull();
    expect(cliArguments(['app.exe', '--cli'])).toEqual([]);
    expect(cliArguments(['electron', '.', '--cli', 'probe', 'a b.mp4'])).toEqual([
      'probe',
      'a b.mp4',
    ]);
  });
});

describe('parseCommand', () => {
  it('shows the help without a command, or when asked', () => {
    for (const args of [[], ['help'], ['--help'], ['render', '-h']]) {
      expect(parseCommand(args)).toEqual({ name: 'help' });
    }
  });

  it('reads the options of each command', () => {
    expect(parseCommand(['check', 'in.mp4'])).toEqual({ name: 'check', job });
    expect(parseCommand(['settings', '--config', 'Shorts'])).toEqual({
      name: 'settings',
      config: 'Shorts',
      useDefaultConfig: true,
    });
    expect(
      parseCommand(['frame', 'in.mp4', '--at', '1, 2.5', '--out', 'f', '--guides', '--start=3']),
    ).toEqual({
      name: 'frame',
      job: { ...job, start: 3 },
      at: [1, 2.5],
      out: 'f',
      guides: true,
      asIs: false,
      overwrite: false,
    });
    expect(
      parseCommand([
        'render',
        '--out',
        'v.mp4',
        'in.mp4',
        '--encoder',
        'cpu',
        '--no-config',
        '--overwrite',
      ]),
    ).toEqual({
      name: 'render',
      job: { ...job, useDefaultConfig: false },
      out: 'v.mp4',
      encoder: 'cpu',
      overwrite: true,
    });
    expect(parseCommand(['transcribe', 'in.mp4', '--tracks', '0,2', '--language', 'fr'])).toEqual({
      name: 'transcribe',
      video: 'in.mp4',
      language: 'fr',
      tracks: [0, 2],
      out: null,
      overwrite: false,
    });
  });

  it.each([
    [['nope'], /Unknown command "nope"/],
    [['probe'], /path of a video/],
    [['probe', 'my', 'clip.mp4'], /Unexpected argument "clip.mp4"/],
    [['configs', 'x'], /Unexpected argument "x"/],
    [['render', 'in.mp4'], /--out is required/],
    [
      ['render', 'in.mp4', '--out', 'v.mp4', '--encoder', 'gpu'],
      /--encoder must be one of auto, cpu/,
    ],
    [['render', 'in.mp4', '--output', 'v.mp4'], /--output/],
    [['frame', 'in.mp4', '--out', 'f'], /--at is required/],
    [['frame', 'in.mp4', '--out', 'f', '--at', '1,,2'], /--at must be a number/],
    [['check', 'in.mp4', '--start', 'soon'], /--start must be a number/],
    [['check', 'in.mp4', '--config', 'a', '--no-config'], /either --config or --no-config/],
    [['transcribe', 'in.mp4', '--tracks', 'mic'], /--tracks must be track numbers/],
    [['transcribe', 'in.mp4', '--language', 'xx'], /--language must be one of/],
  ])('refuses %j', (args, message) => {
    expect(() => parseCommand(args)).toThrow(
      expect.objectContaining({
        code: 'INVALID_INPUT',
        message: expect.stringMatching(message) as string,
      }),
    );
  });
});
