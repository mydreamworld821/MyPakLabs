import { invokeFunction } from "@/lib/invokeFunction";

interface SendFCMNotificationParams {
  title: string;
  body: string;
  userIds?: string[];
  tokens?: string[];
  data?: Record<string, string>;
}

/**
 * Send FCM push notification to users
 */
export const sendFCMNotification = async (params: SendFCMNotificationParams) => {
  try {
    const { data, error } = await invokeFunction('send-fcm-notification', {
      body: params,
    });

    if (error) {
      console.error('Error sending FCM notification:', error);
      return { success: false, error };
    }

    console.log('FCM notification result:', data);
    return { success: true, data };
  } catch (error) {
    console.error('Error invoking FCM function:', error);
    return { success: false, error };
  }
};

