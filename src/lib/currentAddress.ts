import { invokeFunction } from "@/lib/invokeFunction";

/** The Google Maps address of a GPS position, or null when it could not be looked up. */
export const addressFor = async (lat: number, lng: number): Promise<string | null> => {
  const { data, error } = await invokeFunction("reverse-geocode", { body: { lat, lng } });
  if (error) return null;
  return typeof data?.address === "string" && data.address ? data.address : null;
};
