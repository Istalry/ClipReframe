import { AlertTriangle, ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';

import type { WatermarkPlatform, WatermarkStyle } from '@shared/types';
import type { WatermarkIssue } from '@shared/watermark/placement';
import {
  WATERMARK_OPACITY_MIN,
  WATERMARK_PLATFORMS,
  WATERMARK_SIZE,
  WATERMARK_STYLES,
  WATERMARK_TEXT_MAX,
} from '@shared/watermark/schema';

import { useWatermark } from '../../hooks/useWatermark';
import { BRAND_LOGOS } from '../../lib/brandLogos';
import { useAppStore } from '../../store/app';
import { useProjectStore } from '../../store/project';
import { Button } from '../ui/Button';
import { Field, SectionTitle, Slider, TextInput, Toggle } from '../ui/Field';

const STYLE_LABELS: Record<WatermarkStyle, string> = {
  classic: 'Classic',
  pill: 'Pill',
  badge: 'Badge',
  card: 'Card',
  mono: 'Mono',
};

const PLACEHOLDERS: Record<WatermarkPlatform, string> = {
  youtube: '@yourchannel',
  twitch: 'yourchannel',
};

const ISSUES: Record<WatermarkIssue, string> = {
  cut: 'Too wide for the video. Use a smaller size or a shorter name.',
  covered: 'TikTok and Shorts may cover it. Move it, or make it smaller.',
};

const percent = (value: number): string => `${Math.round(value * 100)}%`;

function ChannelRow({ platform }: { platform: WatermarkPlatform }): ReactNode {
  const channel = useProjectStore((s) => s.settings.watermark[platform]);
  const update = useProjectStore((s) => s.updateWatermarkChannel);
  const { name, box, path, color } = BRAND_LOGOS[platform];
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between py-1">
        <span className="flex items-center gap-2 text-xs">
          <svg
            aria-hidden
            width={18}
            height={14}
            viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
          >
            <path d={path} fill={color} />
          </svg>
          {name}
        </span>
        <Toggle
          label={`Show ${name} name`}
          checked={channel.enabled}
          onChange={(enabled) => {
            update(platform, { enabled });
          }}
        />
      </div>
      {channel.enabled && (
        <TextInput
          label={`${name} name`}
          value={channel.text}
          placeholder={PLACEHOLDERS[platform]}
          maxLength={WATERMARK_TEXT_MAX}
          onChange={(text) => {
            update(platform, { text });
          }}
        />
      )}
    </div>
  );
}

function StylePicker(): ReactNode {
  const style = useProjectStore((s) => s.settings.watermark.style);
  const update = useProjectStore((s) => s.updateWatermark);
  const step = (offset: number): void => {
    const count = WATERMARK_STYLES.length;
    const next = WATERMARK_STYLES[(WATERMARK_STYLES.indexOf(style) + offset + count) % count];
    if (next) {
      update({ style: next });
    }
  };
  return (
    <div role="group" aria-label="Watermark style" className="flex flex-col gap-1 py-1">
      <span className="text-muted text-xs">Style</span>
      <div className="flex items-center gap-2">
        <Button
          aria-label="Previous style"
          icon={<ChevronLeft size={14} />}
          onClick={() => {
            step(-1);
          }}
        />
        <span aria-live="polite" className="flex-1 text-center text-sm">
          {STYLE_LABELS[style]}
        </span>
        <Button
          aria-label="Next style"
          icon={<ChevronRight size={14} />}
          onClick={() => {
            step(1);
          }}
        />
      </div>
    </div>
  );
}

/** Channel names burned into the clip: which ones, how they look and where they sit. */
export function WatermarkPanel(): ReactNode {
  const settings = useProjectStore((s) => s.settings.watermark);
  const update = useProjectStore((s) => s.updateWatermark);
  const showCoveredAreas = useAppStore((s) => s.showCoveredAreas);
  const setShowCoveredAreas = useAppStore((s) => s.setShowCoveredAreas);
  const watermark = useWatermark();
  const enabled = settings.youtube.enabled || settings.twitch.enabled;

  return (
    <div className="flex flex-col gap-1">
      <SectionTitle>Watermark</SectionTitle>
      {WATERMARK_PLATFORMS.map((platform) => (
        <ChannelRow key={platform} platform={platform} />
      ))}
      {!enabled && (
        <p className="text-muted text-xs">
          Show your channel name on the clip, so re-posted copies still lead to you.
        </p>
      )}
      {enabled && (
        <>
          {!watermark && (
            <p className="text-muted text-xs">Type your channel name to see it in the preview.</p>
          )}
          <StylePicker />
          <Field
            label="Vertical position"
            hint="Drag the watermark in the preview, or use the slider."
          >
            <Slider
              value={settings.positionY}
              min={0}
              max={1}
              step={0.01}
              format={percent}
              onChange={(positionY) => {
                update({ positionY });
              }}
            />
          </Field>
          <Field label="Size">
            <Slider
              value={settings.size}
              min={WATERMARK_SIZE.min}
              max={WATERMARK_SIZE.max}
              onChange={(size) => {
                update({ size });
              }}
            />
          </Field>
          <p role="status" className="flex items-start gap-1 text-xs text-yellow-400">
            {watermark?.issue && (
              <>
                <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                {ISSUES[watermark.issue]}
              </>
            )}
          </p>
          <Field label="Opacity">
            <Slider
              value={settings.opacity}
              min={WATERMARK_OPACITY_MIN}
              max={1}
              step={0.05}
              format={percent}
              onChange={(opacity) => {
                update({ opacity });
              }}
            />
          </Field>
          <div className="flex items-center justify-between gap-3 py-1">
            <span className="text-muted text-xs">Move every 5 seconds</span>
            <Toggle
              label="Move every 5 seconds"
              checked={settings.move}
              onChange={(move) => {
                update({ move });
              }}
            />
          </div>
          {settings.move && (
            <p className="text-muted text-[11px]">
              Changes height during the clip, which makes it harder to crop or blur out.
            </p>
          )}
          <div className="flex items-center justify-between gap-3 py-1">
            <span className="text-muted text-xs">Show areas covered by TikTok and Shorts</span>
            <Toggle
              label="Show areas covered by TikTok and Shorts"
              checked={showCoveredAreas}
              onChange={setShowCoveredAreas}
            />
          </div>
          {showCoveredAreas && (
            <p className="text-muted text-[11px]">In the preview only, never in the export.</p>
          )}
        </>
      )}
    </div>
  );
}
