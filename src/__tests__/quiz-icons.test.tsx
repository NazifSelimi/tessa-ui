import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import QuizIcon from '@/features/quiz/QuizIcon';
import { BUDGETS, QUESTIONS, ROUTINE_STEPS } from '@/features/quiz/quizConfig';

describe('quiz icons', () => {
  const names = [...QUESTIONS.flatMap((q) => q.options.map((o) => o.key)), ...ROUTINE_STEPS, 'budgetAny', ...BUDGETS.map((b) => b.key)];

  it.each(names)('draws an icon for %s', (name) => {
    const { container } = render(<QuizIcon name={name} />);
    expect(container.querySelector('svg')?.childElementCount).toBeGreaterThan(0);
  });
});
