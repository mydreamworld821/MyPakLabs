/** True when the messaging service says this device no longer exists. */
export const isStaleToken = (status: number, details: string) =>
  status === 404 || (status === 400 && /registration token/i.test(details));
