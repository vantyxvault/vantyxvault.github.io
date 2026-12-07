// Quantum exposure check: reads one address's state from Robinhood Chain's public RPC, in the visitor's browser.
(function () {
  var RPC = "https://rpc.mainnet.chain.robinhood.com";
  var USDG = "0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168";
  var EXPLORER = "https://explorer.mainnet.chain.robinhood.com/address/";
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function amount(hex, decimals) {
    var v = BigInt(hex || "0x0"), d = BigInt(10) ** BigInt(decimals);
    var whole = (v / d).toLocaleString("en-US");
    var frac = (v % d).toString().padStart(decimals, "0").slice(0, decimals > 6 ? 6 : decimals).replace(/0+$/, "");
    return whole + (frac ? "." + frac : "");
  }
  function rpc(calls) {
    return fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(calls.map(function (c, i) { return { jsonrpc: "2.0", id: i, method: c[0], params: c[1] }; })) })
      .then(function (r) { if (!r.ok) throw new Error(r.status === 429 ? "The public RPC is busy. Try again in a few seconds." : "The RPC answered " + r.status + "."); return r.json(); })
      .then(function (j) {
        if (!Array.isArray(j)) throw new Error((j.error && j.error.message) || "Unexpected answer from the RPC.");
        j.sort(function (a, b) { return a.id - b.id; });
        var bad = j.filter(function (x) { return x.error; })[0];
        if (bad) throw new Error(bad.error.message);
        return j.map(function (x) { return x.result; });
      });
  }
  $("f").addEventListener("submit", function (e) {
    e.preventDefault();
    var a = $("addr").value.trim();
    $("err").textContent = "";
    if (!/^0x[0-9a-fA-F]{40}$/.test(a)) { $("out").hidden = true; $("err").textContent = "That isn't a wallet address. It starts with 0x and has 40 more characters (0-9, a-f)."; return; }
    $("go").disabled = true; $("go").textContent = "Checking…";
    var data = "0x70a08231" + a.slice(2).toLowerCase().padStart(64, "0");
    rpc([["eth_getCode", [a, "latest"]], ["eth_getTransactionCount", [a, "latest"]], ["eth_call", [{ to: USDG, data: data }, "latest"]], ["eth_getBalance", [a, "latest"]], ["eth_blockNumber", []]])
      .then(function (r) { show(a, r); })
      .catch(function (x) { $("err").textContent = "Couldn't reach Robinhood Chain: " + x.message; })
      .then(function () { $("go").disabled = false; $("go").textContent = "Check"; });
  });
  function show(a, r) {
    var code = r[0] || "0x", nonce = parseInt(r[1], 16), usdg = amount(r[2], 6), eth = amount(r[3], 18), block = parseInt(r[4], 16);
    var delegated = /^0xef0100/i.test(code), contract = code !== "0x" && !delegated;
    var cls, verdict, text;
    if (contract) {
      cls = "mid"; verdict = "This is a smart contract.";
      text = "No private key sits behind a contract address itself. What counts is who can control it: if an ordinary wallet key owns it, that key's exposure is what matters. Check the owner's address too.";
    } else if (nonce > 0 || delegated) {
      cls = "bad"; verdict = "Exposed: the public key is on chain.";
      text = "This wallet has sent " + nonce.toLocaleString("en-US") + " transaction" + (nonce === 1 ? "" : "s") + " on Robinhood Chain" + (delegated ? " and has delegated its code (EIP-7702), which it also had to sign" : "") + ". Anyone can recover its public key from those signatures. Today that's safe; with a big enough quantum computer, the public key gives away the private key.";
    } else {
      cls = "ok"; verdict = "Not exposed on Robinhood Chain yet.";
      text = "This address has never sent a transaction here, so only the hash of its key is on chain. Its first send will publish the key. If it has sent on another EVM chain, the key is public there already.";
    }
    $("out").innerHTML =
      '<p class="verdict ' + cls + '">' + esc(verdict) + "</p><p class=\"note\">" + esc(text) + "</p>" +
      '<dl class="kv"><dt>Address</dt><dd>' + esc(a) + "</dd>" +
      "<dt>Transactions sent</dt><dd>" + (contract ? "n/a (contract)" : nonce.toLocaleString("en-US")) + "</dd>" +
      "<dt>USDG</dt><dd>" + esc(usdg) + "</dd><dt>ETH</dt><dd>" + esc(eth) + "</dd>" +
      "<dt>Checked at block</dt><dd>" + block.toLocaleString("en-US") + "</dd></dl>" +
      '<p class="note" style="margin-top:14px"><a href="' + EXPLORER + esc(a) + '" target="_blank" rel="noopener">Look it up on the explorer</a></p>';
    $("out").hidden = false;
  }
})();
