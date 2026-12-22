import { fireEvent, render, screen } from '@testing-library/react';

import { createDefaultSettings } from '@shared/presets/schema';
import type { WatermarkSettings } from '@shared/types';

import { useAppStore } from '../../store/app';
import { useProjectStore } from '../../store/project';

import { WatermarkPanel } from './WatermarkPanel';

vi.mock('../../api', () => ({ invoke: vi.fn(), subscribe: vi.fn(), getPathForFile: vi.fn() }));
// jsdom has no canvas: stand in for a drawing as wide as the text is long.
vi.mock('../../lib/watermark', () => ({
  drawWatermark: ({ youtube }: WatermarkSettings) =>
    youtube.enabled && youtube.text ? { width: youtube.text.length * 60, height: 120 } : null,
}));

const watermark = (): WatermarkSettings => useProjectStore.getState().settings.watermark;

const show = (patch: Partial<WatermarkSettings> = {}): void => {
  const settings = createDefaultSettings();
  useProjectStore.setState({
    settings: {
      ...settings,
      watermark: { ...settings.watermark, youtube: { enabled: true, text: '@jane' }, ...patch },
    },
    dirty: false,
  });
  render(<WatermarkPanel />);
};

beforeEach(() => {
  useAppStore.setState({ showCoveredAreas: false });
});

describe('WatermarkPanel', () => {
  it('shows only the two switches until one is on', () => {
    show({ youtube: { enabled: false, text: '' } });
    expect(screen.queryByText('Style')).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: 'Show Twitch name' }));
    expect(watermark().twitch.enabled).toBe(true);
    expect(screen.getByText(/Type your channel name/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Twitch name' }), {
      target: { value: 'jane' },
    });
    expect(watermark().twitch.text).toBe('jane');
    expect(useProjectStore.getState().dirty).toBe(true);
  });

  it('goes through the styles in both directions and wraps around', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Next style' }));
    expect(watermark().style).toBe('pill');
    fireEvent.click(screen.getByRole('button', { name: 'Previous style' }));
    fireEvent.click(screen.getByRole('button', { name: 'Previous style' }));
    expect(watermark().style).toBe('mono');
    expect(screen.getByText('Mono')).toBeInTheDocument();
  });

  it('warns when the apps would cover it, or when it does not fit', () => {
    show({ positionY: 0.95 });
    expect(screen.getByRole('status')).toHaveTextContent('TikTok and Shorts may cover it');
    fireEvent.change(screen.getByRole('textbox', { name: 'YouTube name' }), {
      target: { value: '@a-very-long-channel-name' },
    });
    expect(screen.getByRole('status')).toHaveTextContent('Too wide for the video');
  });

  it('says nothing in the clear area', () => {
    show();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('keeps the covered areas out of the configuration', () => {
    show();
    fireEvent.click(screen.getByRole('switch', { name: /areas covered/ }));
    expect(useAppStore.getState().showCoveredAreas).toBe(true);
    expect(useProjectStore.getState().dirty).toBe(false);
  });
});
