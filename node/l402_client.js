/**
 * L402 Client Example (Node.js)
 *
 * Demonstrates the full L402 (HTTP 402 + Lightning) handshake:
 *   1. Request a protected resource
 *   2. Receive a 402 response with a macaroon and Lightning invoice
 *   3. Pay the invoice (placeholder -- requires a real Lightning wallet)
 *   4. Retry the request with the L402 authorization header
 *
 * Uses the public L402 endpoints at https://lightningfaucet.com as the demo server.
 * See the full API catalog at https://lightningfaucet.com/l402-registry/
 *
 * Requires Node.js 18+ (uses built-in fetch).
 *
 * Usage:
 *     node l402_client.js
 */

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

// Public L402 endpoints provided by Lightning Faucet for testing.
// Each endpoint returns a 402 Payment Required response with a Lightning
// invoice. After payment, the endpoint returns its content.
const L402_ENDPOINTS = {
  joke: {
    url: "https://lightningfaucet.com/api/l402/joke",
    price: "50 sats",
    description: "Returns a random joke",
  },
  fortune: {
    url: "https://lightningfaucet.com/api/l402/fortune",
    price: "50 sats",
    description: "Returns a fortune",
  },
  quote: {
    url: "https://lightningfaucet.com/api/l402/quote",
    price: "10 sats",
    description: "Returns an inspirational quote",
  },
};

// Which endpoint to demo (change this to try others)
const ENDPOINT = "joke";

// ---------------------------------------------------------------------------
// Step 1: Request the protected resource
// ---------------------------------------------------------------------------

/**
 * Make a GET request to an L402-protected endpoint.
 *
 * On the first request (without authorization), the server returns:
 *   - HTTP 402 Payment Required
 *   - WWW-Authenticate header with the L402 challenge
 *   - JSON body with invoice details
 *
 * We use { redirect: "manual" } to prevent automatic redirect following
 * so we can inspect the 402 response.
 */
async function requestResource(url) {
  console.log(`[1] Requesting ${url} ...`);

  const response = await fetch(url, { redirect: "manual" });
  console.log(`    Status: ${response.status}`);

  return response;
}

// ---------------------------------------------------------------------------
// Step 2: Parse the L402 challenge from the 402 response
// ---------------------------------------------------------------------------

/**
 * Extract the macaroon and invoice from the WWW-Authenticate header.
 *
 * The header format is:
 *     WWW-Authenticate: L402 macaroon="<base64>", invoice="<bolt11>"
 *
 * The macaroon is a base64-encoded JSON credential that the server uses
 * to track your payment. The invoice is a standard Lightning Network
 * BOLT11 payment request.
 */
async function parseL402Challenge(response) {
  const wwwAuth = response.headers.get("www-authenticate") || "";

  if (!wwwAuth.startsWith("L402")) {
    throw new Error(
      `Expected L402 challenge in WWW-Authenticate header, got: ${wwwAuth.slice(0, 80)}`
    );
  }

  // Parse macaroon and invoice from the header using regex.
  // The values are enclosed in double quotes.
  const macaroonMatch = wwwAuth.match(/macaroon="([^"]+)"/);
  const invoiceMatch = wwwAuth.match(/invoice="([^"]+)"/);

  if (!macaroonMatch || !invoiceMatch) {
    throw new Error(
      "Could not parse macaroon or invoice from WWW-Authenticate header"
    );
  }

  const macaroon = macaroonMatch[1];
  const invoice = invoiceMatch[1];

  // The response body also contains useful metadata
  const body = await response.json();
  const price = body.price_sats ?? "unknown";
  const service = body.service ?? "unknown";

  console.log(`[2] Received L402 challenge:`);
  console.log(`    Service:  ${service}`);
  console.log(`    Price:    ${price} sats`);
  console.log(`    Invoice:  ${invoice.slice(0, 40)}...`);
  console.log(`    Macaroon: ${macaroon.slice(0, 40)}...`);

  // Optionally decode the macaroon to inspect its caveats
  try {
    const macaroonData = JSON.parse(
      Buffer.from(macaroon, "base64").toString("utf-8")
    );
    console.log(
      `    Macaroon location: ${macaroonData.location || "N/A"}`
    );
    const caveats = macaroonData.caveats || [];
    for (const caveat of caveats) {
      console.log(`    Caveat: ${caveat.type} = ${JSON.stringify(caveat.value)}`);
    }
  } catch {
    // Macaroon decoding is optional -- the raw base64 is all you need
  }

  return { macaroon, invoice, priceSats: price, service };
}

// ---------------------------------------------------------------------------
// Step 3: Pay the Lightning invoice
// ---------------------------------------------------------------------------

/**
 * Pay the Lightning invoice and return the preimage (proof of payment).
 *
 * *** THIS IS A PLACEHOLDER ***
 *
 * In a real application, you would pay the invoice using one of:
 *   - LND REST API:  POST /v1/channels/transactions
 *   - LND gRPC:      lnrpc.Lightning.SendPaymentSync
 *   - Alby SDK:      alby.sendPayment(invoice)
 *   - Any Lightning wallet API
 *
 * The payment returns a "preimage" -- a 32-byte hex string that serves
 * as cryptographic proof that you paid. This preimage is what you include
 * in the L402 authorization header.
 *
 * For AI agents, consider using the Lightning Wallet MCP Server:
 *   npm install -g lightning-wallet-mcp
 *   https://www.npmjs.com/package/lightning-wallet-mcp
 */
function payInvoice(invoice) {
  console.log(`[3] Invoice ready for payment:`);
  console.log(`    ${invoice}`);
  console.log();
  console.log("    To pay this invoice, use any Lightning wallet:");
  console.log("      - LND:  lncli payinvoice <invoice>");
  console.log("      - CLN:  lightning-cli pay <invoice>");
  console.log("      - Alby, Zeus, Phoenix, or any mobile wallet");
  console.log();

  // In a real implementation, you would call your Lightning wallet API here
  // and receive back a preimage. For example, with LND's REST API:
  //
  //   const response = await fetch("https://localhost:8080/v1/channels/transactions", {
  //     method: "POST",
  //     headers: {
  //       "Grpc-Metadata-macaroon": adminMacaroonHex,
  //     },
  //     body: JSON.stringify({ payment_request: invoice }),
  //   });
  //   const data = await response.json();
  //   const preimage = Buffer.from(data.payment_preimage, "base64").toString("hex");
  //
  // For this demo, we return a placeholder.
  const preimage = "0".repeat(64); // Placeholder -- replace with real preimage
  console.log(`    Preimage: ${preimage} (placeholder)`);
  return preimage;
}

// ---------------------------------------------------------------------------
// Step 4: Retry the request with L402 authorization
// ---------------------------------------------------------------------------

/**
 * Retry the request with L402 authorization.
 *
 * The authorization header format is:
 *     Authorization: L402 <base64_macaroon>:<hex_preimage>
 *
 * The server validates that:
 *   1. The macaroon is valid and was issued by this server
 *   2. The preimage hashes to the payment_hash in the macaroon's caveats
 *   3. The macaroon has not expired
 *   4. The macaroon's service caveat matches the requested endpoint
 *
 * If all checks pass, the server returns the requested content.
 */
async function requestWithL402Auth(url, macaroon, preimage) {
  const authHeader = `L402 ${macaroon}:${preimage}`;

  console.log(`[4] Retrying request with L402 authorization ...`);
  console.log(
    `    Authorization: L402 ${macaroon.slice(0, 20)}...:${preimage.slice(0, 16)}...`
  );

  const response = await fetch(url, {
    headers: { Authorization: authHeader },
    redirect: "manual",
  });

  console.log(`    Status: ${response.status}`);
  return response;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  const endpoint = L402_ENDPOINTS[ENDPOINT];
  const url = endpoint.url;

  console.log("=".repeat(60));
  console.log("L402 Client Example");
  console.log(`Endpoint: ${url}`);
  console.log(`Price: ${endpoint.price} -- ${endpoint.description}`);
  console.log("=".repeat(60));
  console.log();

  // Step 1: Make the initial request
  const initialResponse = await requestResource(url);

  if (initialResponse.status !== 402) {
    console.log(`    Unexpected status code: ${initialResponse.status}`);
    const text = await initialResponse.text();
    console.log(`    Body: ${text.slice(0, 200)}`);
    process.exit(1);
  }

  console.log();

  // Step 2: Parse the L402 challenge
  const challenge = await parseL402Challenge(initialResponse);
  console.log();

  // Step 3: Pay the invoice (placeholder)
  const preimage = payInvoice(challenge.invoice);
  console.log();

  // Step 4: Retry with L402 auth
  // NOTE: This will fail with the placeholder preimage. In a real
  // application, you would use the actual preimage from the payment.
  const authResponse = await requestWithL402Auth(
    url,
    challenge.macaroon,
    preimage
  );
  console.log();

  if (authResponse.status === 200) {
    console.log("[5] Success! Response:");
    const data = await authResponse.json();
    console.log(JSON.stringify(data, null, 2));
  } else {
    console.log("[5] Access denied (expected with placeholder preimage).");
    console.log(
      "    To complete the flow, pay the invoice above with a real"
    );
    console.log(
      "    Lightning wallet and replace the preimage in this script."
    );
    console.log();
    console.log(`    Server response: ${authResponse.status}`);
    try {
      const data = await authResponse.json();
      console.log(
        `    Message: ${data.message || data.error || "N/A"}`
      );
    } catch {
      const text = await authResponse.text();
      console.log(`    Body: ${text.slice(0, 200)}`);
    }
  }
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
