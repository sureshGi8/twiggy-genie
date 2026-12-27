# Run Twiggy Genie in VS Code

## 1. Install once

- Node.js 22 or newer (LTS): https://nodejs.org
- VS Code: https://code.visualstudio.com
- Git: https://git-scm.com

Check in a terminal: `node -v` must show v22 or higher.

## 2. Open the project

Unzip the download. In VS Code: File > Open Folder > `twiggy-genie` (the folder that contains `package.json`).
Open a terminal with Terminal > New Terminal.

## 3. Create the database (MongoDB Atlas)

1. Sign up at https://www.mongodb.com/atlas and create a free cluster.
2. Database Access: add a database user with a password (letters and numbers only is simplest).
3. Network Access: add your current IP address.
4. Connect > Drivers: copy the connection string.

## 4. Settings

    npm install
    cp .env.example .env

Edit `.env`:

    MONGODB_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/twiggy?retryWrites=true&w=majority
    GOOGLE_GENERATIVE_AI_API_KEY=your-key

Keep `/twiggy` before the `?`. Never commit `.env` (it is already in `.gitignore`).
Without an API key everything works except the chat replies.

## 5. Load the data (once)

    npm run seed

Expected: `Seeded 120 restaurants and 3000 dishes`

## 6. Run (two terminals)

Terminal 1, API and MCP server:

    npm run dev

Terminal 2, web app (use the + button for a new terminal):

    npm run dev -w "@twiggy/web"

Open http://localhost:3000, create an account and type: `something spicy under 300, no peanuts`.
Press **Confirm order** on the preview and watch the status change.
Stop a server with Ctrl+C. Restart terminal 1 after changing server code or `.env`.

## 7. Get a test token and try MCP

Windows PowerShell:

    $body = '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
    (Invoke-RestMethod -Method Post -Uri http://localhost:4000/api/eval/token -ContentType application/json -Body $body).token

macOS or Linux:

    curl -X POST http://localhost:4000/api/eval/token -H 'content-type: application/json' \
      -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

Then run `npx @modelcontextprotocol/inspector`, choose Streamable HTTP, enter
`http://localhost:4000/mcp` and add the header `Authorization: Bearer YOUR_TOKEN`.

## 8. Tests

Use a separate database, because tests write data. Change `/twiggy` to `/twiggy_test`.

PowerShell:

    $env:MONGODB_URI="YOUR_TEST_CONNECTION_STRING"
    npm run seed
    npm test
    Remove-Item Env:MONGODB_URI

macOS or Linux:

    export MONGODB_URI="YOUR_TEST_CONNECTION_STRING"
    npm run seed && npm test
    unset MONGODB_URI

## 9. Evals (server does not need to be running)

    npm run eval -- --limit 3
    npm run eval -- --delay 15

Report: `evals/results/report.md`.

## 10. Push to GitHub

Create an empty **public** repo on github.com, then:

    git init
    git add .
    git commit -m "Twiggy Genie"
    git branch -M main
    git remote add origin https://github.com/YOUR_NAME/twiggy-genie.git
    git push -u origin main

Run `git status` before committing and check that `.env` is not listed. Deployment steps are in `README.md`.

## Common problems

| Message | Fix |
|---|---|
| `MONGODB_URI` undefined or `.env` not found | `.env` must be in the `twiggy-genie` folder |
| Could not connect to any servers | Add your IP under Atlas Network Access |
| `querySrv ECONNREFUSED` | Your network's DNS is blocking Atlas. Try another network |
| `running scripts is disabled` (PowerShell) | Use a Command Prompt terminal in VS Code |
| `EADDRINUSE` | Port 3000 or 4000 is busy. Stop the other terminal |
| Genie hit a problem | Check `GOOGLE_GENERATIVE_AI_API_KEY` (from https://aistudio.google.com/apikey), its limits and terminal 1's error |

In Command Prompt, use `copy` instead of `cp`.
