import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { PostCard, Screen } from '../../components/ui';
import { colors } from '../../components/theme';
import { useHub } from '../../lib/hub-context';
import { CreatePostModal } from '../../components/create-post-modal';
import type { ActiveShow } from '../../lib/data';
import { ActiveShowCard } from '../../components/active-show-card';
import { VectorIcon } from '../../components/vector-icon';

export default function HomeScreen() {
  const { posts, users, currentUser, createPost, refresh, getActiveShow } = useHub();
  const [modalVisible, setModalVisible] = useState(false);
  const [activeShow, setActiveShow] = useState<ActiveShow | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const isAdmin = currentUser.role === 'admin';

  const refreshHome = useCallback(async () => {
    setRefreshing(true);
    const results = await Promise.allSettled([refresh(), getActiveShow()]);
    const activeShowResult = results[1];
    if (activeShowResult.status === 'fulfilled') setActiveShow(activeShowResult.value);
    setRefreshing(false);
  }, [getActiveShow, refresh]);

  useFocusEffect(useCallback(() => {
    void refreshHome().catch(() => {});
    return undefined;
  }, [refreshHome]));

  return (
    <View style={styles.container}>
      <Screen refreshing={refreshing} onRefresh={() => { void refreshHome(); }}>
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
          onPress={() => setModalVisible(true)}
          style={styles.fab}
        >
          <VectorIcon name="plus" color={colors.accentInk} size={24} />
        </Pressable>
      ) : null}

      <CreatePostModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        users={users}
        onSubmit={createPost}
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
