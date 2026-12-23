type PublishNotificationEventInput = {
  userId: string;
  notificationId: string;
};

export async function publishNotificationEvent(
  input: PublishNotificationEventInput,
) {
  const serviceUrl = process.env.NOTIFICATION_SERVICE_URL;
  const apiKey = process.env.NOTIFICATION_SERVICE_API_KEY;

  if (!serviceUrl || !apiKey) {
    throw new Error("Notification service environment variables are missing");
  }

  const response = await fetch(`${serviceUrl}/v1/events`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Notification service returned HTTP ${response.status}`);
  }

  return response.json() as Promise<{
    status: string;
    delivered: number;
  }>;
}
