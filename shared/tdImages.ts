import { useState } from 'react';

export interface TdImageConfig {
  baseUrl?: string;
  folder?: string;
}

export type TdImageStatus = 'loading' | 'loaded' | 'error' | 'unconfigured';

export function getTdImageConfig(): TdImageConfig {
  return {
    baseUrl: import.meta.env.VITE__TD_BASE_URL,
    folder: import.meta.env.VITE__TD_IMAGES,
  };
}

export function tdImageConfigurationError(config: TdImageConfig = getTdImageConfig()): string | null {
  if (!config.baseUrl?.trim() || !config.folder?.trim())
    return 'Set VITE__TD_BASE_URL and VITE__TD_IMAGES to load illustrative artwork. Text cards still work.';
  try {
    const url = new URL(config.baseUrl);
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Unsupported image URL protocol.');
  } catch {
    return 'VITE__TD_BASE_URL must be a public HTTP(S) URL. Text cards still work.';
  }
  return null;
}

function normalizedRoot(config: TdImageConfig): string | null {
  if (tdImageConfigurationError(config)) return null;
  return `${config.baseUrl?.replace(/\/+$/, '')}/${config.folder?.replace(/^\/+|\/+$/g, '')}`;
}

export function tdImageUrl(
  imageId: string | undefined,
  config: TdImageConfig = getTdImageConfig(),
): string | null {
  const id = imageId?.trim();
  const root = normalizedRoot(config);
  if (!id || !root) return null;
  const path = id.split('-').map(encodeURIComponent).join('/');
  return `${root}/${path}.jpg`;
}

export function tdCardBackUrl(config: TdImageConfig = getTdImageConfig()): string | null {
  const root = normalizedRoot(config);
  return root ? `${root}/back/default.jpg` : null;
}

type UseTdImageOptions = {
  fallbackId?: string;
  config?: TdImageConfig;
};

type ImageState = {
  key: string;
  failed: string[];
  loaded: string | null;
};

/**
 * Resolves a td-images ID and tracks load/error state, optionally trying a fallback ID.
 * The returned source is available immediately so callers can render it without a preload delay.
 */
export function useTdImage(imageId: string | undefined, options: UseTdImageOptions = {}) {
  const config = options.config ?? getTdImageConfig();
  const primary = tdImageUrl(imageId, config);
  const fallback = tdImageUrl(options.fallbackId, config);
  const key = `${primary ?? ''}\u0000${fallback ?? ''}`;
  const [state, setState] = useState<ImageState>({ key: '', failed: [], loaded: null });
  const failed = state.key === key ? state.failed : [];
  const src =
    primary && !failed.includes(primary)
      ? primary
      : primary && fallback && fallback !== primary && !failed.includes(fallback)
        ? fallback
        : null;
  const status: TdImageStatus = !primary
    ? 'unconfigured'
    : !src
      ? 'error'
      : state.key === key && state.loaded === src
        ? 'loaded'
        : 'loading';

  function onLoad() {
    if (!src) return;
    setState((previous) => ({
      key,
      failed: previous.key === key ? previous.failed : [],
      loaded: src,
    }));
  }

  function onError() {
    if (!src) return;
    setState((previous) => {
      const current = previous.key === key ? previous : { key, failed: [], loaded: null };
      return { ...current, failed: [...new Set([...current.failed, src])], loaded: null };
    });
  }

  return { src, status, usingFallback: src !== null && src === fallback && src !== primary, onLoad, onError };
}
