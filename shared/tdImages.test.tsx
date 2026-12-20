import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { tdCardBackUrl, tdImageConfigurationError, tdImageUrl, useTdImage } from './tdImages';

const config = { baseUrl: 'https://art.example/assets/', folder: '/images/' };

describe('td-images URLs', () => {
  it('builds slash paths from dash-separated IDs and the default card back', () => {
    expect(tdImageUrl('us-zt-050', config)).toBe('https://art.example/assets/images/us/zt/050.jpg');
    expect(tdImageUrl('us-back', config)).toBe('https://art.example/assets/images/us/back.jpg');
    expect(tdCardBackUrl(config)).toBe('https://art.example/assets/images/back/default.jpg');
  });

  it('encodes path segments without treating other characters as separators', () => {
    expect(tdImageUrl('us-zt/one ?-050', config)).toBe(
      'https://art.example/assets/images/us/zt%2Fone%20%3F/050.jpg',
    );
  });

  it.each([undefined, '', '   '])('does not request empty IDs or unconfigured sources (%j)', (id) => {
    expect(tdImageUrl(id, config)).toBeNull();
    expect(tdImageUrl('us-zt-050', {})).toBeNull();
    expect(tdCardBackUrl({})).toBeNull();
  });

  it('rejects non-HTTP image hosts', () => {
    expect(tdImageConfigurationError({ baseUrl: 'javascript:alert(1)', folder: 'art' })).toContain('HTTP(S)');
  });
});

describe('useTdImage', () => {
  it('loads the primary image, falls back on error, and reports when both fail', () => {
    const { result } = renderHook(() => useTdImage('td-d-004', { fallbackId: 'back-default', config }));

    expect(result.current.src).toBe('https://art.example/assets/images/td/d/004.jpg');
    expect(result.current.status).toBe('loading');
    act(() => result.current.onLoad());
    expect(result.current.status).toBe('loaded');

    act(() => result.current.onError());
    expect(result.current.src).toBe('https://art.example/assets/images/back/default.jpg');
    expect(result.current.usingFallback).toBe(true);

    act(() => result.current.onError());
    expect(result.current.src).toBeNull();
    expect(result.current.status).toBe('error');
  });

  it('reports unconfigured images without trying a fallback', () => {
    const { result } = renderHook(() => useTdImage('td-d-004', { fallbackId: 'back-default', config: {} }));
    expect(result.current.src).toBeNull();
    expect(result.current.status).toBe('unconfigured');
  });
});
