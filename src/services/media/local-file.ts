/** Accès aux fichiers locaux (lecture par morceaux, copie durable). */
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import type { ChunkReader } from './types';

export async function createChunkReader(uri: string): Promise<ChunkReader> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return {
      size: blob.size,
      read: async (offset, length) => new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer()),
    };
  }
  const file = new File(uri);
  return {
    size: file.size,
    read: async (offset, length) => {
      const handle = file.open();
      try {
        handle.offset = offset;
        return await handle.readBytes(length);
      } finally {
        handle.close();
      }
    },
  };
}

export async function readAllBytes(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') return (await fetch(uri)).arrayBuffer();
  const bytes = await new File(uri).bytes();
  return bytes.buffer;
}

export function fileSize(uri: string): number | null {
  if (Platform.OS === 'web') return null;
  try {
    return new File(uri).size;
  } catch {
    return null;
  }
}

/**
 * Copie un média dans le dossier documents de l'app : le système peut vider le
 * cache, mais un envoi en attente (hors-ligne) doit retrouver son fichier.
 */
export function persistForUpload(uri: string, name: string): string {
  if (Platform.OS === 'web') return uri;
  const dir = new Directory(Paths.document, 'pending-uploads');
  if (!dir.exists) dir.create({ intermediates: true });
  const target = new File(dir, name);
  if (target.exists) target.delete();
  new File(uri).copySync(target);
  return target.uri;
}

export function deleteLocalFile(uri: string) {
  if (Platform.OS === 'web') return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // fichier déjà supprimé
  }
}

export function localFileExists(uri: string): boolean {
  if (Platform.OS === 'web') return true;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}
