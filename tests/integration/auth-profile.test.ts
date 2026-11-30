import { adminClient, anonClient, createUser, deleteUser, shortId, type TestUser } from './helpers';

describe('Comptes et profils', () => {
  let alice: TestUser;
  let bob: TestUser;

  beforeAll(async () => {
    alice = await createUser('alice');
    bob = await createUser('bob');
  });

  afterAll(async () => {
    await deleteUser(alice);
    await deleteUser(bob);
  });

  it("crée automatiquement le profil, les réglages et les consentements à l'inscription", async () => {
    const { data: profile, error } = await alice.client.from('profiles').select('*').eq('id', alice.id).single();
    expect(error).toBeNull();
    expect(profile.username).toBe(alice.username);
    expect(profile.followers_count).toBe(0);

    const { data: settings } = await alice.client.from('user_settings').select('*').eq('user_id', alice.id).single();
    expect(settings.units).toBe('kg');
    expect(settings.locale).toBe('fr');
    expect(settings.records_visibility).toBe('followers');

    const { data: consents } = await alice.client.from('user_consents').select('document, version').order('document');
    expect(consents?.map((c) => c.document)).toEqual(['age', 'privacy', 'terms']);
  });

  it('permet de se reconnecter avec le mot de passe', async () => {
    const client = anonClient();
    const { data, error } = await client.auth.signInWithPassword({ email: alice.email, password: alice.password });
    expect(error).toBeNull();
    expect(data.user?.id).toBe(alice.id);
  });

  it('refuse un mauvais mot de passe', async () => {
    const { error } = await anonClient().auth.signInWithPassword({ email: alice.email, password: 'wrong-password' });
    expect(error).not.toBeNull();
  });

  it('vérifie la disponibilité des pseudos (y compris pour un visiteur non connecté)', async () => {
    const anon = anonClient();
    const taken = await anon.rpc('is_username_available', { p_username: alice.username });
    expect(taken.data).toBe(false);
    const free = await anon.rpc('is_username_available', { p_username: `free_${shortId(6)}` });
    expect(free.data).toBe(true);
    const reserved = await anon.rpc('is_username_available', { p_username: 'admin' });
    expect(reserved.data).toBe(false);
    const invalid = await anon.rpc('is_username_available', { p_username: 'a' });
    expect(invalid.data).toBe(false);
  });

  it("attribue un pseudo de secours si le pseudo demandé est déjà pris", async () => {
    const client = anonClient();
    const email = `dup-${shortId()}@test.liftr.local`;
    const { data, error } = await client.auth.signUp({
      email,
      password: `Pw-${shortId(12)}!`,
      options: { data: { username: alice.username, display_name: 'Dup' } },
    });
    expect(error).toBeNull();
    const { data: profile } = await adminClient().from('profiles').select('username').eq('id', data.user!.id).single();
    expect(profile?.username).toMatch(/^user_[0-9a-f]{12}$/);
    await deleteUser(data.user!.id);
  });

  it("n'autorise aucun accès anonyme aux données", async () => {
    const { data, error } = await anonClient().from('profiles').select('id').limit(1);
    expect(data ?? []).toHaveLength(0);
    expect(error).not.toBeNull();
  });

  it('permet de modifier son propre profil', async () => {
    const { error } = await alice.client.from('profiles').update({ bio: 'Powerlifter 🏋️' }).eq('id', alice.id);
    expect(error).toBeNull();
    const { data } = await bob.client.from('profiles').select('bio').eq('id', alice.id).single();
    expect(data?.bio).toBe('Powerlifter 🏋️');
  });

  it("interdit de modifier le profil d'un autre utilisateur", async () => {
    const { data } = await bob.client.from('profiles').update({ bio: 'hacked' }).eq('id', alice.id).select();
    expect(data ?? []).toHaveLength(0);
    const { data: check } = await adminClient().from('profiles').select('bio').eq('id', alice.id).single();
    expect(check?.bio).not.toBe('hacked');
  });

  it('interdit de modifier ses compteurs ou son statut coach', async () => {
    const counters = await alice.client.from('profiles').update({ followers_count: 1_000_000 }).eq('id', alice.id);
    expect(counters.error).not.toBeNull();
    const coach = await alice.client.from('profiles').update({ is_coach: true }).eq('id', alice.id);
    expect(coach.error).not.toBeNull();
  });

  it("interdit d'utiliser l'avatar d'un autre utilisateur", async () => {
    const { error } = await alice.client.from('profiles').update({ avatar_path: `${bob.id}/avatar.jpg` }).eq('id', alice.id);
    expect(error).not.toBeNull();
  });

  it("garde les réglages privés (illisibles par les autres)", async () => {
    const { data } = await bob.client.from('user_settings').select('*').eq('user_id', alice.id);
    expect(data ?? []).toHaveLength(0);
  });

  it('enregistre un nouveau consentement', async () => {
    const { error } = await alice.client.rpc('record_consent', { p_document: 'terms', p_version: '2027-01-01' });
    expect(error).toBeNull();
  });

  it("refuse l'insertion directe de notifications par un client", async () => {
    const { error } = await alice.client.from('notifications').insert({ recipient_id: bob.id, type: 'system' });
    expect(error).not.toBeNull();
  });

  it("refuse l'auto-attribution d'un rôle de modération", async () => {
    const { error } = await alice.client.from('user_roles').insert({ user_id: alice.id, role: 'admin' });
    expect(error).not.toBeNull();
  });
});
