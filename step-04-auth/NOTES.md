# Step 04 notes: Auth

Live server: https://learn-mcp-step-04.gurumcpapp.workers.dev/mcp
Route: FDE Hackathon
Hours: in class _2_ · at home _3_ · total _5_
Defence video: 

## What I built and how to run it

<!-- In your words: what this step added to the server, and the commands to run, test and deploy it. -->
We build the authentication module in this step. Used the Better Auth TypeScript library to secure the mcp. The lib uses the CIMD, JWT and PKCE methods to secure the calls from LLM agents. We use the CF D1 to store the company and role of the user, the notes still saved in KV. Changed the storage of notes to include company and user info to distingish it from others, and notes remain with the logged in users. 
npm install
npx cf kv namespaces create --title learn-mcp-step-04-notes
npx cf d1 create --name learn-mcp-step-04-auth
echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" > .dev.vars
npm run dev
npm test
npm run deploy

## My decisions

<!-- Choices you made and why. For example: which sign-in method you chose, or the bug you found on the sign-in page. -->
Before deploying the DB, we initializes the DB locally, to avoid changing or delete of tables or columns and accidently loosing the live DB. 
The first page we build for login page, has issue of CSS which hide the sign-up link due to white background. 

## Practice

<!-- Write one letter per line, before you look at the key. -->
Practice: 1 C, 2 B, 3 D, 4 B, 5 A, 6 A, 7 B, 8 A, 9 B, 10 C, 11 D, 12 D, 13 A, 14 B, 15 D

<!-- Then join them on this one line, like: 1 B, 2 D, 3 A -->
Practice: 

## Reflection

- What I learned: Authentication in MCP using Better auth Typescript library, how company, users and notes are now separated, and every user has his/her own notes to save and show
- What was hard, and how I got past it: After allowing the login credentials, how code is sent back to browser then it goes to claude and then token is returned from server. Claude help in understanding by diagram
- What I will learn next on my own: All clear now.
