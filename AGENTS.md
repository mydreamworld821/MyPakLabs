# Architecture
- Use Firebase Authentication as the only app login authority, with Google as the only login provider; the owner explicitly replaced Lovable Cloud OAuth.
- Preserve Firebase UIDs when adapting users for existing screens; never fabricate a Lovable Cloud session or grant roles by email. Only Firebase-signed custom claims may grant elevated roles.
- Existing service data still uses Lovable Cloud until explicitly migrated; Firebase sign-in alone does not authorize those requests.
