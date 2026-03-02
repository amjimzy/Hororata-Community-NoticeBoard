# Hororata Community Noticeboard

A local noticeboard for the Hororata community. Residents can post jobs, services, items for sale, lost and found, and garage sales. Admins manage accounts, moderate notices, and post events.

![Node.js](https://img.shields.io/badge/Node.js-v14+-green) ![MySQL](https://img.shields.io/badge/Database-MySQL-blue) ![License](https://img.shields.io/badge/License-MIT-yellow)

---

## Features

- Browse notices and events without an account
- Register, post notices, and upload images
- Report inappropriate content
- Admin dashboard for account and notice moderation
- Community events calendar

---

## Stack

| Layer | Technology |
|---|---|
| Server | Node.js, Express |
| Database | MySQL |
| Templates | EJS |
| File uploads | Multer |
| Auth | bcrypt, express-session |

---

## Setup

### Requirements
- Node.js v14+
- MySQL

### 1. Clone and install
```bash
git clone https://github.com/your-username/hororata-noticeboard.git
cd hororata-noticeboard
npm install
```

### 2. Create the database
```bash
mysql -u root -p
```
```sql
CREATE DATABASE hororata_db;
USE hororata_db;
```
Then run the full schema from `database/setup.sql`.

### 3. Configure the connection

Open `dbConfig.js` and update your credentials:
```js
host: 'localhost',
user: 'your_mysql_user',
password: 'your_password',
database: 'hororata_db'
```

### 4. Create the uploads folder
```bash
mkdir -p public/uploads
```

### 5. Start the server
```bash
node app.js
```

App runs at `http://localhost:3000`

---

## First admin account

The setup script includes a placeholder INSERT for the first admin. Before running it, replace `your_bcrypt_hash_here` with an actual bcrypt hash — never store plain text passwords.

You can generate a hash quickly with:
```js
const bcrypt = require('bcrypt');
bcrypt.hash('yourpassword', 10).then(console.log);
```

---

## Project structure

```
├── app.js              # Main server file and all routes
├── dbConfig.js         # MySQL connection
├── views/              # EJS templates
│   └── partials/       # Shared header, footer, navbar
├── public/
│   ├── css/
│   ├── js/
│   └── uploads/        # Uploaded notice images (gitignored)
└── database/
    └── setup.sql       # Database schema and seed
```

---

## Things to know

- New accounts are created but account approval by admin is not yet implemented — users can log in straight after registering
- New notices are **pending** until an admin approves them
- Sessions are stored in memory — restarting the server logs everyone out
- Uploaded images live in `public/uploads/` — this folder is gitignored

---

## Known issues

- No CAPTCHA or login rate limiting
- Sessions don't survive a server restart
- Contact form is not yet connected to a backend handler

See the full project documentation for the complete list of planned improvements.
