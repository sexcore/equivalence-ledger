
const CFG = {"contract": "0xcCa3f2F3C9CcDcA1C36deC431b8a413b62b19A6A", "submit": "submit_claim", "item": "get_claim", "noun": "claim", "stats": null, "fields": [["statement", "Claim statement", "The page states the number 42"], ["evidence_url", "Evidence URL (https)", "https://raw.githubusercontent.com/sexcore/vein-builds/main/twin-canary/fixtures/canary_control.html"]], "select": ["rule", "Equivalence rule", ["exact", "undecidable", "comparative"]]};
const RPC = "https://studio.genlayer.com/api";
const CONSENSUS = "0xb7278A61aa25c888815aFC32Ad3cC52fF24fE575";
const SELECTOR = "0x35a251fb";
const CHAIN_ID = 61999, CHAIN_ID_HEX = "0xf22f";
let account = null, chainId = null, pending = null, connecting = false;
const $ = id => document.getElementById(id);
function shortAddress(a){ return a ? a.slice(0,6) + "..." + a.slice(-4) : ""; }
function clearPreview(message){
  pending = null;
  $("send").disabled = true;
  if (message) $("preview").textContent = message;
}
function setWalletState(){
  const btn = $("connect");
  btn.disabled = connecting;
  if (connecting){
    btn.textContent = "Connecting wallet...";
    $("acct").textContent = "waiting for wallet approval";
    return;
  }
  if (!account){
    btn.textContent = "Connect wallet, Studio chain 61999";
    $("acct").textContent = "not connected, reads need no wallet";
    return;
  }
  const wrongChain = chainId !== null && chainId !== CHAIN_ID;
  btn.textContent = (wrongChain ? "Switch to Studio 61999, " : "Connected ") +
    shortAddress(account) + (wrongChain ? "" : " · reconnect");
  $("acct").textContent = account + (wrongChain
    ? "\nwrong chain " + chainId + ", switch to GenLayer Studio 61999 before preview"
    : "\nGenLayer Studio chain 61999");
}
function log(m){ $("out").textContent = typeof m === "string" ? m : JSON.stringify(m, null, 2); }
async function rpc(method, params){
  const r = await fetch(RPC, {method:"POST", headers:{"Content-Type":"application/json"},
    body: JSON.stringify({jsonrpc:"2.0", id:1, method, params})});
  const j = await r.json();
  if (j.error) throw new Error(method + ": " + JSON.stringify(j.error));
  return j.result;
}
function uleb(n){ const o=[]; n = BigInt(n);
  while (true){ let x = Number(n & 127n); n >>= 7n;
    if (n){ o.push(x | 128); } else { o.push(x); return o; } } }
function gl(v){
  if (typeof v === "string"){ const b = [...new TextEncoder().encode(v)];
    return [...uleb((b.length << 3) | 4), ...b]; }
  if (typeof v === "number" || typeof v === "bigint") return uleb((BigInt(v) << 3n) | 1n);
  if (Array.isArray(v)) return [...uleb((v.length << 3) | 5), ...v.flatMap(gl)];
  const keys = Object.keys(v).sort(); let o = uleb((keys.length << 3) | 6);
  for (const k of keys){ const kb = [...new TextEncoder().encode(k)];
    o = [...o, ...uleb(kb.length), ...kb, ...gl(v[k])]; }
  return o;
}
function decode(hex){
  const b = []; const h = hex.startsWith("0x") ? hex.slice(2) : hex;
  for (let i = 0; i < h.length; i += 2) b.push(parseInt(h.substr(i,2),16));
  let p = 0;
  function rd(){ let n = 0n, s = 0n;
    while (true){ const x = b[p++]; n |= BigInt(x & 127) << s; s += 7n;
      if (!(x & 128)) return n; } }
  function val(){ const t = rd(), type = Number(t & 7n), len = t >> 3n;
    if (type === 1) return Number(len);
    if (type === 4){ const s = new TextDecoder().decode(new Uint8Array(b.slice(p, p + Number(len))));
      p += Number(len); return s; }
    if (type === 5){ const a = []; for (let i = 0; i < Number(len); i++) a.push(val()); return a; }
    if (type === 6){ const o = {}; for (let i = 0; i < Number(len); i++){
      const kl = Number(rd()); const k = new TextDecoder().decode(new Uint8Array(b.slice(p, p + kl)));
      p += kl; o[k] = val(); } return o; }
    return "type" + type + ":" + len; }
  return val();
}
async function read(method, args){
  // gen_call data is RLP [calldata, leader_only]; plain calldata
  // fails RLP parsing for int args (proved live 2026-12-19).
  const payload = rlpList([gl({"": method, "args": args}), [0]]);
  const data = "0x" + payload.map(x => x.toString(16).padStart(2,"0")).join("");
  const r = await rpc("gen_call", [{type:"read", to:CFG.contract,
    from:"0x0000000000000000000000000000000000000000", data}]);
  const v = decode(r);
  try { return JSON.parse(v); } catch(e){ return v; }
}
function word(n){ return BigInt(n).toString(16).padStart(64, "0"); }
function addrWord(a){ return "000000000000000000000000" + a.slice(2).toLowerCase(); }
function rlpBytes(b){
  if (b.length === 1 && b[0] < 128) return b;
  if (b.length <= 55) return [128 + b.length, ...b];
  const lb = []; let n = b.length; while (n){ lb.unshift(n & 255); n >>= 8; }
  return [183 + lb.length, ...lb, ...b];
}
function rlpList(items){
  const payload = items.flatMap(rlpBytes);
  if (payload.length <= 55) return [192 + payload.length, ...payload];
  const lb = []; let n = payload.length; while (n){ lb.unshift(n & 255); n >>= 8; }
  return [247 + lb.length, ...lb, ...payload];
}
async function buildTx(method, args){
  if (!account) throw new Error("Connect wallet first");
  const fee = (await rpc("sim_getFeeConfig", [])).defaultFees;
  const d = fee.distribution;
  const call = gl({"": method, "args": args});
  const payload = rlpList([call, [0]]);
  const payloadHex = payload.map(x => x.toString(16).padStart(2,"0")).join("");
  // Default execution budget equals the GenVM start floor; a storage
  // write dies out_of_storage at that budget (proved live 2026-12-19).
  // Scale budget x20, the proven deploy distribution.
  const budget = BigInt(d.executionBudgetPerRound) * 20n;
  const feeValue = budget + (BigInt(fee.feeValue) - BigInt(d.executionBudgetPerRound));
  const feesHead = [d.leaderTimeunitsAllocation, d.validatorTimeunitsAllocation,
    d.appealRounds, budget.toString(), d.executionConsumed,
    d.totalMessageFees].map(word).join("") + word(320) +
    [d.maxPriceGenPerTimeUnit, d.storageFeeMaxGasPrice, d.receiptFeeMaxGasPrice].map(word).join("");
  const feesTail = word(d.rotations.length) + d.rotations.map(word).join("");
  const feesEnc = feesHead + feesTail;
  const cdEnc = word(payload.length) + payloadHex +
    "00".repeat((32 - payload.length % 32) % 32);
  const allocEnc = word(0);
  const feesOff = 320, cdOff = feesOff + feesEnc.length / 2,
        allocOff = cdOff + cdEnc.length / 2;
  const validUntil = Math.floor(Date.now() / 1000) + 3600;
  const head = addrWord(account) + addrWord(CFG.contract) + word(5) + word(3) +
    word(validUntil) + word(0) + word(0) + word(feesOff) + word(cdOff) + word(allocOff);
  const data = SELECTOR + word(32) + head + feesEnc + cdEnc + allocEnc;
  return {from: account, to: CONSENSUS, value: "0x" + feeValue.toString(16),
    data, method, args, feeValue: feeValue.toString(), validUntil};
}
function validatePreview(method, args){
  if (!window.ethereum) throw new Error("No injected wallet found. Connect a wallet first.");
  if (!account) throw new Error("Wallet not connected. Click Connect wallet first.");
  if (chainId !== CHAIN_ID) throw new Error("Wrong chain " + chainId + ". Switch to GenLayer Studio 61999 first.");
  if (method === CFG.submit){
    const [statement, evidenceUrl, rule] = args;
    if (!statement) throw new Error("Claim statement is empty.");
    let url;
    try { url = new URL(evidenceUrl); } catch(e){ throw new Error("Evidence URL is not a valid URL."); }
    if (url.protocol !== "https:") throw new Error("Evidence URL must use https.");
    if (!CFG.select[2].includes(rule)) throw new Error("Choose exact, undecidable, or comparative.");
  } else if (method === "resolve" || method === "appeal"){
    if (!Number.isInteger(args[0]) || args[0] < 0) throw new Error("Claim id must be a whole number, 0 or more.");
  }
}
async function preview(method, args){
  clearPreview("building exact transaction preview...");
  try {
    await refreshChainId();
    validatePreview(method, args);
    pending = await buildTx(method, args);
  } catch(e){
    clearPreview("preview refused: " + (e && e.message ? e.message : String(e)));
    throw e;
  }
  $("preview").textContent =
    "PREVIEW, read before signing\nchain: GenLayer Studio 61999\nfrom: " + pending.from +
    "\nto (consensus): " + pending.to + "\nrecipient contract: " + CFG.contract +
    "\nmethod: " + method + "\nargs: " + JSON.stringify(args) +
    "\nvalue (fee deposit, test GEN wei): " + pending.feeValue +
    "\nvalidUntil: " + pending.validUntil +
    "\nStop if your wallet shows another chain, an approval, or a different target.";
  $("send").disabled = false;
}
async function send(){
  if (!pending) return;
  await refreshChainId();
  validatePreview(pending.method, pending.args);
  if (pending.from.toLowerCase() !== account.toLowerCase())
    throw new Error("Connected account changed. Preview again before sending.");
  if (pending.validUntil <= Math.floor(Date.now() / 1000))
    throw new Error("Preview expired. Preview again before sending.");
  const hash = await window.ethereum.request({method:"eth_sendTransaction",
    params:[{from:pending.from, to:pending.to, value:pending.value, data:pending.data}]});
  log("sent " + hash + "\nwaiting for receipt...");
  for (let i = 0; i < 60; i++){
    await new Promise(r => setTimeout(r, 5000));
    const rc = await rpc("eth_getTransactionReceipt", [hash]).catch(() => null);
    if (rc){ log({tx: hash, status: rc.status, block: rc.blockNumber,
      explorer: "https://explorer-studio.genlayer.com/tx/" + hash});
      await refresh(); return; }
  }
  log("sent " + hash + " receipt not seen yet, check explorer");
}
async function refreshChainId(){
  if (!window.ethereum){ chainId = null; setWalletState(); return null; }
  const hex = await window.ethereum.request({method:"eth_chainId"});
  chainId = parseInt(hex, 16);
  setWalletState();
  return chainId;
}
async function ensureStudioChain(){
  await refreshChainId();
  if (chainId === CHAIN_ID) return;
  try { await window.ethereum.request({method:"wallet_switchEthereumChain",
    params:[{chainId:CHAIN_ID_HEX}]}); }
  catch(e){
    if (e && e.code !== 4902) throw e;
    await window.ethereum.request({method:"wallet_addEthereumChain", params:[{
      chainId:CHAIN_ID_HEX, chainName:"GenLayer Studio",
      rpcUrls:["https://studio.genlayer.com/api"],
      nativeCurrency:{name:"GEN", symbol:"GEN", decimals:18},
      blockExplorerUrls:["https://explorer-studio.genlayer.com"]}]});
  }
  await refreshChainId();
  if (chainId !== CHAIN_ID) throw new Error("Wallet stayed on chain " + chainId + ". Switch to GenLayer Studio 61999.");
}
async function connect(){
  if (!window.ethereum){ log("No injected wallet found. Reads still work below."); setWalletState(); return; }
  if (connecting) return;
  connecting = true; setWalletState();
  try {
    const accs = await window.ethereum.request({method:"eth_requestAccounts"});
    if (!accs || !accs[0]) throw new Error("Wallet returned no account.");
    const changed = !account || account.toLowerCase() !== accs[0].toLowerCase();
    account = accs[0];
    await ensureStudioChain();
    if (changed) clearPreview("wallet connected. Preview submit to build the exact transaction.");
  } finally {
    connecting = false; setWalletState();
  }
}
async function restoreWallet(){
  if (!window.ethereum){ setWalletState(); return; }
  const accs = await window.ethereum.request({method:"eth_accounts"}).catch(() => []);
  account = accs && accs[0] ? accs[0] : null;
  await refreshChainId().catch(() => setWalletState());
}
async function refresh(){
  const count = await read("get_count", []);
  let extra = "";
  if (CFG.stats) extra = "\nstats: " + JSON.stringify(await read(CFG.stats, []));
  $("state").textContent = CFG.noun + " count on-chain: " + count + extra;
  if (count > 0) $("itemid").value = count - 1;
}
async function loadItem(){
  const id = Number($("itemid").value || 0);
  log(await read(CFG.item, [id]));
}
function formArgs(){
  return CFG.fields.map(f => $(f[0]).value.trim()).concat([$(CFG.select[0]).value]);
}
window.addEventListener("load", () => {
  const previewError = e => log("preview refused: " + (e && e.message ? e.message : String(e)));
  $("connect").onclick = () => connect().catch(e => {
    setWalletState(); log("connect refused: " + (e && e.message ? e.message : String(e)));
  });
  $("refresh").onclick = () => refresh().catch(e => log(String(e)));
  $("load").onclick = () => loadItem().catch(e => log(String(e)));
  $("submit").onclick = () => preview(CFG.submit, formArgs()).catch(previewError);
  $("resolve").onclick = () => preview("resolve", [Number($("itemid").value || 0)]).catch(previewError);
  $("appeal").onclick = () => preview("appeal", [Number($("itemid").value || 0)]).catch(previewError);
  $("send").onclick = () => send().catch(e => {
    clearPreview("send refused: " + (e && e.message ? e.message : String(e)));
    log(String(e && e.message ? e.message : e));
  });
  ["statement","evidence_url","rule","itemid"].forEach(id => {
    $(id).addEventListener("input", () => {
      if (pending) clearPreview("form changed. Preview again to rebuild the exact transaction.");
    });
    $(id).addEventListener("change", () => {
      if (pending) clearPreview("form changed. Preview again to rebuild the exact transaction.");
    });
  });
  if (window.ethereum && window.ethereum.on){
    window.ethereum.on("accountsChanged", accs => {
      account = accs && accs[0] ? accs[0] : null;
      clearPreview(account ? "account changed. Preview again." : "wallet disconnected.");
      setWalletState();
    });
    window.ethereum.on("chainChanged", hex => {
      chainId = parseInt(hex, 16);
      clearPreview(chainId === CHAIN_ID ? "chain changed. Preview again." :
        "wrong chain " + chainId + ". Switch to GenLayer Studio 61999.");
      setWalletState();
    });
  }
  setWalletState();
  restoreWallet().catch(e => log(String(e)));
  refresh().catch(e => log("read failed: " + e));
});
