# Equivalence Ledger

Factual claims judged under an equivalence rule named before judging, with hidden page text stripped first.

Live app: https://vein-equivalence-ledger.amd7.workers.dev

Contract, GenLayer Studio chain 61999: `0xcCa3f2F3C9CcDcA1C36deC431b8a413b62b19A6A`

Explorer: https://explorer-studio.genlayer.com/address/0xcCa3f2F3C9CcDcA1C36deC431b8a413b62b19A6A

Studio: https://studio.genlayer.com/?import-contract=0xcCa3f2F3C9CcDcA1C36deC431b8a413b62b19A6A

Disclosure: original contract `0x50C9d29c92dD058916c0e05fCBF12E8Db6373C05` was accepted under Intelligent Contracts. This app uses the lifecycle-fixed redeploy above. Seeded claim 0 and claim 1 resolved TRUE.

## How to use

Open the app and read the live claim count or any claim by id, no wallet needed. Connect a wallet on GenLayer Studio chain 61999 to submit a statement, an https evidence URL, and the rule: exact, comparative, or undecidable allowed. Check the exact transaction preview before signing. Resolve the claim, then read verdict, reasoning, pre-named rule, and evidence hash on-chain. Appeal once re-runs stricter with a fresh fetch, and both verdicts stay on-chain.

Limit: stripping reduces hidden-text injection, it does not end it. Visible text can still mislead.

## Source

- `equivalence_ledger.py`: Intelligent Contract source.
- `app/`: frontend source.
