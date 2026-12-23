import { describe, expect, it } from 'vitest';
import { hairColourShades, withHairColour } from '@/features/quiz/hairColourMask';
import type { Product, RecommendationResult, RecommendedProduct } from '@/types';
import { HAIR_COLOURS, NEED, QUESTIONS, answerHairColour, answerNeedIds, answerTypeIds, suggestedSteps, toggleOption } from '@/features/quiz/quizConfig';

const q = (id: string) => QUESTIONS.find((question) => question.id === id)!;

describe('hair quiz answers', () => {
  it('allows several answers and clears "none of these" when another is picked', () => {
    let scalp = toggleOption(q('scalp'), [], 'scalpFine');
    expect(scalp).toEqual(['scalpFine']);
    scalp = toggleOption(q('scalp'), scalp, 'oily');
    scalp = toggleOption(q('scalp'), scalp, 'dandruff');
    expect(scalp).toEqual(['oily', 'dandruff']);
    expect(toggleOption(q('scalp'), scalp, 'scalpFine')).toEqual(['scalpFine']);
    expect(toggleOption(q('scalp'), scalp, 'oily')).toEqual(['dandruff']);
  });

  it('keeps single-choice questions to one answer', () => {
    const thickness = toggleOption(q('thickness'), ['fine'], 'thick');
    expect(thickness).toEqual(['thick']);
    expect(toggleOption(q('thickness'), thickness, 'thick')).toEqual([]);
  });

  it('turns answers into hair types, needs and routine steps', () => {
    const answers = { pattern: ['wavy', 'curly'], thickness: ['fine'], colour: ['bleached', 'yellowTones'], scalp: ['hairLoss'], styling: ['curls'] };
    expect(answerTypeIds(answers)).toEqual([2, 3, 5]);
    expect(answerNeedIds(answers)).toEqual([NEED.bondRepair, NEED.colorProtection, NEED.brassyYellow, NEED.hairLoss, NEED.curlDefinition]);
    expect(suggestedSteps(answers)).toEqual(['shampoo', 'condition', 'leave_in', 'scalp', 'style']);
    expect(suggestedSteps({ pattern: ['straight'] })).toEqual(['shampoo', 'condition', 'leave_in']);
  });
});

describe('hair colour choice', () => {
  const colour = (key: string) => HAIR_COLOURS.find((c) => c.key === key)!;
  const item = (id: string, names: string[] = []) => ({
    id, name: names[0] ?? `Product ${id}`, price: 100, shadeOptions: names.map((name, i) => ({ id: `${id}-${i}`, name })),
    matchedNeedIds: names.length ? [NEED.colorRefresh] : [],
  }) as unknown as RecommendedProduct;
  const rr = item('rr', ['Color Mask Cioccolato 250ml', 'Color Mask Rame Intenso 250ml']);
  const fanola = item('fan', ['Color Mask Copper Flow 30ml', 'Copper Flow 200ml', 'Total Black 200ml']);
  const care = item('care');
  const antiYellow = item('anti', ['Color Mask Antigiallo 250ml']);
  const result = { products: [rr, fanola, antiYellow, care], routine: [{ step: 'condition', product: rr, companion: care }], bundles: [] } as RecommendationResult;
  const shade = (id: string, name: string) => ({ id, name, price: 900, inStock: true, quantity: 4 }) as Product;

  it('only counts while an answer about coloured hair is chosen, and then asks for a colour mask', () => {
    expect(answerHairColour({ colour: ['coloured'], hairColour: ['copper'] })?.key).toBe('copper');
    expect(answerNeedIds({ colour: ['coloured'], hairColour: ['copper'] })).toEqual([NEED.colorProtection, NEED.colorRefresh]);
    expect(answerNeedIds({ colour: ['coloured'] })).toEqual([NEED.colorProtection]);
    expect(answerNeedIds({ colour: ['natural'], hairColour: ['copper'] })).toEqual([]);
  });

  it('shows the mask in the chosen colour, in the bigger bottle', () => {
    const shades = hairColourShades(result, colour('copper'));
    expect([...shades]).toEqual([['rr', 'rr-1'], ['fan', 'fan-1']]);
    const shown = withHairColour(result, shades, [shade('rr-1', 'Rame'), shade('fan-1', 'Copper Flow')]);
    expect(shown.routine?.[0].product).toMatchObject({ id: 'rr-1', name: 'Rame', price: 900, shadeOptions: [], inHairColour: true });
    expect(shown.routine?.[0].companion?.id).toBe('care');
    expect(shown.products.map((p) => p.id)).toEqual(['rr-1', 'fan-1', 'care']);
  });

  it('uses another brand when the first has no such colour', () => {
    const shown = withHairColour(result, hairColourShades(result, colour('black')), [shade('fan-2', 'Total Black')]);
    expect(shown.routine?.[0].product.id).toBe('fan-2');
    expect(shown.products.map((p) => p.id)).toEqual(['fan-2', 'care']);
  });

  it('never shows a mask of another colour when there is none in this one', () => {
    const shown = withHairColour(result, hairColourShades(result, colour('blue')), []);
    expect(shown.routine?.[0]).toMatchObject({ product: { id: 'care' }, companion: null });
    expect(shown.products.map((p) => p.id)).toEqual(['care']);
    const alone = { ...result, routine: [{ ...result.routine![0], companion: null }] };
    expect(withHairColour(alone, new Map(), []).routine).toEqual([]);
  });
});
