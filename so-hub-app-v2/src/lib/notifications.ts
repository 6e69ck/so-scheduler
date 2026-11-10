import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

export const remoteNotificationsSupported = !(Platform.OS === 'android' && isRunningInExpoGo());
let notifications: Promise<typeof import('expo-notifications')> | undefined;

// Loading the native module itself emits warnings in Android Expo Go.
export function loadNotifications() {
  if (!remoteNotificationsSupported) return null;
  return notifications ??= import('expo-notifications').then((module) => {
    module.setNotificationHandler({
      handleNotification: async (notification) => ({
        shouldPlaySound: notification.request.content.data?.priority === 'high',
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    return module;
  });
}
