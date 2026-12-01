import { bodyHighlights, bodyPartFills, MUSCLE_SLUGS } from '@/features/training/muscle-map';

describe('schéma musculaire 2D (retour n°26)', () => {
  it('colore le muscle principal (intensité 2) et les secondaires (intensité 1)', () => {
    expect(bodyHighlights('chest', ['shoulders', 'triceps'])).toEqual(
      expect.arrayContaining([
        { slug: 'chest', intensity: 2 },
        { slug: 'deltoids', intensity: 1 },
        { slug: 'triceps', intensity: 1 },
      ]),
    );
  });

  it('le principal l’emporte quand une zone est aussi secondaire', () => {
    const highlights = bodyHighlights('abs', ['abs', 'lower_back']);
    expect(highlights.filter((h) => h.slug === 'abs')).toEqual([{ slug: 'abs', intensity: 2 }]);
    expect(highlights).toContainEqual({ slug: 'obliques', intensity: 2 });
    expect(highlights).toContainEqual({ slug: 'lower-back', intensity: 1 });
  });

  it('cardio : seuls les secondaires ; corps entier : tous les muscles', () => {
    expect(bodyHighlights('cardio', ['quadriceps', 'calves'])).toEqual([
      { slug: 'quadriceps', intensity: 1 },
      { slug: 'calves', intensity: 1 },
    ]);
    expect(bodyHighlights('full_body', []).length).toBe(MUSCLE_SLUGS.full_body.length);
  });
});

describe('couleurs du schéma selon le thème', () => {
  it('applique principal / secondaire / repos à toutes les zones dessinées', () => {
    const fills = bodyPartFills('chest', ['triceps'], { rest: 'R', secondary: 'S', primary: 'P' });
    const bySlug = new Map(fills.map((f) => [f.slug, f.styles.fill]));
    expect(bySlug.get('chest')).toBe('P');
    expect(bySlug.get('triceps')).toBe('S');
    expect(bySlug.get('quadriceps')).toBe('R');
    expect(bySlug.get('head')).toBe('R');
    expect(fills.length).toBeGreaterThanOrEqual(20);
  });
});
