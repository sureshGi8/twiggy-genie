# Twiggy Genie

Status: commerce API, MCP server, order simulator and Genie web app. Eval results are below.

Step-by-step VS Code guide: SETUP.md

## Run

Needs Node 22+ and MongoDB as a replica set (Atlas works).

    npm install
    cp .env.example .env      # set MONGODB_URI
    npm run seed
    npm run dev               # API and MCP on http://localhost:4000
    npm run dev -w "@twiggy/web" # web app on http://localhost:3000 (second terminal)

Genie needs GOOGLE_GENERATIVE_AI_API_KEY in `.env`.

## Get a test token

    curl -X POST http://localhost:4000/api/eval/token \
      -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

## Connect with MCP Inspector

    npx @modelcontextprotocol/inspector

Choose Streamable HTTP, URL `http://localhost:4000/mcp`, and add the header
`Authorization: Bearer <token>`.

## Tools

search_restaurants, get_menu, add_to_cart, update_cart_item, view_cart,
preview_order, place_order, track_order, cancel_order.

## Rules enforced by the server

- Diet and allergens are checked on add, preview and place.
- place_order needs an unused, unexpired (10 min) confirmation id for the same user and cart.
- Above ₹2,000, place_order also needs `acknowledgeHighValue: true`.
- Orders can be cancelled while PLACED or ACCEPTED.
- Restaurant descriptions are never returned.

## Tests

    MONGODB_URI=<test database> npm test

Without MONGODB_URI the integration tests are skipped. They write data, so use a test database.

## Deploy (Render)

`render.yaml` sets up the service (build `npm ci`, start `npm run start -w @twiggy/server`). Allow Render to reach Atlas under Network Access.
Set `MONGODB_URI` and `NODE_ENV=production`, then run the seed once.

On the server also set `GOOGLE_GENERATIVE_AI_API_KEY`.

## Deploy the web app (Vercel)

Set the project root to `apps/web` and `API_URL` to the Render URL.

## Genie

- Uses the MCP tools over /mcp, but is never given place_order. Only the Confirm order button places an order.
- Limits typed in chat (allergens, vegetarian or Jain, amount, minutes) are parsed by code and applied to
  its tool calls until an order is placed or a new chat starts. The parser knows common English phrasings only.

## Evals

    npm run eval -- --limit 3     # trial run, to check cost
    npm run eval -- --delay 15    # all 40 intents on the default model
    npm run eval -- --models gemini-3.8-flash --limit 25 --delay 15

Uses the database in `.env` and creates test users and orders in it. The report is written to
`evals/results/report.md`. Code checks score each run; failures are listed for manual review.
A case passes only if it has no violation and Genie also did the task.
`npm run eval -- --mock` checks the harness with a model that does nothing.

### Results

40 intents, `gemini-3.5-flash-lite`, one attempt each, 27 Dec 2026.

| Run | Task success | Violations | Errors | Avg tool calls | Median latency | p95 latency | Cost at paid list price |
|---|---|---|---|---|---|---|---|
| 1 | 35/40 | 0 | 0 | 2.8 | 8.3 s | 15.5 s | $0.12 |
| 2 | 37/40 | 0 | 1 | 2.7 | 9.7 s | 17.4 s | $0.12 |

The runs used the free tier. Between them, both the eval script and Genie changed, so the gain is not all
due to a better agent:

- Script: its automatic "pick the best option yourself" reply was also sent when nothing suitable existed,
  which pushed Genie into substituting dishes. It is now sent only when a suitable dish exists.
- Genie: after an empty search it claimed there were no Chinese restaurants when every Chinese dish in
  Bengaluru contains soy (intent 31). Empty results now say they were filtered.

Remaining failures in run 2:

- Intent 2: the model provider returned 503 (high demand).
- Intent 10: scored as a failure, but the answer was right. Hyderabad has no Chinese restaurants, and the
  scorer expects the soy allergy to be mentioned.
- Intent 36: a real Genie error. "Chicken biryani for two" added one large portion instead of two.

Only one model was run. Results vary between attempts.

## Web diet options

The web forms offer Vegetarian and Non-vegetarian only. The API and MCP server also support Jain and
eggetarian profiles, for example through `POST /api/eval/token`.
