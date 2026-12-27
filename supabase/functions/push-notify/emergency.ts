// What an emergency nursing push alert says, who gets it and where it opens.
// The wording is fixed here and built from the saved request, never from the sender.

export const EMERGENCY_EVENTS = ["created", "offer", "counter", "accepted", "status"] as const;
export type EmergencyEvent = (typeof EMERGENCY_EVENTS)[number];
export type EmergencyAudience = "nurses" | "patient" | "nurse";

export interface EmergencyAlert {
  title: string;
  body: string;
  data: Record<string, string>;
}

const URGENCY_TITLE: Record<string, string> = {
  critical: "CRITICAL: New Emergency Request",
  within_1_hour: "URGENT: New Emergency Request",
  scheduled: "New Nursing Request",
};

/**
 * Who should hear about the event, given who caused it. `null` means the caller may not announce it:
 * only the patient announces a new request, a counter offer or a chosen nurse; only a nurse announces an offer.
 */
export function emergencyAudience(input: {
  event: EmergencyEvent;
  callerUid: string;
  patientUid: string | null;
  acceptedNurseUid: string | null;
  status: string | null;
}): EmergencyAudience | null {
  const isPatient = !!input.patientUid && input.callerUid === input.patientUid;
  const isChosenNurse = !!input.acceptedNurseUid && input.callerUid === input.acceptedNurseUid;
  switch (input.event) {
    case "created": return isPatient && input.status === "live" ? "nurses" : null;
    case "offer": return !isPatient && input.status === "live" ? "patient" : null;
    case "counter": return isPatient && input.status === "live" ? "nurse" : null;
    case "accepted": return isPatient && input.status === "accepted" ? "nurse" : null;
    case "status":
      if (isChosenNurse) return "patient";
      return isPatient && input.acceptedNurseUid ? "nurse" : null;
  }
}

const STATUS_FOR_PATIENT: Record<string, string> = {
  in_progress: "Your nurse has started the visit.",
  completed: "Your nurse marked the visit as completed. Please rate your nurse.",
};

export function emergencyAlert(input: {
  event: EmergencyEvent;
  audience: EmergencyAudience;
  id: string;
  status?: string | null;
  urgency?: string | null;
}): EmergencyAlert {
  const base = { entityId: input.id, requestId: input.id, event: input.event, senderRole: "system" };
  const patientUrl = `/emergency-request/${input.id}`;

  if (input.audience === "nurses") {
    const urgency = input.urgency && input.urgency in URGENCY_TITLE ? input.urgency : "";
    return {
      title: URGENCY_TITLE[urgency] ?? "New Emergency Request",
      body: "A patient needs a nurse. Open the emergency feed to see the details and send your offer.",
      data: { ...base, type: "emergency", ...(urgency ? { urgency } : {}), priority: "critical", url: "/nurse-emergency-feed" },
    };
  }

  if (input.audience === "patient") {
    if (input.event === "offer") {
      return {
        title: "A nurse sent you an offer",
        body: "Open your emergency request to see the price and arrival time, then accept or counter.",
        data: { ...base, type: "appointment", priority: "high", url: patientUrl },
      };
    }
    return {
      title: "Emergency request update",
      body: STATUS_FOR_PATIENT[input.status ?? ""] ?? "Open your emergency request to see the latest.",
      data: { ...base, type: "appointment", priority: "high", url: patientUrl },
    };
  }

  if (input.event === "counter") {
    return {
      title: "The patient sent a counter offer",
      body: "Open the emergency feed to accept the price or send a new one.",
      data: { ...base, type: "appointment", priority: "high", url: "/nurse-emergency-feed" },
    };
  }
  if (input.event === "accepted") {
    return {
      title: "Your offer was accepted",
      body: "The patient is waiting for you. Open the job to see the address and start.",
      data: { ...base, type: "appointment", priority: "critical", url: `/nurse-active-job/${input.id}` },
    };
  }
  return {
    title: "Emergency request update",
    body: input.status === "cancelled"
      ? "The patient cancelled this emergency request."
      : "Open your dashboard to see the latest on this request.",
    data: { ...base, type: "appointment", priority: "high", url: "/nurse-dashboard" },
  };
}
