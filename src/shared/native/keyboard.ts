import { isNativeApp } from './platform';

/**
 * Makes typing in the app behave like an app, not a web page:
 * - no zooming in when a field is tapped (iPhone zooms into text under 16px
 *   and does not zoom back out), so the page keeps its size;
 * - the app shrinks above the keyboard (Keyboard resize "native" in
 *   capacitor.config.ts) and the field you type in is scrolled into view.
 * - the iPhone keyboard shows its ↑ ↓ Done bar, and Return jumps to the next
 *   field (the last field's Return still submits the form).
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

  document.addEventListener('keydown', focusNextFieldOnReturn);

  void import('@capacitor/keyboard').then(({ Keyboard }) => {
    void Keyboard.setAccessoryBarVisible({ isVisible: true }).catch(() => undefined);
    void Keyboard.addListener('keyboardDidShow', () => {
      const field = document.activeElement;
      if (field instanceof HTMLElement && field !== document.body) {
        field.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
  }).catch(() => undefined);
}

const FIELD_SELECTOR = [
  'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([disabled]):not([readonly])',
  'textarea:not([disabled]):not([readonly])',
].join(',');

function focusNextFieldOnReturn(event: KeyboardEvent): void {
  if (event.key !== 'Enter' || event.isComposing) return;
  const field = event.target;
  if (!(field instanceof HTMLInputElement)) return; // textareas keep new lines
  if (field.closest('.ant-select')) return; // Return picks the highlighted option

  const form = field.form ?? field.closest('form');
  if (!form) return;

  const fields = Array.from(form.querySelectorAll<HTMLElement>(FIELD_SELECTOR))
    .filter((el) => el.offsetParent !== null);
  const next = fields[fields.indexOf(field) + 1];
  if (!next) return; // last field: let Return submit

  event.preventDefault();
  next.focus();
}
