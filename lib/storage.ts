import { Platform } from 'react-native';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from '../Backend/firebase';
import type { EventMedia } from './types';

/**
 * Firebase Storage uploads.
 *
 * Before this existed, the media picker put the *local device URI* straight
 * onto the event (`file:///…` on native, a `blob:` URL on web). Those resolve
 * only on the device that picked them, so every other user saw a broken image,
 * and on web the blob died on reload. Media has to be uploaded and referenced
 * by its download URL.
 */

export type UploadProgress = { completed: number; total: number; percent: number };

const extensionFor = (uri: string, type: 'image' | 'video') => {
  const match = /\.([a-zA-Z0-9]{3,4})(?:\?|$)/.exec(uri);
  if (match) return match[1].toLowerCase();
  return type === 'video' ? 'mp4' : 'jpg';
};

/** True for a URI that is already hosted and needs no upload. */
export const isRemoteUri = (uri: string) => /^https?:\/\//i.test(uri);

/**
 * Reads a local URI into a Blob.
 * `fetch` handles file://, content:// and blob: consistently across platforms,
 * which avoids needing a separate native file-system read path.
 */
const toBlob = async (uri: string): Promise<Blob> => {
  const response = await fetch(uri);
  if (!response.ok) throw new Error('Could not read the selected file');
  return response.blob();
};

/** The longest side a photo is ever shown at, with room for sharp screens. */
const MAX_SIDE = 2000;

/**
 * Redraws a photo smaller before it is sent, in browsers.
 *
 * A phone's photo can be over the size the storage rules accept, and takes a
 * minute to send on a train. Redrawing also drops everything the camera wrote
 * into the file, which for most phones includes exactly where it was taken.
 */
const lighten = async (blob: Blob): Promise<Blob> => {
  if (Platform.OS !== 'web' || !blob.type.startsWith('image/') || blob.type === 'image/gif') return blob;
  try {
    const picture = await createImageBitmap(blob);
    const scale = Math.min(1, MAX_SIDE / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    canvas.getContext('2d')!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    picture.close();
    const lighter = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.86));
    return lighter ?? blob;
  } catch {
    // A kind of picture this browser cannot draw: send it as it is.
    return blob;
  }
};

/** What the storage rules allow, checked first so it can be explained. */
const LIMITS_MB = { image: 10, video: 50, audio: 15 } as const;

const checkSize = (blob: Blob) => {
  const kind = blob.type.split('/')[0] as keyof typeof LIMITS_MB;
  const limit = LIMITS_MB[kind];
  if (limit && blob.size > limit * 1024 * 1024) {
    throw new Error(`That ${kind === 'image' ? 'photo' : kind === 'audio' ? 'song' : kind} is over ${limit} MB. Choose a smaller one.`);
  }
};

/** Uploads one file and resolves to its public download URL. */
export const uploadFile = async (
  localUri: string,
  storagePath: string,
  onProgress?: (fraction: number) => void
): Promise<string> => {
  const blob = await lighten(await toBlob(localUri));
  checkSize(blob);
  const task = uploadBytesResumable(ref(storage, storagePath), blob, {
    cacheControl: 'public,max-age=31536000',
  });

  await new Promise<void>((resolve, reject) => {
    task.on(
      'state_changed',
      (snapshot) =>
        onProgress?.(
          snapshot.totalBytes ? snapshot.bytesTransferred / snapshot.totalBytes : 0
        ),
      reject,
      () => resolve()
    );
  });

  return getDownloadURL(task.snapshot.ref);
};

/**
 * Uploads every local item in a media list, leaving already-hosted ones alone
 * so editing an event does not re-upload unchanged photos.
 */
export const uploadEventMedia = async (
  media: EventMedia[],
  onProgress?: (progress: UploadProgress) => void
): Promise<EventMedia[]> => {
  const user = auth.currentUser;
  if (!user) throw new Error('You need to be signed in to upload media');

  const pending = media.filter((item) => !isRemoteUri(item.uri));
  if (pending.length === 0) return media;

  let completed = 0;
  const report = () =>
    onProgress?.({
      completed,
      total: pending.length,
      percent: Math.round((completed / pending.length) * 100),
    });
  report();

  const uploaded: EventMedia[] = [];
  for (const item of media) {
    if (isRemoteUri(item.uri)) {
      uploaded.push(item);
      continue;
    }

    const path = `events/${user.uid}/${Date.now()}-${uploaded.length}.${extensionFor(
      item.uri,
      item.type
    )}`;
    const url = await uploadFile(item.uri, path);
    uploaded.push({ ...item, uri: url });

    completed += 1;
    report();
  }

  return uploaded;
};

/** Uploads a profile photo and returns its URL. */
export const uploadProfilePhoto = async (localUri: string): Promise<string> => {
  const user = auth.currentUser;
  if (!user) throw new Error('You need to be signed in');
  return uploadFile(localUri, `avatars/${user.uid}/${Date.now()}.jpg`);
};

/** Uploads an event soundtrack and returns its URL. */
export const uploadEventAudio = async (
  localUri: string,
  fileName: string
): Promise<string> => {
  const user = auth.currentUser;
  if (!user) throw new Error('You need to be signed in');
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
  return uploadFile(localUri, `audio/${user.uid}/${Date.now()}-${safeName}`);
};
