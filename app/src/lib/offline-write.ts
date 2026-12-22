/**
 * Waits for a customer's write only while online. Offline, a Firestore write resolves only once the connection is
 * back, so a screen that awaited it would spin until then: the write stays queued on the phone instead, and
 * `onRefused` runs if the server later refuses it (for example the cutoff passed meanwhile). Online, a refusal throws.
 */
export async function sendOrQueue(write: Promise<unknown>, onRefused: () => void, online: boolean = navigator.onLine): Promise<"sent" | "queued"> {
  if (online) {
    await write;
    return "sent";
  }
  write.catch(onRefused);
  return "queued";
}
