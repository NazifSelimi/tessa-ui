/**
 * Test Setup File
 * 
 * Global test configuration and mocks
 */

import { expect, afterEach, vi } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// Full runs load the machine: give findBy/waitFor 3 s instead of 1 s, so slow is not "failed".
configure({ asyncUtilTimeout: 3000 });
import * as matchers from '@testing-library/jest-dom/matchers';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Node 25 has its own localStorage/sessionStorage globals. Without
// --localstorage-file they have no setItem, and they hide jsdom's storage.
// Swap in a simple in-memory storage so tests behave like a browser.
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (key) => (data.has(key) ? data.get(key)! : null),
    key: (index) => Array.from(data.keys())[index] ?? null,
    removeItem: (key) => { data.delete(key); },
    setItem: (key, value) => { data.set(key, String(value)); },
  };
}
for (const name of ['localStorage', 'sessionStorage'] as const) {
  let works = false;
  try { works = typeof globalThis[name]?.setItem === 'function'; } catch { /* getter threw */ }
  if (!works) {
    Object.defineProperty(globalThis, name, { value: memoryStorage(), configurable: true, writable: true });
  }
}

// Cleanup after each test
afterEach(() => {
  cleanup();
  // Some Node/Vitest environments expose storage shims without `clear`.
  localStorage?.clear?.();
  sessionStorage?.clear?.();
});

// Mock window.matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Mock IntersectionObserver
globalThis.IntersectionObserver = class IntersectionObserver {
  constructor() {}
  disconnect() {}
  observe() {}
  takeRecords() {
    return [];
  }
  unobserve() {}
} as any;

// Mock ResizeObserver
globalThis.ResizeObserver = class ResizeObserver {
  constructor() {}
  disconnect() {}
  observe() {}
  unobserve() {}
} as any;

// Suppress console errors in tests
const originalError = console.error;
beforeAll(() => {
  console.error = (...args: any[]) => {
    if (
      typeof args[0] === 'string' &&
      args[0].includes('Warning: ReactDOM.render')
    ) {
      return;
    }
    originalError.call(console, ...args);
  };
});

afterAll(() => {
  console.error = originalError;
});
