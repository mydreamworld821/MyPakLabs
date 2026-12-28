export interface MouTerms {
  labName: string;
  representative: string;
  patientDiscount: number;
  platformShare: number;
}

/** The Memorandum of Understanding between a lab and MyPakLabs, with the agreed percentages filled in. */
export const mouClauses = ({ labName, representative, patientDiscount, platformShare }: MouTerms): { title: string; text: string }[] => {
  const lab = labName || "the Lab";
  return [
    {
      title: "1. Parties",
      text: `This Memorandum of Understanding is between MyPakLabs ("the Platform") and ${lab} ("the Lab"), represented by ${representative || "its authorised representative"}.`,
    },
    {
      title: "2. Listing",
      text: "The Platform lists the Lab, its branches, tests, prices and health packages for patients. The Lab keeps these details correct and up to date from its Lab Dashboard.",
    },
    {
      title: "3. Patient discount",
      text: `The Lab gives patients who book through MyPakLabs a discount of ${patientDiscount}% (or the discounted price shown for each test) when they present their MyPakLabs booking ID within its validity period.`,
    },
    {
      title: "4. MyPakLabs share",
      text: `The Lab pays the Platform ${platformShare}% of the discounted amount paid by each patient whose booking is completed or whose discount is availed. The remaining ${Math.max(100 - platformShare, 0)}% stays with the Lab.`,
    },
    {
      title: "5. Bookings",
      text: "The Lab accepts or declines each booking promptly in its Lab Dashboard and marks the booking completed after the patient's tests are done.",
    },
    {
      title: "6. Report and settlement",
      text: "The report in the Lab Dashboard (patients booked, discounts availed and the share of each party) is the agreed record. Shares are settled monthly on the basis of that report.",
    },
    {
      title: "7. Quality and confidentiality",
      text: "The Lab holds the licences required to operate, follows professional standards, and uses patient information only to serve the booking and keeps it confidential.",
    },
    {
      title: "8. Changes and ending",
      text: "The percentages change only when both parties agree and MyPakLabs records the change. Either party may end this understanding with 30 days' written notice. The Platform may take the Lab offline if these terms are not followed.",
    },
  ];
};
