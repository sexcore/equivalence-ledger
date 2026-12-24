# Equivalence Ledger app

Live: https://vein-equivalence-ledger.amd7.workers.dev

Frontend for the Equivalence Ledger intelligent contract on GenLayer
Studio, chain 61999: 0xcCa3f2F3C9CcDcA1C36deC431b8a413b62b19A6A

Reads need no wallet: live claim count from get_count, plus get_claim
by id. Writes connect an injected wallet, switch to Studio chain
61999, preview the exact consensus transaction (recipient contract,
method, args, live fee deposit from sim_getFeeConfig), then send
submit_claim, resolve, or appeal and poll the receipt. Testnet GEN
only.

The equivalence rule is named before judging: exact, comparative, or
undecidable allowed. Comparative is refused for numeric claims.
Validators strip hidden page text before any model reads it.

Honest limits: stripping reduces hidden-text injection, it does not
end it. Visible text can still mislead. Testnet judgment design study,
not a source of truth for real disputes.
