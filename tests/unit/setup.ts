/* Environnement des tests unitaires : stockage en mémoire, UUID déterministes. */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- fabrique jest.mock
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

jest.mock('expo-crypto', () => {
  let counter = 0;
  return { randomUUID: () => `00000000-0000-4000-8000-${String((counter += 1)).padStart(12, '0')}` };
});
// Module natif de gestion du clavier : mock officiel fourni par la bibliothèque.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- fabrique jest.mock
jest.mock('react-native-keyboard-controller', () => require('react-native-keyboard-controller/jest'));
