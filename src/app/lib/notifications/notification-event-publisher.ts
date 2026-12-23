type PublishNotificationEventInput = {
  userId: string;
  notificationId: string;
};

export async function publishNotificationEvent(
  input: PublishNotificationEventInput,
) {
  const serviceUrl = process.env.REALTIME_SERVICE_URL;
  const apiKey = process.env.REALTIME_SERVICE_API_KEY;

  if (!serviceUrl || !apiKey) {
    throw new Error("Realtime service environment variables are missing");
  }

  const response = await fetch(`${serviceUrl}/v1/events`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      userId: input.userId,
      event: "notification.created",
      data: {
        notificationId: input.notificationId,
      },
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Realtime service returned HTTP ${response.status}`);
  }

  const result = (await response.json()) as {
    status: string;
    delivered: number;
  };

  console.log("[Realtime] Event published:", result);

  return result;
}
