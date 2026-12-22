export interface RelaunchScriptOptions {
  /** The app's own process: the installer must not start before it is gone. */
  pid: number;
  version: string;
  installerPath: string;
  appPath: string;
  /** Switches the app was started with, handed to the new version. */
  appArgs: readonly string[];
  /** Ask for admin rights, when the user cannot write to the app's folder. */
  elevate: boolean;
  logPath: string;
}

/** Passed to the app only after a successful install. */
export const UPDATED_SWITCH = '--updated';

/** PowerShell single-quoted literal: nothing is expanded inside, a quote is doubled. */
export function psQuote(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/** `Start-Process` joins its arguments with spaces and does not quote them itself. */
function psArgument(value: string): string {
  return psQuote(/\s/.test(value) ? `"${value}"` : value);
}

/** Keep the switches (`--name=value`) of the running app, without a previous update's marker. */
export function relaunchArgs(argv: readonly string[]): string[] {
  return argv.filter((a) => a.startsWith('--') && a !== UPDATED_SWITCH);
}

/**
 * PowerShell script that waits for the app to exit, runs the installer silently behind a small
 * progress window, then starts the app again, even after a failure. electron-updater's own
 * `quitAndInstall` cannot do this: the assisted NSIS installer ignores `--force-run`, and a silent
 * install shows nothing for about a minute.
 */
export function buildRelaunchScript(options: RelaunchScriptOptions): string {
  const { pid, version, installerPath, appPath, appArgs, elevate, logPath } = options;
  const title = `Installing ClipReframe ${version}`;
  const failure = `ClipReframe could not be updated to ${version}. The installed version will open again.`;
  const startApp = (args: readonly string[]): string =>
    `Start-Process -FilePath ${psQuote(appPath)}` +
    (args.length > 0 ? ` -ArgumentList ${args.map(psArgument).join(',')}` : '');

  return [
    `Start-Transcript -Path ${psQuote(logPath)} -Force | Out-Null`,
    `try { Wait-Process -Id ${pid} -Timeout 60 -ErrorAction Stop } catch { }`,
    'Add-Type -AssemblyName System.Windows.Forms, System.Drawing',
    '[System.Windows.Forms.Application]::EnableVisualStyles()',
    '$form = New-Object System.Windows.Forms.Form',
    `$form.Text = ${psQuote(title)}`,
    '$form.ClientSize = New-Object System.Drawing.Size(380, 96)',
    "$form.StartPosition = 'CenterScreen'",
    "$form.FormBorderStyle = 'FixedDialog'",
    '$form.ControlBox = $false',
    // Windows refuses the foreground to a background process, so the window has to float.
    '$form.TopMost = $true',
    '$label = New-Object System.Windows.Forms.Label',
    `$label.Text = ${psQuote(`${title}. It opens again when this is done.`)}`,
    '$label.SetBounds(16, 16, 348, 34)',
    '$bar = New-Object System.Windows.Forms.ProgressBar',
    "$bar.Style = 'Marquee'",
    '$bar.SetBounds(16, 58, 348, 18)',
    '$form.Controls.AddRange(@($label, $bar))',
    '$form.Show()',
    '$code = 1',
    'try {',
    `  $setup = Start-Process -FilePath ${psQuote(installerPath)} -ArgumentList '--updated','/S' -PassThru${elevate ? ' -Verb RunAs' : ''}`,
    // Without reading the handle first, ExitCode stays empty once the process is gone.
    '  $null = $setup.Handle',
    '  while (-not $setup.HasExited) { [System.Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 50 }',
    '  $code = $setup.ExitCode',
    '} catch { Write-Output $_ }',
    '$form.Close()',
    'Write-Output "Installer exit code: $code"',
    'if ($code -eq 0) {',
    `  Remove-Item -LiteralPath ${psQuote(installerPath)} -ErrorAction SilentlyContinue`,
    `  ${startApp([...appArgs, UPDATED_SWITCH])}`,
    '} else {',
    `  [System.Windows.Forms.MessageBox]::Show(${psQuote(failure)}, 'ClipReframe') | Out-Null`,
    `  ${startApp(appArgs)}`,
    '}',
    'Stop-Transcript | Out-Null',
    '',
  ].join('\r\n');
}
