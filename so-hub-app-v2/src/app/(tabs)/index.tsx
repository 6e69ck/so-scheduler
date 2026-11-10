import React, { useCallback, useState } from 'react';
import { Alert, AppState, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { PostCard, Screen } from '../../components/ui';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';
import { CreatePostModal } from '../../components/create-post-modal';
import type { ActiveShow, Show } from '../../lib/data';
import { ActiveShowCard } from '../../components/active-show-card';
import { VectorIcon } from '../../components/vector-icon';

export default function HomeScreen() {
  const { posts, users, events, currentUser, createPost, createEvent, updateEvent, updateShow, listShows, refresh, getActiveShow } = useHub();
  const [modalVisible, setModalVisible] = useState(false);
  const [activeShow, setActiveShow] = useState<ActiveShow | null>(null);
  const [shows, setShows] = useState<Show[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const isAdmin = currentUser.role === 'admin';

  async function openPostComposer() {
    try { setShows(await listShows()); } catch { setShows([]); }
    setModalVisible(true);
  }

  const refreshHome = useCallback(async () => {
    setRefreshing(true);
    const results = await Promise.allSettled([refresh(), getActiveShow()]);
    const activeShowResult = results[1];
    if (activeShowResult.status === 'fulfilled') setActiveShow(activeShowResult.value);
    setRefreshing(false);
  }, [getActiveShow, refresh]);

  useFocusEffect(useCallback(() => {
    void refreshHome().catch(() => {});
    let active = true;
    const updateActive = () => { void getActiveShow().then((show) => { if (active) setActiveShow(show); }).catch(() => {}); };
    const timer = setInterval(updateActive, 60_000);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') updateActive(); });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [refreshHome, getActiveShow]));

  return (
    <View style={styles.container}>
      <Screen edgeToEdge refreshing={refreshing} onRefresh={() => { void refreshHome(); }}>
        {activeShow ? <ActiveShowCard key={activeShow.id} show={activeShow} currentUser={currentUser} /> : null}
        {posts
          .slice()
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
      </Screen>

      {isAdmin ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create Post or Event"
          onPress={() => { void openPostComposer(); }}
          style={styles.fab}
        >
          <VectorIcon name="plus" color={colors.accentInk} size={24} />
        </Pressable>
      ) : null}

      <CreatePostModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        users={users}
        events={events}
        shows={shows}
        onSubmit={async (params) => {
          const { sourceShowId, ...postParams } = params;
          let eventId = postParams.eventId;
          if (sourceShowId && !eventId) {
            const created = await createEvent({ sourceShowId, description: params.description || '' });
            eventId = created.id;
          } else if (eventId && events.find((event) => event.id === eventId)?.status !== 'published') {
            await updateEvent(eventId, { status: 'published' });
          }
          await createPost({ ...postParams, eventId });
          if (sourceShowId) {
            try { await updateShow(sourceShowId, { isPublished: true, publishedAt: new Date().toISOString() }); }
            catch { Alert.alert('Post published', 'The Home post was published, but the scheduling show announcement status could not be updated.'); }
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 8,
  },
});
