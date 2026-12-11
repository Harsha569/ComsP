import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { createSessionStore } from "./sessionStore.js";
import * as xmlHelper from "./xmlHelper.js";
import * as views from "./views.js";

const MIME_TYPES = {
  ".html": "text/html; charset=UTF-8",
  ".css": "text/css; charset=UTF-8",
  ".js": "application/javascript; charset=UTF-8",
  ".json": "application/json; charset=UTF-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

function redirect(res, location) {
  res.writeHead(302, { Location: location });
  res.end();
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, { "Content-Type": "text/html; charset=UTF-8" });
  res.end(html);
}

function parseFormBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      const params = new URLSearchParams(raw);
      const result = {};
      for (const [k, v] of params.entries()) {
        result[k] = v;
      }
      resolve(result);
    });
    req.on("error", reject);
  });
}

async function tryServeStatic(res, publicDir, requestPath) {
  const safeRel = path.normalize(requestPath).replace(/^(\.\.[/\\])+/, "");
  const resolvedBase = path.resolve(publicDir);
  const fullPath = path.resolve(resolvedBase, `.${path.sep}${safeRel}`);

  if (!fullPath.startsWith(resolvedBase + path.sep) && fullPath !== resolvedBase) {
    return false;
  }

  try {
    const stat = await fs.stat(fullPath);
    if (!stat.isFile()) return false;
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    const data = await fs.readFile(fullPath);
    res.writeHead(200, { "Content-Type": contentType });
    res.end(data);
    return true;
  } catch {
    return false;
  }
}

export function createApp({ dataDir, publicDir }) {
  const usersFile = path.join(dataDir, "users.xml");
  const complaintsFile = path.join(dataDir, "complaints.xml");
  const sessionStore = createSessionStore();

  async function renderStudentDashboardPage(res, session, extra = {}) {
    const complaints = await xmlHelper.getComplaintsByStudent(
      complaintsFile,
      session.userId
    );
    const html = views.renderStudentDashboard({
      name: session.name,
      complaints,
      ...extra,
    });
    sendHtml(res, 200, html);
  }

  async function renderAdminDashboardPage(res, extra = {}) {
    const complaints = await xmlHelper.readAllComplaints(complaintsFile);
    const html = views.renderAdminDashboard({
      complaints,
      ...extra,
    });
    sendHtml(res, 200, html);
  }

  async function handleRequest(req, res) {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;
    const method = req.method.toUpperCase();

    // Home and clean static aliases
    if (method === "GET" && (pathname === "/" || pathname === "/index.html")) {
      if (await tryServeStatic(res, publicDir, "/index.html")) return;
    }
    if (method === "GET" && (pathname === "/login" || pathname === "/LoginServlet")) {
      return redirect(res, "/login.html");
    }
    if (method === "GET" && (pathname === "/register" || pathname === "/RegisterServlet")) {
      return redirect(res, "/register.html");
    }

    // Login
    if (method === "POST" && (pathname === "/login" || pathname === "/LoginServlet")) {
      const body = await parseFormBody(req);
      let { identifier, password, role } = body;

      if (!identifier || !password || !role) {
        return redirect(res, "/login.html");
      }

      identifier = identifier.trim();
      role = role.trim().toLowerCase();

      const users = await xmlHelper.readAllUsers(usersFile);
      const matchedUser = users.find((u) => {
        const uRole = u.role || "student";
        const uRollNo = u.rollNo || "";
        const uPwd = u.password || "";
        return (
          role === uRole &&
          identifier.toLowerCase() === uRollNo.toLowerCase() &&
          password === uPwd
        );
      });

      if (!matchedUser) {
        return redirect(res, "/login.html?error=invalid");
      }

      const sid = sessionStore.createSession({
        userId: matchedUser.id,
        rollNo: matchedUser.rollNo,
        name: `${matchedUser.firstName} ${matchedUser.lastName}`,
        branch: matchedUser.branch || "",
        email: matchedUser.email || "",
        role,
      });
      sessionStore.setSessionCookie(res, sid);

      return redirect(res, role === "admin" ? "/admin/dashboard" : "/student/dashboard");
    }

    // Register
    if (method === "POST" && (pathname === "/register" || pathname === "/RegisterServlet")) {
      const body = await parseFormBody(req);
      const {
        firstName,
        lastName,
        rollNo,
        branch,
        year,
        email,
        phone,
        password,
      } = body;

      if (
        !firstName?.trim() ||
        !lastName?.trim() ||
        !rollNo?.trim() ||
        !branch?.trim() ||
        !year?.trim() ||
        !email?.trim() ||
        !phone?.trim() ||
        !password ||
        password.length < 6
      ) {
        return redirect(res, "/register.html?error=validation");
      }

      if (await xmlHelper.isRollNoTaken(usersFile, rollNo.trim())) {
        return redirect(res, "/register.html?error=duplicate");
      }

      try {
        const userId = await xmlHelper.generateNextUserId(usersFile);
        const normalizedRoll = rollNo.trim().toUpperCase();

        await xmlHelper.addUser(usersFile, {
          id: userId,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          rollNo: normalizedRoll,
          branch: branch.trim(),
          year: year.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          role: "student",
        });

        const sid = sessionStore.createSession({
          userId,
          rollNo: normalizedRoll,
          name: `${firstName.trim()} ${lastName.trim()}`,
          branch: branch.trim(),
          email: email.trim(),
          role: "student",
        });
        sessionStore.setSessionCookie(res, sid);

        return redirect(res, "/student/dashboard");
      } catch (err) {
        console.error("Registration error:", err);
        return redirect(res, "/register.html?error=server");
      }
    }

    // Logout
    if (pathname === "/logout" || pathname === "/LogoutServlet") {
      sessionStore.destroySession(req);
      sessionStore.clearSessionCookie(res);
      return redirect(res, "/login.html");
    }

    // Student dashboard
    if (
      (method === "GET" || method === "POST") &&
      (pathname === "/student/dashboard" || pathname === "/StudentDashboardServlet")
    ) {
      const session = sessionStore.getSession(req);
      if (!session || !session.userId || session.role !== "student") {
        return redirect(res, "/login.html");
      }
      return renderStudentDashboardPage(res, session);
    }

    // Submit complaint form
    if (
      method === "GET" &&
      (pathname === "/student/complaints/new" || pathname === "/jsp/submitComplaint.jsp")
    ) {
      const session = sessionStore.getSession(req);
      if (!session || !session.userId || session.role !== "student") {
        return redirect(res, "/login.html");
      }
      return sendHtml(res, 200, views.renderSubmitComplaint());
    }

    if (method === "GET" && pathname === "/ComplaintServlet") {
      return redirect(res, "/student/dashboard");
    }

    // Submit complaint POST
    if (
      method === "POST" &&
      (pathname === "/student/complaints" || pathname === "/ComplaintServlet")
    ) {
      const session = sessionStore.getSession(req);
      if (!session || !session.userId || session.role !== "student") {
        return redirect(res, "/login.html");
      }

      const body = await parseFormBody(req);
      const { category, subject, description } = body;

      if (
        !category?.trim() ||
        !subject?.trim() ||
        !description ||
        description.trim().length < 20
      ) {
        return renderStudentDashboardPage(res, session, {
          msgType: "danger",
          msgText:
            "Validation failed. Please fill all fields (description must be at least 20 characters).",
        });
      }

      try {
        const complaintId = await xmlHelper.generateNextComplaintId(complaintsFile);
        const today = new Date().toISOString().slice(0, 10);

        await xmlHelper.addComplaint(complaintsFile, {
          id: complaintId,
          studentId: session.userId,
          studentName: session.name,
          rollNo: session.rollNo,
          branch: session.branch || "",
          email: session.email || "",
          category: category.trim(),
          subject: subject.trim(),
          description: description.trim(),
          status: "Pending",
          date: today,
          adminRemark: "",
        });

        return sendHtml(res, 200, views.renderSubmitSuccess({ complaintId }));
      } catch (err) {
        console.error("Submit complaint error:", err);
        return renderStudentDashboardPage(res, session, {
          msgType: "danger",
          msgText: "Server error while submitting complaint. Please try again.",
        });
      }
    }

    // Admin dashboard GET
    if (
      method === "GET" &&
      (pathname === "/admin/dashboard" || pathname === "/AdminServlet")
    ) {
      const session = sessionStore.getSession(req);
      if (!session || session.role !== "admin") {
        return redirect(res, "/login.html");
      }
      return renderAdminDashboardPage(res);
    }

    // Admin update complaint POST
    if (
      method === "POST" &&
      (pathname === "/admin/complaints/update" ||
        pathname === "/admin/dashboard" ||
        pathname === "/AdminServlet")
    ) {
      const session = sessionStore.getSession(req);
      if (!session || session.role !== "admin") {
        return redirect(res, "/login.html");
      }

      const body = await parseFormBody(req);
      if (body.action === "updateStatus") {
        const { complaintId, status, remark } = body;
        if (!complaintId || !status) {
          return redirect(res, "/admin/dashboard");
        }

        try {
          const updated = await xmlHelper.updateComplaintStatus(
            complaintsFile,
            complaintId.trim(),
            status.trim(),
            remark ? remark.trim() : ""
          );

          if (updated) {
            return renderAdminDashboardPage(res, {
              msgType: "success",
              msgText: `Complaint #${complaintId.trim()} updated to "${status.trim()}".`,
            });
          }
          return renderAdminDashboardPage(res, {
            msgType: "danger",
            msgText: `Complaint #${complaintId.trim()} not found.`,
          });
        } catch (err) {
          console.error("Update complaint error:", err);
          return renderAdminDashboardPage(res, {
            msgType: "danger",
            msgText: "Server error while updating complaint.",
          });
        }
      }

      return renderAdminDashboardPage(res);
    }

    // Complaint detail
    if (
      method === "GET" &&
      (pathname === "/complaints/detail" || pathname === "/ComplaintDetailServlet")
    ) {
      const session = sessionStore.getSession(req);
      if (!session || !session.role) {
        return redirect(res, "/login.html");
      }

      const complaintId = url.searchParams.get("id");
      if (!complaintId || !complaintId.trim()) {
        return redirect(res, "/login.html");
      }

      const complaint = await xmlHelper.findComplaintById(
        complaintsFile,
        complaintId.trim()
      );
      const isAdmin = session.role === "admin";

      if (!complaint || (!isAdmin && complaint.studentId !== session.userId)) {
        return redirect(res, isAdmin ? "/admin/dashboard" : "/student/dashboard");
      }

      return sendHtml(res, 200, views.renderComplaintDetail({ complaint, isAdmin }));
    }

    // Serve remaining static files (e.g. /login.html, /register.html, /css/style.css)
    if (method === "GET") {
      if (await tryServeStatic(res, publicDir, pathname)) return;
    }

    sendHtml(
      res,
      404,
      `<!DOCTYPE html><html><head><title>404 Not Found</title><link rel="stylesheet" href="/css/style.css" /></head><body><div class="container"><h2>404 - Page Not Found</h2><a href="/index.html" class="btn">Back to Home</a></div></body></html>`
    );
  }

  return http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      console.error("Unhandled request error:", err);
      if (!res.headersSent) {
        sendHtml(res, 500, "<h1>500 Internal Server Error</h1>");
      } else {
        res.end();
      }
    });
  });
}
