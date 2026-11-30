/** Retour de test n°2 : une photo portrait s'affiche en entier et s'ouvre en plein écran. */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import type { PostMediaAsset } from '@/features/social/api';
import { PostMedia } from '@/features/social/components/PostMedia';

jest.mock('@/features/social/hooks', () => ({
  useMediaUrls: (refs: unknown[]) => ({ data: refs.map((_, i) => `https://cdn.test/${i}.jpg`) }),
}));
jest.mock('expo-video', () => ({ useVideoPlayer: () => ({ play: jest.fn(), pause: jest.fn() }), VideoView: () => null }));

const photo = (id: string, width: number, height: number): PostMediaAsset => ({
  id,
  provider: 'supabase',
  bucket: 'post-media',
  object_path: `user/post/${id}.jpg`,
  kind: 'image',
  width,
  height,
  duration_ms: null,
  thumbnail_path: null,
});

async function layout(width: number) {
  await fireEvent(screen.getByTestId('post-media'), 'layout', { nativeEvent: { layout: { width, height: 0, x: 0, y: 0 } } });
}

describe('PostMedia', () => {
  it('affiche une photo portrait 3:4 en entier (aucun recadrage)', async () => {
    await render(<PostMedia assets={[photo('a', 1536, 2048)]} />);
    await layout(300);
    expect(screen.getByTestId('post-media-0')).toHaveStyle({ width: 300, height: 400 });
  });

  it('limite le recadrage des formats très allongés (capture d’écran) au 3:4', async () => {
    await render(<PostMedia assets={[photo('a', 945, 2048)]} />);
    await layout(300);
    expect(screen.getByTestId('post-media-0')).toHaveStyle({ width: 300, height: 400 });
  });

  it('garde le format paysage', async () => {
    await render(<PostMedia assets={[photo('a', 2048, 1536)]} />);
    await layout(300);
    expect(screen.getByTestId('post-media-0')).toHaveStyle({ width: 300, height: 225 });
  });

  it('grille de deux photos carrées', async () => {
    await render(<PostMedia assets={[photo('a', 1000, 1000), photo('b', 1000, 1000)]} />);
    await layout(303);
    expect(screen.getByTestId('post-media-0')).toHaveStyle({ width: 150, height: 150 });
    expect(screen.getByTestId('post-media-1')).toHaveStyle({ width: 150, height: 150 });
  });

  it('toucher la photo ouvre la visionneuse plein écran', async () => {
    const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <PostMedia assets={[photo('a', 1536, 2048)]} />
      </SafeAreaProvider>,
    );
    await layout(300);
    expect(screen.queryByLabelText('common.close')).toBeNull();
    await fireEvent.press(screen.getByTestId('post-media-0'));
    expect(screen.getByLabelText('common.close')).toBeTruthy();
  });
});
