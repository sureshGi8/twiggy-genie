# Architecture

    Browser ── Next.js ──/api proxy──> Express ──> core (rules) ──> MongoDB
                                         │  Genie ──HTTP──> /mcp ──┘
    Claude Desktop, Cursor, others ──────┴─────────────> /mcp

REST, MCP and Genie all end in `packages/core`, so each safety rule is written once.

## Why the confirmation id lives in code

A model can be tricked or mistaken, so "preview first" cannot be only a prompt. preview_order stores a
snapshot bound to the user and cart version for 10 minutes. place_order claims it, rechecks every rule
and creates the order in one transaction.

The id proves a preview happened, not that a person agreed. In Genie the model is not given place_order;
only the Confirm button reaches it. An outside MCP client is trusted to ask its own user.

## How Genie decides to ask or act

The prompt tells it to ask one question when the request is too vague to search or "it" has no referent,
and otherwise to act. This is model judgement, measured by the evals, not enforced by code.

## Guardrails

- Profile diet and allergens: checked in core on add, preview and place.
- Limits typed in chat: parsed by code and applied to Genie's tool calls.
- Above ₹2,000: place_order needs an explicit acknowledgement.
- Injection: restaurant descriptions never leave the server.

## Known limits

- The chat-limit parser knows common English phrasings only.
- An external MCP client gets profile checks, but not limits the user typed to it.
- ETA is straight-line distance at 20 km/h.
- Rate limits and the "one reply at a time" lock are in memory, so they assume one server instance.
