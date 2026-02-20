"""
L402 Client Example (Python)

Demonstrates the full L402 (HTTP 402 + Lightning) handshake:
  1. Request a protected resource
  2. Receive a 402 response with a macaroon and Lightning invoice
  3. Pay the invoice (placeholder -- requires a real Lightning wallet)
  4. Retry the request with the L402 authorization header

Uses the public L402 endpoints at https://lightningfaucet.com as the demo server.
See the full API catalog at https://lightningfaucet.com/l402-registry/

Usage:
    pip install -r requirements.txt
    python l402_client.py
"""

import base64
import json
import re
import sys

import requests


# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

# Public L402 endpoints provided by Lightning Faucet for testing.
# Each endpoint returns a 402 Payment Required response with a Lightning
# invoice. After payment, the endpoint returns its content.
L402_ENDPOINTS = {
    # Lightning Faucet endpoints
    "joke": {
        "url": "https://lightningfaucet.com/api/l402/joke",
        "price": "50 sats",
        "description": "Returns a random joke",
    },
    "fortune": {
        "url": "https://lightningfaucet.com/api/l402/fortune",
        "price": "50 sats",
        "description": "Returns a fortune",
    },
    "quote": {
        "url": "https://lightningfaucet.com/api/l402/quote",
        "price": "10 sats",
        "description": "Returns an inspirational quote",
    },
    # MaximumSats endpoints (https://maximumsats.com)
    "bolt11_decode": {
        "url": "https://maximumsats.com/api/bolt11-decode?invoice=lnbc10u1p0test",
        "price": "1 sats",
        "description": "Decodes a Lightning invoice (Bolt11)",
    },
    "bip21_parse": {
        "url": "https://maximumsats.com/api/bip21-parse?uri=bitcoin:bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh",
        "price": "1 sats",
        "description": "Parses a Bitcoin BIP21 URI",
    },
    "npub_decode": {
        "url": "https://maximumsats.com/api/npub-decode?npub=npub1test",
        "price": "1 sats",
        "description": "Converts npub to hex pubkey",
    },
}

# Which endpoint to demo (change this to try others)
ENDPOINT = "joke"


# ---------------------------------------------------------------------------
# Step 1: Request the protected resource
# ---------------------------------------------------------------------------


def request_resource(url: str) -> requests.Response:
    """
    Make a GET request to an L402-protected endpoint.

    On the first request (without authorization), the server returns:
      - HTTP 402 Payment Required
      - WWW-Authenticate header with the L402 challenge
      - JSON body with invoice details

    We disable automatic redirect following and allow 402 status codes
    so we can inspect the response.
    """
    print(f"[1] Requesting {url} ...")
    response = requests.get(url, allow_redirects=False)
    print(f"    Status: {response.status_code}")
    return response


# ---------------------------------------------------------------------------
# Step 2: Parse the L402 challenge from the 402 response
# ---------------------------------------------------------------------------


def parse_l402_challenge(response: requests.Response) -> dict:
    """
    Extract the macaroon and invoice from the WWW-Authenticate header.

    The header format is:
        WWW-Authenticate: L402 macaroon="<base64>", invoice="<bolt11>"

    The macaroon is a base64-encoded JSON credential that the server uses
    to track your payment. The invoice is a standard Lightning Network
    BOLT11 payment request.
    """
    www_auth = response.headers.get("WWW-Authenticate", "")

    if not www_auth.startswith("L402"):
        raise ValueError(
            f"Expected L402 challenge in WWW-Authenticate header, got: {www_auth[:80]}"
        )

    # Parse macaroon and invoice from the header using regex.
    # The values are enclosed in double quotes.
    macaroon_match = re.search(r'macaroon="([^"]+)"', www_auth)
    invoice_match = re.search(r'invoice="([^"]+)"', www_auth)

    if not macaroon_match or not invoice_match:
        raise ValueError(
            "Could not parse macaroon or invoice from WWW-Authenticate header"
        )

    macaroon = macaroon_match.group(1)
    invoice = invoice_match.group(1)

    # The response body also contains useful metadata
    body = response.json()
    price = body.get("price_sats", "unknown")
    service = body.get("service", "unknown")

    print(f"[2] Received L402 challenge:")
    print(f"    Service:  {service}")
    print(f"    Price:    {price} sats")
    print(f"    Invoice:  {invoice[:40]}...")
    print(f"    Macaroon: {macaroon[:40]}...")

    # Optionally decode the macaroon to inspect its caveats
    try:
        macaroon_data = json.loads(base64.b64decode(macaroon))
        print(f"    Macaroon location: {macaroon_data.get('location', 'N/A')}")
        caveats = macaroon_data.get("caveats", [])
        for caveat in caveats:
            print(f"    Caveat: {caveat.get('type')} = {caveat.get('value')}")
    except Exception:
        # Macaroon decoding is optional -- the raw base64 is all you need
        pass

    return {
        "macaroon": macaroon,
        "invoice": invoice,
        "price_sats": price,
        "service": service,
    }


# ---------------------------------------------------------------------------
# Step 3: Pay the Lightning invoice
# ---------------------------------------------------------------------------


def pay_invoice(invoice: str) -> str:
    """
    Pay the Lightning invoice and return the preimage (proof of payment).

    *** THIS IS A PLACEHOLDER ***

    In a real application, you would pay the invoice using one of:
      - LND:  lncli payinvoice <invoice>
      - CLN:  lightning-cli pay <invoice>
      - Alby: alby.sendPayment(invoice)
      - Any Lightning wallet API

    The payment returns a "preimage" -- a 32-byte hex string that serves
    as cryptographic proof that you paid. This preimage is what you include
    in the L402 authorization header.

    For AI agents, consider using the Lightning Wallet MCP Server:
      npm install -g lightning-wallet-mcp
      https://www.npmjs.com/package/lightning-wallet-mcp
    """
    print(f"[3] Invoice ready for payment:")
    print(f"    {invoice}")
    print()
    print("    To pay this invoice, use any Lightning wallet:")
    print("      - LND:  lncli payinvoice <invoice>")
    print("      - CLN:  lightning-cli pay <invoice>")
    print("      - Alby, Zeus, Phoenix, or any mobile wallet")
    print()

    # In a real implementation, you would call your Lightning wallet API here
    # and receive back a preimage. For example, with LND's REST API:
    #
    #   import subprocess
    #   result = subprocess.run(
    #       ["lncli", "payinvoice", "--force", invoice],
    #       capture_output=True, text=True
    #   )
    #   preimage = json.loads(result.stdout)["payment_preimage"]
    #
    # For this demo, we return a placeholder.
    preimage = "0" * 64  # Placeholder -- replace with real preimage after payment
    print(f"    Preimage: {preimage} (placeholder)")
    return preimage


# ---------------------------------------------------------------------------
# Step 4: Retry the request with L402 authorization
# ---------------------------------------------------------------------------


def request_with_l402_auth(url: str, macaroon: str, preimage: str) -> requests.Response:
    """
    Retry the request with L402 authorization.

    The authorization header format is:
        Authorization: L402 <base64_macaroon>:<hex_preimage>

    The server validates that:
      1. The macaroon is valid and was issued by this server
      2. The preimage hashes to the payment_hash in the macaroon's caveats
      3. The macaroon has not expired
      4. The macaroon's service caveat matches the requested endpoint

    If all checks pass, the server returns the requested content.
    """
    auth_header = f"L402 {macaroon}:{preimage}"

    print(f"[4] Retrying request with L402 authorization ...")
    print(f"    Authorization: L402 {macaroon[:20]}...:{preimage[:16]}...")

    response = requests.get(
        url,
        headers={"Authorization": auth_header},
        allow_redirects=False,
    )

    print(f"    Status: {response.status_code}")
    return response


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------


def main():
    endpoint = L402_ENDPOINTS[ENDPOINT]
    url = endpoint["url"]

    print("=" * 60)
    print("L402 Client Example")
    print(f"Endpoint: {url}")
    print(f"Price: {endpoint['price']} -- {endpoint['description']}")
    print("=" * 60)
    print()

    # Step 1: Make the initial request
    response = request_resource(url)

    if response.status_code != 402:
        print(f"    Unexpected status code: {response.status_code}")
        print(f"    Body: {response.text[:200]}")
        sys.exit(1)

    print()

    # Step 2: Parse the L402 challenge
    challenge = parse_l402_challenge(response)
    print()

    # Step 3: Pay the invoice (placeholder)
    preimage = pay_invoice(challenge["invoice"])
    print()

    # Step 4: Retry with L402 auth
    # NOTE: This will fail with the placeholder preimage. In a real
    # application, you would use the actual preimage from the payment.
    response = request_with_l402_auth(url, challenge["macaroon"], preimage)
    print()

    if response.status_code == 200:
        print("[5] Success! Response:")
        data = response.json()
        print(json.dumps(data, indent=2))
    else:
        print("[5] Access denied (expected with placeholder preimage).")
        print("    To complete the flow, pay the invoice above with a real")
        print("    Lightning wallet and replace the preimage in this script.")
        print()
        print(f"    Server response: {response.status_code}")
        try:
            data = response.json()
            print(f"    Message: {data.get('message', data.get('error', 'N/A'))}")
        except Exception:
            print(f"    Body: {response.text[:200]}")


if __name__ == "__main__":
    main()
