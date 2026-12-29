# Step 05 notes: Relational databases

Live server: https://learn-mcp-step-05.gurumcpapp.workers.dev/mcp
Route: FDE Hackathon
Hours: in class ___ · at home ___ · total ___

## What I built and how to run it

<!-- In your words: what this step added to the server, and the commands to run, migrate, test and deploy it. -->

## The normal forms walkthrough

<!-- One or two sentences each, in your words: the rule, the columns that broke it, and what the migration did. -->

**The flat sheet (`0001_flat_sales.sql`), and its update, insert and delete problems:**

**1NF (`0002_first_normal_form.sql`):**

**2NF (`0003_second_normal_form.sql`):**

**3NF (`0004_third_normal_form.sql`):**

**The copy on purpose (`unit_price`):**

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

## Practice

<!-- Write one letter per line, before you look at the key. -->
1 - 
2 - 
3 - 
4 - 
5 - 
6 - 
7 - 
8 - 
9 - 
10 - 
11 - 
12 - 
13 - 
14 - 
15 - 

<!-- Then join them on this one line, like: 1 B, 2 D, 3 A -->
Practice: 

## Reflection

- What I learned: 
- What was hard, and how I got past it: 
- What I will learn next on my own: 
