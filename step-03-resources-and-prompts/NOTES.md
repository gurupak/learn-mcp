# Step 03 notes: Resources and Prompts

Live server: https://learn-mcp-step-03.gurumcpapp.workers.dev/mcp
Route: FDE Hackathon 
Hours: in class _0_ · at home _2_ · total _2_

## What I built and how to run it

<!-- In your words: what this step added to the server, and the commands to run, test and deploy it. -->
Add new in mcp, Resources and Prompts
npm run dev to start the server locally
npx cf kv namespaces create --title learn-mcp-step-03-notes to creater new KV storgae on CF
cf migrate to update the new schema
note://{id} resource to get the note
summarize_notes - prompt
npm test and npm run deploy 

## My decisions

<!-- Choices you made, including anything Claude proposed that you changed, refused or fixed, and why. -->
Didn't change anything that Claude suggested

## Prompts vs skills

<!-- Why MCP prompts are rarely used today, and how a skill served over MCP (step 10) differs:
     who picks it, when it loads, and why it works better across clients. -->
PROMPT: The user has to select it all the time to run it, its good when there are different users to do similar task, so server can give proper prompt for it, and then model uses it to get the details. It requires questioning from clients to get their repeated tasks and then write the prompt on it. But still user needs to select and call it. User picks it.
SKILL: on the other hands is a repeated task for and its more flixable then the prompt. it will be loaded by model when require. So its more feasible then prompt. Model picks it.

## Tool, resource or prompt?

<!-- For each feature (create_note, list_notes, get_note, delete_note, the note://{id} resource,
     the summarize_notes prompt): which primitive it is and why. Suggest anything that should move. -->
The prompt should be changed to skill, as prompt require user to initiate and user can forgot to use it on same repeated task and write good or bad prompt.
Model picks it through tool: create_note, list_notes, get_note, delete_note
User or app picks: the note://{id} resource
User picks: Prompt summarize_notes


## How Claude and ChatGPT show resources and prompts

<!-- What you saw in each client: did it offer to attach a note? Run the prompt? Or only call tools? -->
The Claude show it under + button then under plugin choose the MCP 03 and then it shows the prompt to enter the category or just press enter to summurize all notes. Not letting me attach note in resource.
The OpneAI click the + button show the MCP 03 and select it and it write it in the chat textbox. sending enter gets the summary of it. Not letting me attach note in resource.

## Practice

Practice: 1 B, 2 A, 3 B, 4 B, 5 D, 6 A, 7 A, 8 B, 9 C, 10 B, 11 C, 12 D, 13 A, 14 D, 15 C
Score: 8/15 before the key

## Reflection

- What I learned: prompts and resources feature in the mcp, user picks the prompt and sends it in chat. The model picks the tools to call, and the user or app picks the resources to attach. 
- What was hard, and how I got past it: resources usage is hard to understand how they work. The model doesn't attach notes with resouce.
- What I will learn next on my own: will study MCP resources page.
