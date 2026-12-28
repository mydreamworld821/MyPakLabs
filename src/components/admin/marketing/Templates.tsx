import { useState } from "react";
import { Eye, Wand2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CAMPAIGN_TEMPLATES, emptyCampaign, ROLE_LABEL, SAMPLE_READERS, type CampaignTemplate, type Settings } from "@/lib/marketing";
import EmailPreview from "./EmailPreview";

const Templates = ({ settings, go }: { settings: Settings; go: (tab: string, extra?: Record<string, string>) => void }) => {
  const [open, setOpen] = useState<CampaignTemplate | null>(null);
  const asCampaign = (template: CampaignTemplate) => ({
    ...emptyCampaign(settings), name: template.name, subject: template.subject, preview_text: template.preview_text, design: template.design, link: template.link,
  });
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {CAMPAIGN_TEMPLATES.map((template) => (
        <Card key={template.id}>
          <CardContent className="flex h-full flex-col gap-3 p-4">
            <Badge variant="secondary" className="self-start">{template.type}</Badge>
            <div className="flex-1">
              <p className="font-semibold">{template.name}</p>
              <p className="mt-1 text-sm">{template.subject}</p>
              <p className="mt-1 text-xs text-muted-foreground">{template.preview_text}</p>
              <p className="mt-2 text-xs text-muted-foreground">For: {template.roles.map((role) => ROLE_LABEL[role]).join(", ")}</p>
              <p className="text-xs text-muted-foreground">Button: {template.design.cta_text} → {template.link.name}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" className="flex-1" onClick={() => setOpen(template)}><Eye className="mr-1 h-4 w-4" /> Preview</Button>
              <Button size="sm" className="flex-1" onClick={() => go("create", { template: template.id })}><Wand2 className="mr-1 h-4 w-4" /> Use template</Button>
            </div>
          </CardContent>
        </Card>
      ))}
      {open && (
        <Dialog open onOpenChange={(isOpen) => !isOpen && setOpen(null)}>
          <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
            <DialogHeader><DialogTitle>{open.name}</DialogTitle><DialogDescription>Shown with a sample person. You can change every part after choosing it.</DialogDescription></DialogHeader>
            <EmailPreview campaign={asCampaign(open)} settings={settings} reader={SAMPLE_READERS[open.roles[0]]} mode="desktop" height={560} />
            <Button onClick={() => go("create", { template: open.id })}><Wand2 className="mr-1 h-4 w-4" /> Use this template</Button>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default Templates;
