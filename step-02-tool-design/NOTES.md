Live MCP URL: https://learn-mcp-step-02.gurumcpapp.workers.dev/mcp

# Step 02 notes

## What I built

<!-- In your own words (2 to 4 sentences): the four notes tools, where the notes
are stored, and why they can't live in the Worker's memory. -->
1. Created new tools in the MCP i.e. create_note, list_notes, get_notes, delete_notes
2. Use the Worker KV to store the key value storage on Cloudflare, to store the notes data
3. The worker memory is temporary so have to store them somewhere permanent. For that use the Worker KV 

## How to run, test and deploy

Run everything from inside `step-02-tool-design/`.

```bash
npm install          # install the pinned dependencies
npm run typecheck    # wrangler types + tsc
npm test             # tests in the Workers runtime
npm run dev          # local server at http://localhost:8787/mcp
npm run deploy       # publish learn-mcp-step-02
```

## Tool selection in Claude and ChatGPT

<!-- Which prompts picked which tool, and your finding about built-in memory
vs the connector ("jot this down" vs "log a customer note"), in both clients. -->
The "jot this down" in the prompt is picked by both Claude and ChatGPT to store the notes in their own memory.
Have to re-arrange the wording to fix it but this sentence in the tools description is not optimized and shouldn't be used.
The prompt 'log a customer note' calls the MCP and store the notes in Worker KV

## Practice questions

<!-- Answer the README's 10 questions WITHOUT AI first, then mark them. -->
Practice: 
1 - B
2 - C
3 - C
4 - D
5 - A
6 - B
7 - C
8 - A
9 - D
10 - D
11 - A
12 - C
13 - D
14 - C
15 - B

## Reflection

<!-- Three lines, in your own words. -->
- What I learned: New Worker KV storage, New tools with readOnlyHint and destructiveHint
- What was hard, and how I got past it: annotations how to apply in tools, also the tools description needs properly written so agents own memory isn't used or it doesn't call the tool properly
- What I will learn next on my own: Writing better prompts
