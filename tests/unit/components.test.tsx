/** Tests de composants : interactions et accessibilité (RNTL 14 : rendu asynchrone). */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dumbbell } from 'lucide-react-native';

import { Button } from '@/components/ui/Button';
import { NumericInput } from '@/components/ui/NumericInput';
import { EmptyState } from '@/components/ui';

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning' },
}));

describe('Button', () => {
  it('est annoncé comme bouton et déclenche l’action', async () => {
    const onPress = jest.fn();
    await render(<Button title="Terminer" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Terminer' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('désactivé ou en chargement : aucune action', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<Button title="Envoyer" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Envoyer' }));
    await rerender(<Button title="Envoyer" onPress={onPress} loading />);
    await fireEvent.press(screen.getByRole('button', { name: 'Envoyer' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeBusy();
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeDisabled();
  });
});

describe('NumericInput (saisie en séance)', () => {
  it('accepte la virgule décimale et renvoie un nombre', async () => {
    const onChange = jest.fn();
    await render(<NumericInput value={null} onChange={onChange} decimal accessibilityLabel="Charge série 1" />);
    await fireEvent.changeText(screen.getByLabelText('Charge série 1'), '82,5');
    expect(onChange).toHaveBeenLastCalledWith(82.5);
  });

  it('ignore les caractères non numériques pour les répétitions', async () => {
    const onChange = jest.fn();
    await render(<NumericInput value={null} onChange={onChange} accessibilityLabel="Répétitions série 1" />);
    await fireEvent.changeText(screen.getByLabelText('Répétitions série 1'), '1a2');
    expect(onChange).toHaveBeenLastCalledWith(12);
    await fireEvent.changeText(screen.getByLabelText('Répétitions série 1'), '');
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});

describe('EmptyState', () => {
  it('affiche le titre et l’action proposée', async () => {
    const onAction = jest.fn();
    await render(<EmptyState icon={Dumbbell} title="Aucune séance" message="Lance ta première séance" actionLabel="Commencer" onAction={onAction} />);
    expect(screen.getByText('Aucune séance')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Commencer' }));
    expect(onAction).toHaveBeenCalled();
  });
});
