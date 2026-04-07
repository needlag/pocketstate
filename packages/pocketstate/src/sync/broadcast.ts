import type { SyncMessage, SyncTransport } from "../types/public";

export function createBroadcastTransport<T>(
  channelName: string
): SyncTransport<T> | undefined {
  if (typeof BroadcastChannel === "undefined") {
    return undefined;
  }

  const channel = new BroadcastChannel(channelName);

  return {
    kind: "broadcast-channel",
    post(message: SyncMessage<T>) {
      channel.postMessage(message);
    },
    subscribe(listener) {
      const handleMessage = (event: MessageEvent<SyncMessage<T>>) => {
        listener(event.data);
      };

      channel.addEventListener("message", handleMessage as EventListener);

      return () => {
        channel.removeEventListener("message", handleMessage as EventListener);
      };
    },
    close() {
      channel.close();
    }
  };
}
