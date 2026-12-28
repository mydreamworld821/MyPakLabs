import { mouClauses, type MouTerms } from "@/lib/labMou";

interface Props extends MouTerms {
  signedName?: string | null;
  signedOn?: string | null;
}

/** The MOU text with the agreed percentages; used on the application form, the dashboard and the admin review. */
const MouDocument = ({ signedName, signedOn, ...terms }: Props) => (
  <div className="space-y-3 text-sm">
    <h3 className="text-base font-semibold text-foreground">Memorandum of Understanding</h3>
    <p className="text-xs text-muted-foreground">Between MyPakLabs and {terms.labName || "the Lab"}</p>
    {mouClauses(terms).map((clause) => (
      <div key={clause.title}>
        <p className="font-medium text-foreground">{clause.title}</p>
        <p className="text-muted-foreground">{clause.text}</p>
      </div>
    ))}
    {signedName && (
      <div className="border-t border-border pt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Signed for the Lab</p>
          <p className="font-medium text-foreground">{signedName}</p>
          {signedOn && <p className="text-xs text-muted-foreground">on {signedOn}</p>}
        </div>
        <div>
          <p className="text-xs text-muted-foreground">For the Platform</p>
          <p className="font-medium text-foreground">MyPakLabs</p>
        </div>
      </div>
    )}
  </div>
);

export default MouDocument;
