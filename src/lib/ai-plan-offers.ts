import catalog from '../../supabase/functions/_shared/ai-plan-offers.json';

/** What an amount of Tokens makes in Creator Studio, at today's prices. */
export function tokenExamples(tokens: number): Record<'videos' | 'videoModel' | 'images' | 'imageModel', string | number> {
  const { veoFast, nanoBananaPro } = catalog.examplePricesDhb;
  return {
    videos: Math.floor(tokens / veoFast),
    videoModel: 'Veo 3.1 Fast',
    images: Math.floor(tokens / nanoBananaPro).toLocaleString('en-US'),
    imageModel: 'Nano Banana Pro',
  };
}
