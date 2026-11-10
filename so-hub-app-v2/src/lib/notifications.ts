import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => ({
    shouldPlaySound: notification.request.content.data?.priority === 'high',
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});
