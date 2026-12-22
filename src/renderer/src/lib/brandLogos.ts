import type { WatermarkPlatform } from '@shared/types';

export interface BrandLogo {
  name: string;
  color: string;
  /** Darker brand colour that keeps white text readable on top of it. */
  background: string;
  /** Visible part of the 24×24 drawing. */
  box: { x: number; y: number; width: number; height: number };
  path: string;
  /** Part that is white in the colour logo and see-through in the one-colour logo. */
  cutout?: string;
}

/** Shapes from Simple Icons (CC0). The logos are trademarks of Google LLC and Twitch Interactive. */
export const BRAND_LOGOS: Record<WatermarkPlatform, BrandLogo> = {
  youtube: {
    name: 'YouTube',
    color: '#ff0033',
    background: '#d4002a',
    box: { x: 0, y: 3, width: 24, height: 18 },
    path: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
    cutout: 'M9.545 15.568V8.432L15.818 12z',
  },
  twitch: {
    name: 'Twitch',
    color: '#a970ff',
    background: '#7a2ff0',
    box: { x: 1, y: 0, width: 22, height: 24 },
    path: 'M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z',
  },
};
