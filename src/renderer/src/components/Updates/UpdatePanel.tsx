import type { ReactNode } from 'react';

import { useUpdateStore } from '../../store/updates';
import { Button } from '../ui/Button';
import { Field, Toggle } from '../ui/Field';

/** Foot of the left sidebar: running version, manual check and the automatic-check setting. */
export function UpdatePanel(): ReactNode {
  const version = useUpdateStore((s) => s.info?.currentVersion);
  const update = useUpdateStore((s) => s.update);
  const dismissed = useUpdateStore((s) => s.dismissed);
  const checking = useUpdateStore((s) => s.checking);
  const autoCheck = useUpdateStore((s) => s.autoCheck);
  const check = useUpdateStore((s) => s.check);
  const reveal = useUpdateStore((s) => s.reveal);
  const setAutoCheck = useUpdateStore((s) => s.setAutoCheck);

  return (
    <section aria-labelledby="updates-title" className="border-border shrink-0 border-t pt-3">
      <h2 id="updates-title" className="text-[11px] font-semibold tracking-wider uppercase">
        Updates
      </h2>
      <div className="flex min-h-8 items-center justify-between gap-2">
        <span className="text-muted text-xs">Version {version ?? '…'}</span>
        {update.status === 'idle' && (
          <Button
            size="sm"
            variant="ghost"
            disabled={checking}
            onClick={() => {
              void check({ manual: true });
            }}
          >
            {checking ? 'Checking…' : 'Check now'}
          </Button>
        )}
        {/* The banner speaks for itself while it is visible. */}
        {update.status !== 'idle' && dismissed && (
          <Button size="sm" onClick={reveal}>
            Show {update.version}
          </Button>
        )}
      </div>
      <Field label="Check automatically" inline>
        <Toggle
          checked={autoCheck}
          onChange={setAutoCheck}
          label="Check for updates automatically"
        />
      </Field>
      <p className="text-muted text-[11px]">
        Asks GitHub for the latest version at start, then once a day.
      </p>
    </section>
  );
}
