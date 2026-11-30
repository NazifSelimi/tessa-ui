import { isNativeApp } from './platform';

/**
 * Makes typing in the app behave like an app, not a web page:
 * - no zooming in when a field is tapped (iPhone zooms into text under 16px
 *   and does not zoom back out), so the page keeps its size;
 * - the app shrinks above the keyboard (Keyboard resize "native" in
 *   capacitor.config.ts) and the field you type in is scrolled into view.
 * Does nothing in a normal browser.
 */
export function setupNativeKeyboard(): void {
  if (!isNativeApp()) return;

  document.documentElement.classList.add('native-app');

  const viewport = document.querySelector('meta[name="viewport"]');
  viewport?.setAttribute(
    'content',
    'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover',
  );

  void import('@capacitor/keyboard').then(({ Keyboard }) => {
    void Keyboard.addListener('keyboardDidShow', () => {
      const field = document.activeElement;
      if (field instanceof HTMLElement && field !== document.body) {
        field.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
  }).catch(() => undefined);
}
