import { describe, expect, it } from "vitest";
import { ownsDocument, ownsPicture } from "../../supabase/functions/provider-register/rules";

const uid = "AbC123xyz";
const base = "https://firebasestorage.googleapis.com/v0/b/mypaklabs-4e035.firebasestorage.app/o/";

describe("files attached to a provider application", () => {
  it("accepts a document only from the applicant's own folder", () => {
    expect(ownsDocument(uid, `${uid}/cnic_url-1.pdf`)).toBe(true);
    expect(ownsDocument(uid, "someone-else/cnic_url-1.pdf")).toBe(false);
    expect(ownsDocument(uid, `${uid}/../other/cnic.pdf`)).toBe(false);
    expect(ownsDocument(uid, "https://example.com/cnic.pdf")).toBe(false);
  });

  it("accepts a picture only from the applicant's own folder in the app's storage", () => {
    expect(ownsPicture(uid, "doctor-photos", `${base}doctor-photos%2F${uid}%2Fphoto_url-1.jpg?alt=media&token=t`)).toBe(true);
    expect(ownsPicture(uid, "doctor-photos", `${base}doctor-photos%2Fother%2Fphoto_url-1.jpg?alt=media`)).toBe(false);
    expect(ownsPicture(uid, "doctor-photos", `${base}nurse-photos%2F${uid}%2Fphoto.jpg`)).toBe(false);
    expect(ownsPicture(uid, "doctor-photos", "https://evil.example/doctor-photos/x.jpg")).toBe(false);
  });
});
