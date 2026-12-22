import { buildRelaunchScript, psQuote, relaunchArgs } from './relaunch-script';

describe('relaunch script', () => {
  const options = {
    pid: 42,
    version: '0.3.0',
    installerPath: "C:\\Users\\Zoé O'Neil\\AppData\\pending\\setup.exe",
    appPath: 'D:\\My Apps\\ClipReframe\\ClipReframe.exe',
    appArgs: ['--update-feed=http://127.0.0.1:1', '--user-data-dir=D:\\My Data'],
    elevate: false,
    logPath: 'C:\\log.txt',
  };

  it('doubles quotes in literals', () => {
    expect(psQuote("a'b")).toBe("'a''b'");
  });

  it('keeps switches and drops the previous update marker', () => {
    expect(relaunchArgs(['--updated', 'clip.mp4', '--lang=fr', '-x'])).toEqual(['--lang=fr']);
  });

  it('waits for the app, installs, then restarts it with its switches', () => {
    const script = buildRelaunchScript(options);
    expect(script).toContain('Wait-Process -Id 42');
    expect(script).toContain(
      "-FilePath 'C:\\Users\\Zoé O''Neil\\AppData\\pending\\setup.exe' -ArgumentList '--updated','/S' -PassThru",
    );
    expect(script).not.toContain('RunAs');
    const start = "Start-Process -FilePath 'D:\\My Apps\\ClipReframe\\ClipReframe.exe'";
    const args = `'--update-feed=http://127.0.0.1:1','"--user-data-dir=D:\\My Data"'`;
    expect(script).toContain(`${start} -ArgumentList ${args},'--updated'`);
    // After a failure the old version opens again, without claiming an update.
    expect(script).toContain(`${start} -ArgumentList ${args}\r\n}`);
  });

  it('asks for admin rights only when told to, and copes with no switches', () => {
    const script = buildRelaunchScript({ ...options, elevate: true, appArgs: [] });
    expect(script).toContain('-PassThru -Verb RunAs');
    expect(script).toContain("ClipReframe.exe' -ArgumentList '--updated'");
    expect(script).toContain("ClipReframe.exe'\r\n}");
  });
});
