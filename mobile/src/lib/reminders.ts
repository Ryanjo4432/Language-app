import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

const CHANNEL = 'daily-reminder';

/** Local daily reminder (nothing is sent to a server). Returns false if it could not be enabled (permission denied or error). */
export async function enableDailyReminder(hour: number, goal: number, languageName = ''): Promise<boolean> {
  try {
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return false;

    if (Platform.OS === 'android') {
      try {
        await Notifications.setNotificationChannelAsync(CHANNEL, {
          name: 'Daily reminder',
          importance: Notifications.AndroidImportance.DEFAULT,
          sound: 'default',
          vibrationPattern: [0, 250],
        });
      } catch {
        // Some Android versions create the channel but throw while returning it (null value in the result).
        // The channel exists, so continue.
      }
    }
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Time to learn 📚', body: `Your ${goal} new ${languageName ? languageName + ' ' : ''}words are waiting for you.` },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute: 0, channelId: CHANNEL },
    });
    return true;
  } catch (e) {
    console.warn('Could not schedule the daily reminder', e);
    return false;
  }
}

export async function disableDailyReminder(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    /* nothing scheduled */
  }
}
