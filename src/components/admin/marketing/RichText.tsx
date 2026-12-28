import { useEffect, useRef } from "react";
import { AlignCenter, AlignLeft, AlignRight, Bold, Italic, Link2, List, Underline } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VARIABLES } from "@/lib/marketing";

/** A small text editor for email content: bold, italic, underline, alignment, size, colour, lists and links. */
const RichText = ({ value, onChange, label, minHeight = 160 }: {
  value: string; onChange: (html: string) => void; label: string; minHeight?: number;
}) => {
  const box = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);

  // Only replace the editor's content when the value changed from outside (a template, a loaded draft).
  useEffect(() => {
    if (box.current && value !== last.current) {
      box.current.innerHTML = value || "";
      last.current = value;
    }
  }, [value]);

  const emit = () => {
    const html = box.current?.innerHTML ?? "";
    last.current = html;
    onChange(html);
  };
  const run = (command: string, argument?: string) => {
    box.current?.focus();
    document.execCommand(command, false, argument);
    emit();
  };
  const tool = (title: string, icon: React.ReactNode, command: string) => (
    <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title={title} aria-label={title}
      onMouseDown={(event) => event.preventDefault()} onClick={() => run(command)}>{icon}</Button>
  );
  const select = "h-8 rounded-md border bg-background px-2 text-xs";

  return (
    <div className="rounded-md border">
      <div className="flex flex-wrap items-center gap-1 border-b bg-muted/40 p-1">
        {tool("Bold", <Bold className="h-4 w-4" />, "bold")}
        {tool("Italic", <Italic className="h-4 w-4" />, "italic")}
        {tool("Underline", <Underline className="h-4 w-4" />, "underline")}
        {tool("Align left", <AlignLeft className="h-4 w-4" />, "justifyLeft")}
        {tool("Align centre", <AlignCenter className="h-4 w-4" />, "justifyCenter")}
        {tool("Align right", <AlignRight className="h-4 w-4" />, "justifyRight")}
        {tool("Bullet list", <List className="h-4 w-4" />, "insertUnorderedList")}
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title="Add link" aria-label="Add link"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            const url = window.prompt("Link address (https://...)");
            if (url && /^https?:\/\//i.test(url.trim())) run("createLink", url.trim());
          }}><Link2 className="h-4 w-4" /></Button>
        <select className={select} aria-label="Font size" value="" onChange={(event) => event.target.value && run("fontSize", event.target.value)}>
          <option value="">Size</option><option value="2">Small</option><option value="3">Normal</option>
          <option value="5">Large</option><option value="6">Extra large</option>
        </select>
        <label className="flex items-center gap-1 text-xs text-muted-foreground px-1">
          Colour
          <input type="color" aria-label="Text colour" className="h-7 w-8 cursor-pointer rounded border bg-background p-0.5"
            onChange={(event) => run("foreColor", event.target.value)} />
        </label>
        <select className={select} aria-label="Insert variable" value=""
          onChange={(event) => event.target.value && run("insertText", `{{${event.target.value}}}`)}>
          <option value="">Insert variable</option>
          {VARIABLES.map((name) => <option key={name} value={name}>{`{{${name}}}`}</option>)}
        </select>
      </div>
      <div
        ref={box}
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        className="prose-sm max-w-none p-3 text-sm outline-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-primary [&_a]:underline [&_p]:mb-2"
        style={{ minHeight }}
      />
    </div>
  );
};

export default RichText;
