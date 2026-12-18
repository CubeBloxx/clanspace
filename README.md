# ClanSpace

A dark blue Roblox clan directory built with Node.js, Express and PostgreSQL.

## Features

- Public clan directory
- Create a clan listing
- Search clan names, tags and descriptions
- Filter by Roblox game
- Clan detail modal with Roblox group and Discord links
- Responsive layout
- PostgreSQL storage
- Basic request limiting and input validation

## Run locally

1. Install Node.js 20 or newer.
2. Create a PostgreSQL database.
3. Copy `.env.example` to `.env`.
4. Put your database connection string in `DATABASE_URL`.
5. In this folder, run:

   ```bash
   npm install
   npm start
   ```

6. Open http://localhost:3000

## Deploy to Render

1. Push this folder to a GitHub repository.
2. Create a PostgreSQL database in Render.
3. Create a Render Web Service connected to the GitHub repository.
4. Build command: `npm install`
5. Start command: `npm start`
6. Add environment variable `DATABASE_URL` using the database's **Internal Database URL**.
7. Deploy.

The server creates its table automatically on first start.

## Important

This first version is a public directory. Anyone can submit a clan listing, and clan listings cannot yet be edited or deleted through the site. It does not ask for Roblox passwords or verify Roblox ownership. Do not add private information to public clan descriptions.

Render's free PostgreSQL databases have a limited lifetime and free web services can spin down while idle. Check Render's current pricing and database limits before using this for a long-term public community.
