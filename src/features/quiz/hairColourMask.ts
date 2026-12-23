import type { Product, RecommendationResult, RecommendedProduct, RoutineEntry } from '@/types';
import { NEED, TONER_NEEDS, type HairColour } from './quizConfig';

const millilitres = (name: string) => Number(/(\d+)\s*ml/i.exec(name)?.[1] ?? 0);

/** The colour mask line's shade for this hair colour: closest shade first, then the biggest bottle. */
function shadeFor(product: RecommendedProduct, colour: HairColour): string | undefined {
  const options = product.shadeOptions ?? [];
  for (const word of colour.shades) {
    const matching = options.filter((option) => option.name.toLowerCase().includes(word));
    if (matching.length) return matching.sort((a, b) => millilitres(b.name) - millilitres(a.name))[0].id;
  }
  return undefined;
}

/** Result product id → id of its shade in the person's hair colour, best match first. */
export function hairColourShades(result: RecommendationResult | undefined, colour: HairColour | undefined): Map<string, string> {
  const shades = new Map<string, string>();
  if (!result || !colour) return shades;
  const routine = (result.routine ?? []).map((entry) => entry.product);
  for (const product of [...routine, ...result.products]) {
    const shade = shadeFor(product, colour);
    if (shade) shades.set(product.id, shade);
  }
  return shades;
}

/**
 * Shows each colour mask in the person's hair colour. The API lists one mask
 * per brand with its shades; a brand without this colour gives way to one that has it,
 * and nobody gets a mask of another colour.
 */
export function withHairColour(result: RecommendationResult, shades: Map<string, string>, loaded: Product[]): RecommendationResult {
  const byId = new Map(loaded.map((product) => [String(product.id), product]));
  const inColour = (product: RecommendedProduct): RecommendedProduct | undefined => {
    const shade = byId.get(shades.get(product.id) ?? '');
    return shade && {
      ...product,
      id: String(shade.id),
      name: shade.name,
      description: shade.description,
      price: Number(shade.price ?? product.price),
      stylistPrice: Number(shade.stylistPrice ?? shade.price ?? product.stylistPrice),
      sale: shade.sale ?? null,
      quantity: shade.quantity ?? 0,
      inStock: shade.inStock ?? (shade.quantity ?? 0) > 0,
      image: shade.image ?? null,
      familyId: null,
      shadeOptions: [],
      inHairColour: true,
    };
  };
  // A mask of another colour, unless it was asked for as a toner (yellow, orange or red tones).
  const wrongColour = ({ inHairColour, matchedNeedIds = [] }: RecommendedProduct) => !inHairColour
    && matchedNeedIds.includes(NEED.colorRefresh)
    && !matchedNeedIds.some((id) => TONER_NEEDS.includes(id));
  const masks = result.products.map(inColour).filter((product): product is RecommendedProduct => Boolean(product));
  const inStep = (entry: RoutineEntry): RoutineEntry[] => {
    const product = inColour(entry.product) ?? entry.product;
    if (!wrongColour(product)) return [{ ...entry, product }];
    if (masks.length) return [{ ...entry, product: masks[0] }];
    // No mask in this colour (or budget): the regular product of this step, if there is one.
    return entry.companion ? [{ ...entry, product: entry.companion, companion: null }] : [];
  };

  return {
    ...result,
    products: result.products.map((product) => inColour(product) ?? product).filter((product) => !wrongColour(product)),
    routine: result.routine?.flatMap(inStep),
  };
}
