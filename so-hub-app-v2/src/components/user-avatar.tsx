import { useCallback, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useHub } from '../lib/hub-context';
import { colors } from './theme';

// Share requests within a session without adding image blobs to bootstrap.
const caches = new WeakMap<object, Map<string, { expires: number; photo: Promise<string | null> }>>();

export function UserAvatar({ userId, name, pfp, size = 28, registered = true }: { userId?: string; name: string; pfp?: string | null; size?: number; registered?: boolean }) {
  const { currentUser, memberProfile } = useHub();
  const [photo, setPhoto] = useState<{ id: string; uri: string | null } | null>(null);
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const own = userId === currentUser.id;
  useFocusEffect(useCallback(() => {
    if (own || pfp !== undefined || !registered || !userId || !/^[a-f0-9]{8}$/i.test(userId)) return;
    let active = true;
    let cache = caches.get(memberProfile);
    if (!cache) { cache = new Map(); caches.set(memberProfile, cache); }
    const cacheKey = `${currentUser.id}:${userId}`;
    let entry = cache.get(cacheKey);
    if (!entry || entry.expires < Date.now()) {
      if (cache.size >= 256) cache.clear();
      const photo = memberProfile(userId).then((profile) => profile.pfp).catch(() => { cache?.delete(cacheKey); return null; });
      entry = { expires: Date.now() + 30_000, photo };
      cache.set(cacheKey, entry);
    }
    void entry.photo.then((uri) => { if (active) setPhoto({ id: userId, uri }); });
    return () => { active = false; };
  }, [own, pfp, registered, userId, memberProfile, currentUser.id]));
  const uri = own ? currentUser.pfp : pfp !== undefined ? pfp : photo && photo.id === userId ? photo.uri : null;
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return uri && uri !== failedUri
    ? <Image accessibilityLabel={`${name} profile picture`} source={{ uri }} style={shape} onError={() => setFailedUri(uri)} />
    : <View style={[shape, { backgroundColor: colors.panelAlt, alignItems: 'center', justifyContent: 'center' }]}><Text style={{ color: colors.accent, fontSize: size * 0.43, fontWeight: '600' }}>{name.trim().slice(0, 1).toUpperCase() || '?'}</Text></View>;
}
