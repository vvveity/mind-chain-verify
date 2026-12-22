# Contributing

Thank you for looking at this closely. Being checked is what the tool is for.

## What helps most

- **A way to fool it.** If you can change a chain so that the verifier still says OK, and it is not already listed under [What it does not prove](README.md#what-it-does-not-prove), that is the most useful report you can send. Please follow [SECURITY.md](SECURITY.md) for it.
- **A second implementation.** [docs/format.md](docs/format.md) describes the format and [test/vectors.json](test/vectors.json) has values to test against. If the document is not enough to write a verifier in another language, open an issue and tell us what is missing.
- **Clearer words.** If a sentence in the README confused you, it will confuse others too.

## Working on the code

You need Node.js 20 or newer. There is nothing to install.

```sh
git clone https://github.com/vvveity/mind-chain-verify
cd mind-chain-verify
npm test
```

`lib/verify.mjs` holds the rules. Every function there is pure: data in, list of problems out. `lib/fetch.mjs` reads the public API, and `bin/` is the command line.

Three rules keep it easy to audit:

1. **No dependencies.** `node:crypto` is all it needs.
2. **Every rule has a test that breaks it.** A new check comes with a test that fails without it.
3. **Say what a check does not prove.** If a change widens or narrows a claim, change the README as well.

## Pull requests

Keep them small and explain the reason. For anything large, open an issue first, so that nobody writes code that cannot be merged.

By sending a change you agree that it is released under the [MIT license](LICENSE), and that you follow the [code of conduct](CODE_OF_CONDUCT.md).
