/**
 * Messagerie privée (retour de test n°7) : qui peut écrire à qui, confidentialité
 * des conversations, non-lus, blocage, coach/élève, anti-abus, export RGPD.
 */
import { createUser, deleteUser, follow, type TestUser } from './helpers';

describe('Messagerie privée', () => {
  let alice: TestUser;
  let bob: TestUser;
  let carol: TestUser;
  let coach: TestUser;
  let conversationId: string;

  beforeAll(async () => {
    alice = await createUser('alice');
    bob = await createUser('bob');
    carol = await createUser('carol');
    coach = await createUser('coachmsg');
  });

  afterAll(async () => {
    await Promise.all([alice, bob, carol, coach].map((u) => deleteUser(u)));
  });

  it('par défaut, on ne peut écrire qu’à quelqu’un qui nous suit', async () => {
    const before = await alice.client.rpc('can_message_user', { p_user_id: bob.id });
    expect(before.data).toBe(false);
    const refused = await alice.client.rpc('start_conversation', { p_user_id: bob.id });
    expect(refused.error?.message).toBe('messaging_not_allowed');

    await follow(bob, alice); // Bob suit Alice : Alice peut lui écrire
    const after = await alice.client.rpc('can_message_user', { p_user_id: bob.id });
    expect(after.data).toBe(true);
    const { data, error } = await alice.client.rpc('start_conversation', { p_user_id: bob.id });
    expect(error).toBeNull();
    conversationId = data as string;
    // Rouvrir renvoie la même conversation (une seule par paire).
    const again = await bob.client.rpc('start_conversation', { p_user_id: alice.id });
    expect(again.data).toBe(conversationId);
  });

  it('envoi, lecture par le destinataire, réponse même sans abonnement réciproque', async () => {
    const sent = await alice.client.from('messages').insert({ conversation_id: conversationId, sender_id: alice.id, body: '  Salut Bob 💪  ' }).select('body').single();
    expect(sent.error).toBeNull();
    expect(sent.data?.body).toBe('Salut Bob 💪'); // espaces retirés côté serveur

    const { data: inbox } = await bob.client.from('conversations').select('id, last_message_preview, last_sender_id').eq('id', conversationId).single();
    expect(inbox).toMatchObject({ last_message_preview: 'Salut Bob 💪', last_sender_id: alice.id });

    // Alice ne suit pas Bob, mais Bob peut répondre puisqu'Alice lui a écrit.
    const reply = await bob.client.from('messages').insert({ conversation_id: conversationId, sender_id: bob.id, body: 'Salut !' });
    expect(reply.error).toBeNull();
    const { data: messages } = await alice.client.from('messages').select('body, sender_id').eq('conversation_id', conversationId).order('created_at');
    expect(messages?.map((m) => m.body)).toEqual(['Salut Bob 💪', 'Salut !']);
  });

  it('une conversation est invisible et inaccessible pour les autres', async () => {
    const conv = await carol.client.from('conversations').select('id').eq('id', conversationId);
    expect(conv.data).toHaveLength(0);
    const msgs = await carol.client.from('messages').select('id').eq('conversation_id', conversationId);
    expect(msgs.data).toHaveLength(0);
    const intrusion = await carol.client.from('messages').insert({ conversation_id: conversationId, sender_id: carol.id, body: 'intrus' });
    expect(intrusion.error).not.toBeNull();
    const read = await carol.client.rpc('mark_conversation_read', { p_conversation_id: conversationId });
    expect(read.error).not.toBeNull();
  });

  it('impossible d’usurper l’expéditeur ou de modifier un message', async () => {
    const spoof = await bob.client.from('messages').insert({ conversation_id: conversationId, sender_id: alice.id, body: 'faux' });
    expect(spoof.error).not.toBeNull();
    const edit = await bob.client.from('messages').update({ body: 'modifié' }).eq('conversation_id', conversationId).select();
    expect(edit.error).not.toBeNull();
  });

  it('non-lus : le dernier message de l’autre est non lu jusqu’à la lecture', async () => {
    await alice.client.from('messages').insert({ conversation_id: conversationId, sender_id: alice.id, body: 'Tu viens à la salle ?' });
    const unread = async () => {
      const { data } = await bob.client.from('conversations').select('last_message_at, last_sender_id, reads:conversation_reads(user_id, last_read_at)').eq('id', conversationId).single();
      const mine = (data?.reads ?? []).find((r: { user_id: string }) => r.user_id === bob.id) as { last_read_at: string } | undefined;
      return data!.last_sender_id !== bob.id && (!mine || Date.parse(mine.last_read_at) < Date.parse(data!.last_message_at as string));
    };
    expect(await unread()).toBe(true);
    const { error } = await bob.client.rpc('mark_conversation_read', { p_conversation_id: conversationId });
    expect(error).toBeNull();
    expect(await unread()).toBe(false);
  });

  it('supprimer son message met à jour l’aperçu de la conversation', async () => {
    const { data: last } = await alice.client.from('messages').select('id').eq('conversation_id', conversationId).eq('sender_id', alice.id).order('created_at', { ascending: false }).limit(1).single();
    const del = await alice.client.from('messages').delete().eq('id', last!.id).select('id');
    expect(del.data).toHaveLength(1);
    const { data: conv } = await alice.client.from('conversations').select('last_message_preview').eq('id', conversationId).single();
    expect(conv?.last_message_preview).toBe('Salut !');
    // On ne peut pas supprimer le message de l'autre.
    const { data: bobs } = await alice.client.from('messages').select('id').eq('sender_id', bob.id);
    const other = await alice.client.from('messages').delete().eq('id', bobs![0].id).select('id');
    expect(other.data ?? []).toHaveLength(0);
  });

  it('le réglage « personne » coupe les nouveaux messages', async () => {
    await follow(carol, bob); // Carol suit Bob : Bob pourrait lui écrire…
    expect((await bob.client.rpc('can_message_user', { p_user_id: carol.id })).data).toBe(true);
    await carol.client.from('user_settings').update({ messages_from: 'nobody' }).eq('user_id', carol.id);
    expect((await bob.client.rpc('can_message_user', { p_user_id: carol.id })).data).toBe(false);
    const refused = await bob.client.rpc('start_conversation', { p_user_id: carol.id });
    expect(refused.error?.message).toBe('messaging_not_allowed');
  });

  it('coach et élève peuvent toujours s’écrire', async () => {
    await coach.client.from('coach_profiles').insert({ user_id: coach.id, specialties: ['strength'] });
    const { data: relId } = await carol.client.rpc('request_coaching', { p_coach_id: coach.id, p_message: 'Suivi ?' });
    await coach.client.rpc('respond_coaching_request', { p_relationship_id: relId, p_accept: true });
    // Carol refuse tous les messages, mais son coach peut lui écrire.
    const { data: convId, error } = await coach.client.rpc('start_conversation', { p_user_id: carol.id });
    expect(error).toBeNull();
    const sent = await coach.client.from('messages').insert({ conversation_id: convId, sender_id: coach.id, body: 'Programme envoyé.' });
    expect(sent.error).toBeNull();
  });

  it('le blocage interdit tout nouveau message, dans les deux sens', async () => {
    await bob.client.from('blocks').insert({ blocker_id: bob.id, blocked_id: alice.id });
    expect((await alice.client.rpc('can_message_user', { p_user_id: bob.id })).data).toBe(false);
    const blocked = await alice.client.from('messages').insert({ conversation_id: conversationId, sender_id: alice.id, body: 'Tu es là ?' });
    expect(blocked.error).not.toBeNull();
    const blockedBack = await bob.client.from('messages').insert({ conversation_id: conversationId, sender_id: bob.id, body: 'test' });
    expect(blockedBack.error).not.toBeNull();
    await bob.client.from('blocks').delete().eq('blocker_id', bob.id).eq('blocked_id', alice.id);
  });

  it('limite anti-abus : 30 messages par minute', async () => {
    const { data: convId } = await coach.client.rpc('start_conversation', { p_user_id: carol.id });
    let refusedAt = -1;
    for (let i = 0; i < 31; i += 1) {
      const { error } = await coach.client.from('messages').insert({ conversation_id: convId, sender_id: coach.id, body: `message ${i}` });
      if (error) {
        refusedAt = i;
        expect(error.message).toBe('rate_limited');
        break;
      }
    }
    // 1 message déjà envoyé dans le test précédent : refus au 30e de cette boucle.
    expect(refusedAt).toBe(29);
  });

  it('l’export RGPD contient les conversations et les messages', async () => {
    const { data } = await alice.client.rpc('export_my_data');
    const exported = data as { conversations: unknown[]; messages: { body: string; from_me: boolean }[] };
    expect(exported.conversations).toHaveLength(1);
    expect(exported.messages.map((m) => [m.body, m.from_me])).toEqual([
      ['Salut Bob 💪', true],
      ['Salut !', false],
    ]);
  });
});
