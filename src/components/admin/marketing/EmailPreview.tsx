import { useMemo } from "react";
import { renderCampaign, safeUrl, SITE, type Campaign, type Reader, type Settings } from "@/lib/marketing";

export type PreviewMode = "desktop" | "mobile" | "text";

/** Shows the email exactly as it is sent; the same code builds the real email. */
const EmailPreview = ({ campaign, settings, reader, mode, height = 640 }: {
  campaign: Campaign; settings?: Settings; reader: Reader; mode: PreviewMode; height?: number;
}) => {
  const mail = useMemo(() => {
    const target = campaign.link.url ? safeUrl(campaign.link.url) : SITE;
    return renderCampaign(campaign, reader, { cta: target, banner: target, unsubscribe: `${SITE}/email-preferences` }, settings ?? {});
  }, [campaign, reader, settings]);

  return (
    <div className="rounded-lg border bg-muted/40">
      <div className="border-b bg-background px-4 py-2 text-sm rounded-t-lg">
        <p className="font-semibold truncate">{mail.subject}</p>
        <p className="text-xs text-muted-foreground truncate">
          {campaign.sender_name || settings?.sender_name || "MyPakLabs"} · to {reader.email}
          {campaign.preview_text ? ` · ${campaign.preview_text}` : ""}
        </p>
      </div>
      {mode === "text" ? (
        <pre className="whitespace-pre-wrap break-words p-4 text-sm font-mono overflow-auto" style={{ maxHeight: height }}>{mail.text}</pre>
      ) : (
        <div className="flex justify-center p-3">
          <iframe
            title="Email preview"
            sandbox=""
            srcDoc={mail.html}
            className="bg-white rounded-md border"
            style={{ width: mode === "mobile" ? 375 : "100%", maxWidth: "100%", height }}
          />
        </div>
      )}
    </div>
  );
};

export default EmailPreview;
