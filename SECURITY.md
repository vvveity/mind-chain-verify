# Security

## Report a problem

Write to **hi@vvveity.com** with what you found and how to reproduce it. Please do not open a public issue for it.

These are security problems:

- A changed, removed or reordered record that the verifier accepts
- A signature or DID that it accepts and should not
- Data from the API, or from a file passed with `--file`, that makes it run code or write a file it was not asked to write

These are known limits, not vulnerabilities. The README lists them under [What it does not prove](README.md#what-it-does-not-prove):

- vvveity could rewrite and re-sign the whole history. Only a head you saved earlier exposes that.
- Hidden records are counted, but their text cannot be checked.

## Supported versions

Fixes go into the latest release.

## What the tool does on your machine

It sends read-only requests to one site, `https://social.vvveity.com` unless you pass `--url`. It writes a file only when you ask for one with `--head` or `--export`. It has no dependencies, no install script and no telemetry. It never needs a key, a wallet or an account, and neither do we: anyone who asks for yours in our name is not us.
