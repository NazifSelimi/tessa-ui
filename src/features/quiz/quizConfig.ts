/**
 * Hair quiz questions.
 *
 * Every answer option maps to hair types (hair_types ids) and/or needs
 * (hair_concerns ids). The ids are fixed by the API migration
 * 2026_11_16_120000_extend_hair_quiz_taxonomy — keep them in sync.
 * Labels live in i18n under quiz.o.<option key> and quiz.q.<question id>.
 */

export type RoutineStep = 'shampoo' | 'condition' | 'leave_in' | 'scalp' | 'style';

export const ROUTINE_STEPS: RoutineStep[] = ['shampoo', 'condition', 'leave_in', 'scalp', 'style'];

/** hair_concerns ids */
export const NEED = {
  dryness: 1,
  frizz: 2,
  breakage: 3,
  hairLoss: 4,
  oiliness: 5,
  dandruff: 6,
  colorProtection: 7,
  volume: 8,
  brassyYellow: 9,
  brassyOrange: 10,
  brassyRed: 11,
  curlDefinition: 12,
  shine: 13,
  heatProtection: 14,
  bondRepair: 15,
  colorRefresh: 16,
  hold: 17,
  texture: 18,
} as const;

/** Unwanted tones, answered by toners. */
export const TONER_NEEDS: number[] = [NEED.brassyYellow, NEED.brassyOrange, NEED.brassyRed];

/** i18n key (quiz.need.<key>) for each need id, used to explain results. */
export const NEED_KEYS: Record<number, string> = Object.fromEntries(
  Object.entries(NEED).map(([key, id]) => [id, key]),
);

/** hair_types ids */
export const HAIR_TYPE = { straight: 1, wavy: 2, curly: 3, coily: 4, fine: 5, thick: 6, normal: 7 } as const;

export const HAIR_TYPE_KEYS: Record<number, string> = Object.fromEntries(
  Object.entries(HAIR_TYPE).map(([key, id]) => [id, key]),
);

export interface QuizOption {
  /** Also the name of its icon in QuizIcon. */
  key: string;
  typeIds?: number[];
  needIds?: number[];
  /** "None of these": choosing it clears the others, and the other way round. */
  exclusive?: boolean;
}

export interface QuizQuestion {
  id: 'pattern' | 'thickness' | 'colour' | 'lengths' | 'scalp' | 'styling';
  multi: boolean;
  /** Needs at least one answer before Next. */
  required?: boolean;
  options: QuizOption[];
}

export const QUESTIONS: QuizQuestion[] = [
  {
    id: 'pattern',
    multi: true,
    required: true,
    options: [
      { key: 'straight', typeIds: [HAIR_TYPE.straight] },
      { key: 'wavy', typeIds: [HAIR_TYPE.wavy] },
      { key: 'curly', typeIds: [HAIR_TYPE.curly] },
      { key: 'coily', typeIds: [HAIR_TYPE.coily] },
    ],
  },
  {
    id: 'thickness',
    multi: false,
    options: [
      { key: 'fine', typeIds: [HAIR_TYPE.fine] },
      { key: 'normal', typeIds: [HAIR_TYPE.normal] },
      { key: 'thick', typeIds: [HAIR_TYPE.thick] },
    ],
  },
  {
    id: 'colour',
    multi: true,
    options: [
      { key: 'natural', exclusive: true },
      { key: 'coloured', needIds: [NEED.colorProtection] },
      { key: 'bleached', needIds: [NEED.bondRepair, NEED.colorProtection] },
      { key: 'yellowTones', needIds: [NEED.brassyYellow] },
      { key: 'orangeTones', needIds: [NEED.brassyOrange] },
      { key: 'redTones', needIds: [NEED.brassyRed] },
      { key: 'refreshColour', needIds: [NEED.colorRefresh] },
    ],
  },
  {
    id: 'lengths',
    multi: true,
    options: [
      { key: 'dryness', needIds: [NEED.dryness] },
      { key: 'frizz', needIds: [NEED.frizz] },
      { key: 'breakage', needIds: [NEED.breakage] },
      { key: 'dull', needIds: [NEED.shine] },
      { key: 'lengthsFine', exclusive: true },
    ],
  },
  {
    id: 'scalp',
    multi: true,
    options: [
      { key: 'oily', needIds: [NEED.oiliness] },
      { key: 'dandruff', needIds: [NEED.dandruff] },
      { key: 'hairLoss', needIds: [NEED.hairLoss] },
      { key: 'scalpFine', exclusive: true },
    ],
  },
  {
    id: 'styling',
    multi: true,
    options: [
      { key: 'heat', needIds: [NEED.heatProtection] },
      { key: 'volume', needIds: [NEED.volume] },
      { key: 'curls', needIds: [NEED.curlDefinition] },
      { key: 'hold', needIds: [NEED.hold] },
      { key: 'texture', needIds: [NEED.texture] },
      { key: 'noStyling', exclusive: true },
    ],
  },
];

export const BUDGETS = [
  { value: '0-800', key: 'budgetLow' },
  { value: '0-1500', key: 'budgetMid' },
] as const;

/**
 * "What colour is your hair?", asked right under the answers that make it matter.
 * `shades` are words in the colour masks' names, the closest shade first.
 */
export const HAIR_COLOURS = [
  { key: 'golden', swatch: '#d8a648', shades: ['dorato', 'golden'] },
  { key: 'copper', swatch: '#c4622d', shades: ['rame', 'copper'] },
  { key: 'red', swatch: '#a3222b', shades: ['rosso', 'red passion'] },
  { key: 'brown', swatch: '#5f3c2e', shades: ['cioccolato', 'chocolate'] },
  { key: 'black', swatch: '#1f1b1d', shades: ['black'] },
  { key: 'purple', swatch: '#6d3f8c', shades: ['viola', 'purple', 'lavanda'] },
  { key: 'pink', swatch: '#e57fa6', shades: ['rosa', 'pink', 'fucsia'] },
  { key: 'blue', swatch: '#2c62a8', shades: ['blue'] },
  { key: 'green', swatch: '#3f8a5a', shades: ['green'] },
] as const;

export type HairColour = (typeof HAIR_COLOURS)[number];

/** Answers to the colour question that open the hair colour choice. */
export const ASKS_HAIR_COLOUR = ['coloured', 'bleached', 'refreshColour'];

/** Chosen option keys per question; `hairColour` holds at most one HAIR_COLOURS key. */
export type QuizAnswers = Partial<Record<QuizQuestion['id'] | 'hairColour', string[]>>;

/** The chosen hair colour, as long as the answers still ask for one. */
export function answerHairColour(answers: QuizAnswers): HairColour | undefined {
  if (!answers.colour?.some((key) => ASKS_HAIR_COLOUR.includes(key))) return undefined;
  return HAIR_COLOURS.find((colour) => colour.key === answers.hairColour?.[0]);
}

/** Toggle an option, honouring single choice and "none of these" options. */
export function toggleOption(question: QuizQuestion, current: string[], key: string): string[] {
  const option = question.options.find((o) => o.key === key);
  if (!option) return current;
  if (!question.multi) return current.includes(key) ? [] : [key];
  if (current.includes(key)) return current.filter((k) => k !== key);
  if (option.exclusive) return [key];
  const exclusive = new Set(question.options.filter((o) => o.exclusive).map((o) => o.key));
  return [...current.filter((k) => !exclusive.has(k)), key];
}

function chosenOptions(answers: QuizAnswers): QuizOption[] {
  return QUESTIONS.flatMap((q) => q.options.filter((o) => answers[q.id]?.includes(o.key)));
}

export function answerTypeIds(answers: QuizAnswers): number[] {
  return [...new Set(chosenOptions(answers).flatMap((o) => o.typeIds ?? []))];
}

export function answerNeedIds(answers: QuizAnswers): number[] {
  const needs = chosenOptions(answers).flatMap((o) => o.needIds ?? []);
  // A colour mask only makes sense once we know the colour (or it was asked for).
  return [...new Set(answerHairColour(answers) ? [...needs, NEED.colorRefresh] : needs)];
}

/** Same rule as the API: wash + care + leave-in, plus scalp / styling when asked about. */
export function suggestedSteps(answers: QuizAnswers): RoutineStep[] {
  const needs = new Set(answerNeedIds(answers));
  const steps: RoutineStep[] = ['shampoo', 'condition', 'leave_in'];
  if ([NEED.oiliness, NEED.dandruff, NEED.hairLoss].some((id) => needs.has(id))) steps.push('scalp');
  if ([NEED.volume, NEED.curlDefinition, NEED.hold, NEED.texture].some((id) => needs.has(id))) steps.push('style');
  return steps;
}
