# College Complaint System (VNRVJIET) - JavaScript Edition

A straightforward Node.js web application converted from the Java Servlets/JSP project in `../coms`, allowing students to log grievances, track their statuses, and enable college administrators to resolve them.

## Features
* **Student Portal:** Students can register using their Roll Number, submit complaints across categories (Academic, Hostel, Canteen, Infrastructure, Library, Transport, Other), and track statuses.
* **Admin Portal:** Administrators can view all complaints, filter by status, and update resolution statuses with remarks.
* **Database-free:** Uses **XML file storage** (`data/users.xml` and `data/complaints.xml`) just like the Java version.
* **Zero external dependencies:** Runs directly on built-in Node.js modules (`node:http`, `node:fs`, `node:path`, `node:crypto`).

## Technology Stack
* **Frontend:** HTML5, CSS3, Vanilla JavaScript
* **Backend:** Node.js (built-in HTTP server, server-rendered views, in-memory sessions)
* **Data Storage:** XML (`data/users.xml` & `data/complaints.xml`)

## Prerequisites
* **Node.js 18+** (tested on Node v22)

## Run the Application
```bash
cd coms-js
npm start
```
Or directly:
```bash
node src/server.js
```
Then open:
```text
http://localhost:3000/
```
(You can change the port with `PORT=8080 node src/server.js`.)

## Run Tests
```bash
npm test
```

## Default Setup Credentials
* **Admin Username:** `admin`
* **Admin Password:** `admin123`

Students can register from the landing page (`/register.html`).
