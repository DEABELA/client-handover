# Accounts and ownership

A private list of who owns what. A client who can't reach their own domain is the most common handover disaster.

Never write a password, key or recovery code. Only say where it's kept. If the repository is public, add `docs/access.md` to
`handover/.gitignore`.

Sections:
- **Accounts** - a table: account, what it's for, address, whose email owns it, who else gets in, client has access?
  Cover the domain, hosting, code, database, email, payments, analytics and every service from the scan.
- **Move to the client** - `- [ ]` one line per account not in the client's name yet, with the first step.
- **After delivery** - `- [ ]` change shared passwords, turn on two-step log-in, remove people who've left, agree who keeps access and why.

You can't see who owns an account from the code. Put `[ask: ...]` in each cell you don't know, and ask in one go.
