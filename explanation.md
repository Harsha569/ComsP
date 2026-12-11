# COMS-JS File Guide

This project is the JavaScript (Node.js) equivalent of the Java servlet application in `../coms`.

## Root Files
- `package.json` defines scripts (`npm start`, `npm test`) and configures ES modules.
- `README.md` explains how to run and test the app.
- `explanation.md` documents the JavaScript file structure and Java-to-JS mapping.

## JavaScript Source Files (`src/`)
- `src/server.js` starts the HTTP server on `PORT` (default `3000`).
- `src/app.js` handles routing, static assets, form parsing, authentication, and authorization (replacing `LoginServlet`, `LogoutServlet`, `RegisterServlet`, `ComplaintServlet`, `StudentDashboardServlet`, `AdminServlet`, `ComplaintDetailServlet`, and `web.xml`).
- `src/xmlHelper.js` reads, writes, searches, and updates `data/users.xml` and `data/complaints.xml` with XML escaping and serialized file writes (replacing `XMLHelper.java`).
- `src/sessionStore.js` manages cookie-backed in-memory sessions (replacing `HttpSession`).
- `src/views.js` renders dynamic HTML pages safely with HTML escaping (replacing the 5 `.jsp` files).

## Static Frontend (`public/`)
- `public/index.html` landing page with links to login and registration.
- `public/login.html` login form for students and admins.
- `public/register.html` student registration form with client-side validation.
- `public/css/style.css` shared stylesheet.

## XML Data Storage (`data/`)
- `data/users.xml` stores user accounts, including the default admin account.
- `data/complaints.xml` stores all submitted complaints.

## Tests (`tests/`)
- `tests/app.test.js` runs end-to-end HTTP and XML tests using Node's built-in test runner.
