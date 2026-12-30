# Step 05 notes: Relational databases

Live server: https://learn-mcp-step-05.gurumcpapp.workers.dev/mcp
Route: FDE Hackathon
Hours: in class _2_ · at home _3_ · total _5_

## What I built and how to run it

<!-- In your words: what this step added to the server, and the commands to run, migrate, test and deploy it. -->
We added the search feature in the DB. So MCP can query the DB by asking the MCP the schema and then get the search functions to find different details of Order, Products and Customers

npm install
echo "BETTER_AUTH_SECRET=$(openssl rand -base64 32)" > .dev.vars
npx cf d1 create --name learn-mcp-step-05-auth
npx cf d1 migrations apply 90e98bd7-f668-4bdc-995d-5210aa415974 --local --dir migrations

npm run migrate
rm src/notes.ts
npm run typecheck
npm test

npm run migrate:live
npx cf d1 migrations apply 90e98bd7-f668-4bdc-995d-5210aa415974 --dir migrations
npx cf deploy --secrets-file .dev.vars.live

npx cf d1 query 90e98bd7-f668-4bdc-995d-5210aa415974 --sql "SELECT id, name FROM organization"
npm run copy-demo:live -- TPYplHbdp9tVVRG7VZQardbMfHi67Ok8

## The normal forms walkthrough

<!-- One or two sentences each, in your words: the rule, the columns that broke it, and what the migration did. -->

**The flat sheet (`0001_flat_sales.sql`), and its update, insert and delete problems:**
it has update, insert and delete problems:
Customer and product details repeat on every row. Update: Ali Traders shows both Lahore and Karachi. Insert: a customer can't be added without an order. Delete: removing order 1039 loses Quetta Dry Fruits completely.

**1NF (`0002_first_normal_form.sql`):**
Each cell holds one value. product_name, category, unit_price and quantity sometimes held lists, so the migration split them into one row per product.

**2NF (`0003_second_normal_form.sql`):**
Every column needs the whole key. order_date and the customer columns needed only the order, and category only the product, so the migration split the table into orders, products and order items.

**3NF (`0004_third_normal_form.sql`):**
No column depends on a non-key column. customer_email and customer_city described the customer, not the order, so the migration moved them to customers.

**The copy on purpose (`unit_price`):**
It keeps the price on the day of the sale, so old orders stay correct when current_price changes.

## The ER diagram

PK is a primary key and FK is a foreign key. `||--o{` means "one has many". Every key also includes `org_id`, the company.

```mermaid
erDiagram
    customers ||--o{ orders : places
    orders ||--o{ order_items : contains
    products ||--o{ order_items : "is sold in"
    categories ||--o{ products : groups

    customers {
        text org_id PK
        integer customer_id PK
        text name
        text email
        text city
    }
    categories {
        text org_id PK
        integer category_id PK
        text name
    }
    products {
        text org_id PK
        integer product_id PK
        integer category_id FK
        text name
        numeric current_price
    }
    orders {
        text org_id PK
        integer order_id PK
        integer customer_id FK
        date order_date
    }
    order_items {
        text org_id PK
        integer order_id PK, FK
        integer product_id PK, FK
        integer quantity
        numeric unit_price
    }
```

## My decisions

<!-- Choices you made and why. For example: whether an order should keep the customer's old city. -->
As Order require complete history when it was created, we can't link other forign keys in it, because when they change the data with order also get changed. 
If a company changes its address later, then the order that gets product from old city can get changed if linked in product, so we can have city data added in the order table.
In the step 05 I decided to leave the city in the order table. 

## Practice

<!-- Write one letter per line, before you look at the key. -->
1 - C
2 - C
3 - B
4 - D
5 - A
6 - C
7 - A
8 - A
9 - A
10 - D
11 - B
12 - A
13 - C
14 - B
15 - D

<!-- Then join them on this one line, like: 1 B, 2 D, 3 A -->
Practice: 1 C, 2 C, 3 B, 4 D, 5 A, 6 C, 7 A, 8 A, 9 A, 10 D, 11 B, 12 A, 13 C, 14 B, 15 D

## Reflection

- What I learned: different forms of DB 1nf, 2nf and 3nf. How data can be stored in DB that is normalized in different tables
- What was hard, and how I got past it: DB normalization is easy
- What I will learn next on my own: All clear
