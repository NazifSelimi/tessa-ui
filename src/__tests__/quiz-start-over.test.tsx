/** Editing answers updates the steps; "Start over" also forgets the saved answers, so they do not come back on the next visit. */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import i18n from '@/i18n';
import { store } from '@/store';
import HairSurveyPage from '@/pages/HairSurveyPage';
import { loadHairProfile, saveHairProfile } from '@/shared/utils/hairProfile';

const open = () => render(<Provider store={store}><MemoryRouter><HairSurveyPage /></MemoryRouter></Provider>);

it('adds the scalp step when an edited answer asks for it', async () => {
  await i18n.changeLanguage('en');
  saveHairProfile({ pattern: ['wavy'] }, ['shampoo', 'condition', 'leave_in'], null);
  open();
  const next = () => userEvent.click(screen.getByRole('button', { name: /Next|Skip/ }));
  for (let i = 0; i < 4; i += 1) await next();
  await userEvent.click(screen.getByRole('checkbox', { name: /Oily roots/ }));
  await next();
  await next();
  expect(screen.getByRole('checkbox', { name: /Scalp treatment/ })).toBeChecked();
});

it('forgets the saved answers', async () => {
  await i18n.changeLanguage('en');
  saveHairProfile({ pattern: ['wavy'] }, ['shampoo'], null);
  const first = open();
  expect(screen.getByRole('checkbox', { name: /Wavy/ })).toBeChecked();
  await userEvent.click(screen.getByRole('button', { name: /Start over/ }));
  expect(loadHairProfile()).toBeNull();
  first.unmount();

  open();
  expect(screen.getByRole('checkbox', { name: /Wavy/ })).not.toBeChecked();
});
