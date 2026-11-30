import { AppError, errorKey, isRetryable, unwrap, unwrapMaybe } from '@/lib/errors';

describe('traduction des erreurs en messages compréhensibles', () => {
  it.each([
    [{ message: 'rate_limited', code: 'P0001' }, 'errors.rateLimited'],
    [{ message: 'Invalid login credentials', status: 400 }, 'errors.invalidCredentials'],
    [{ message: 'TypeError: Network request failed' }, 'errors.network'],
    [{ message: 'Failed to fetch' }, 'errors.network'],
    [{ message: 'duplicate key value violates unique constraint "profiles_username_key"', code: '23505' }, 'errors.usernameTaken'],
    [{ message: 'new row violates row-level security policy', code: '42501' }, 'errors.forbidden'],
    [{ message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' }, 'errors.notFound'],
    [{ message: 'check constraint', code: '23514' }, 'errors.invalidInput'],
    [{ message: 'JWT expired', status: 401 }, 'errors.notAuthenticated'],
    [{ message: 'Password should be at least 8 characters' }, 'errors.weakPassword'],
    [new AppError('mediaTooLarge'), 'errors.mediaTooLarge'],
    [null, 'errors.generic'],
    [{ message: 'something unexpected' }, 'errors.generic'],
  ])('%j → %s', (error, key) => {
    expect(errorKey(error)).toBe(key);
  });

  it('ne réessaie automatiquement que les erreurs réseau ou inconnues', () => {
    expect(isRetryable({ message: 'Network request failed' })).toBe(true);
    expect(isRetryable({ message: 'oops' })).toBe(true);
    expect(isRetryable({ code: '42501', message: 'denied' })).toBe(false);
    expect(isRetryable({ code: '23514', message: 'check' })).toBe(false);
  });

  it('unwrap lève l’erreur ou l’absence de données', () => {
    expect(unwrap({ data: { id: 1 }, error: null })).toEqual({ id: 1 });
    expect(() => unwrap({ data: null, error: null })).toThrow(AppError);
    const failure = { message: 'boom' };
    expect(() => unwrap({ data: null, error: failure })).toThrow();
    expect(unwrapMaybe({ data: null, error: null })).toBeNull();
  });
});
