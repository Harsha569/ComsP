import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "../src/app.js";
import * as xmlHelper from "../src/xmlHelper.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const publicDir = path.join(rootDir, "public");

async function setupTempDataDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "coms-js-test-"));
  await fs.copyFile(
    path.join(rootDir, "data", "users.xml"),
    path.join(dir, "users.xml")
  );
  await fs.copyFile(
    path.join(rootDir, "data", "complaints.xml"),
    path.join(dir, "complaints.xml")
  );
  return dir;
}

async function startTestServer() {
  const dataDir = await setupTempDataDir();
  const server = createApp({ dataDir, publicDir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    dataDir,
    close: async () => {
      await new Promise((resolve) => server.close(resolve));
      await fs.rm(dataDir, { recursive: true, force: true });
    },
  };
}

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return "";
  return setCookie.split(";")[0];
}

async function postForm(url, data, cookie = "") {
  const headers = { "Content-Type": "application/x-www-form-urlencoded" };
  if (cookie) headers.Cookie = cookie;
  return fetch(url, {
    method: "POST",
    headers,
    body: new URLSearchParams(data).toString(),
    redirect: "manual",
  });
}

test("XMLHelper escapes special characters and generates sequential IDs", async () => {
  const dataDir = await setupTempDataDir();
  try {
    const complaintsFile = path.join(dataDir, "complaints.xml");
    const id1 = await xmlHelper.generateNextComplaintId(complaintsFile);
    assert.equal(id1, "C001");

    await xmlHelper.addComplaint(complaintsFile, {
      id: id1,
      studentId: "U001",
      studentName: "Alice & Bob",
      rollNo: "21071A0501",
      branch: "CSE",
      email: "alice@example.com",
      category: "Academic",
      subject: "Lab <Projector> & Audio",
      description: "Projector & audio <broken> in room \"301\" since 'Monday'.",
      status: "Pending",
      date: "2026-12-11",
      adminRemark: "",
    });

    const id2 = await xmlHelper.generateNextComplaintId(complaintsFile);
    assert.equal(id2, "C002");

    const found = await xmlHelper.findComplaintById(complaintsFile, "C001");
    assert.ok(found);
    assert.equal(found.studentName, "Alice & Bob");
    assert.equal(found.subject, "Lab <Projector> & Audio");
    assert.equal(
      found.description,
      "Projector & audio <broken> in room \"301\" since 'Monday'."
    );

    const updated = await xmlHelper.updateComplaintStatus(
      complaintsFile,
      "C001",
      "Resolved",
      "Replaced <HDMI> & tested"
    );
    assert.equal(updated, true);

    const afterUpdate = await xmlHelper.findComplaintById(complaintsFile, "C001");
    assert.equal(afterUpdate.status, "Resolved");
    assert.equal(afterUpdate.adminRemark, "Replaced <HDMI> & tested");
  } finally {
    await fs.rm(dataDir, { recursive: true, force: true });
  }
});

test("End-to-end student registration, complaint submission, admin resolution, and logout", async () => {
  const srv = await startTestServer();
  try {
    // 1. Static home page & CSS
    const homeRes = await fetch(`${srv.baseUrl}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /VNRVJIET Complaint Portal/);

    const cssRes = await fetch(`${srv.baseUrl}/css/style.css`);
    assert.equal(cssRes.status, 200);

    // 2. Register validation failure (short password)
    const badReg = await postForm(`${srv.baseUrl}/register`, {
      firstName: "Test",
      lastName: "Student",
      rollNo: "21071A0501",
      branch: "CSE",
      year: "3",
      email: "student@vnrvjiet.in",
      phone: "9876543210",
      password: "123",
    });
    assert.equal(badReg.status, 302);
    assert.equal(badReg.headers.get("location"), "/register.html?error=validation");

    // 3. Register success
    const regRes = await postForm(`${srv.baseUrl}/register`, {
      firstName: "Waseem",
      lastName: "Khan",
      rollNo: "21071a0501",
      branch: "CSE",
      year: "3",
      email: "waseem@vnrvjiet.in",
      phone: "9876543210",
      password: "secret123",
    });
    assert.equal(regRes.status, 302);
    assert.equal(regRes.headers.get("location"), "/student/dashboard");
    const studentCookie = extractCookie(regRes);
    assert.ok(studentCookie.startsWith("sid="));

    // 4. Duplicate rollNo check (case-insensitive)
    const dupReg = await postForm(`${srv.baseUrl}/register`, {
      firstName: "Other",
      lastName: "User",
      rollNo: "21071A0501",
      branch: "IT",
      year: "2",
      email: "other@vnrvjiet.in",
      phone: "9876543211",
      password: "secret123",
    });
    assert.equal(dupReg.status, 302);
    assert.equal(dupReg.headers.get("location"), "/register.html?error=duplicate");

    // 5. Student dashboard renders welcome & empty table
    const stuDash = await fetch(`${srv.baseUrl}/student/dashboard`, {
      headers: { Cookie: studentCookie },
    });
    assert.equal(stuDash.status, 200);
    const stuDashHtml = await stuDash.text();
    assert.match(stuDashHtml, /Welcome, Waseem Khan/);
    assert.match(stuDashHtml, /No complaints found\./);

    // 6. Submit complaint validation failure (< 20 chars)
    const badComp = await postForm(
      `${srv.baseUrl}/student/complaints`,
      {
        category: "Hostel",
        subject: "Water",
        description: "Too short",
      },
      studentCookie
    );
    assert.equal(badComp.status, 200);
    const badCompHtml = await badComp.text();
    assert.match(badCompHtml, /description must be at least 20 characters/);

    // 7. Submit complaint success
    const compRes = await postForm(
      `${srv.baseUrl}/student/complaints`,
      {
        category: "Hostel",
        subject: "Water Cooler Issue",
        description: "The drinking water cooler on the 2nd floor is not cooling properly.",
      },
      studentCookie
    );
    assert.equal(compRes.status, 200);
    const compHtml = await compRes.text();
    assert.match(compHtml, /Complaint Submitted Successfully!/);
    assert.match(compHtml, /C001/);

    // 8. Student cannot access admin dashboard
    const forbiddenAdmin = await fetch(`${srv.baseUrl}/admin/dashboard`, {
      headers: { Cookie: studentCookie },
      redirect: "manual",
    });
    assert.equal(forbiddenAdmin.status, 302);
    assert.equal(forbiddenAdmin.headers.get("location"), "/login.html");

    // 9. Admin login (invalid then valid)
    const badAdmin = await postForm(`${srv.baseUrl}/login`, {
      role: "admin",
      identifier: "admin",
      password: "wrong",
    });
    assert.equal(badAdmin.status, 302);
    assert.equal(badAdmin.headers.get("location"), "/login.html?error=invalid");

    const adminLogin = await postForm(`${srv.baseUrl}/login`, {
      role: "admin",
      identifier: "admin",
      password: "admin123",
    });
    assert.equal(adminLogin.status, 302);
    assert.equal(adminLogin.headers.get("location"), "/admin/dashboard");
    const adminCookie = extractCookie(adminLogin);

    // 10. Admin sees complaint C001 and updates it
    const adminDash = await fetch(`${srv.baseUrl}/admin/dashboard`, {
      headers: { Cookie: adminCookie },
    });
    assert.equal(adminDash.status, 200);
    assert.match(await adminDash.text(), /Water Cooler Issue/);

    const updateRes = await postForm(
      `${srv.baseUrl}/admin/complaints/update`,
      {
        action: "updateStatus",
        complaintId: "C001",
        status: "Resolved",
        remark: "Technician fixed the compressor.",
      },
      adminCookie
    );
    assert.equal(updateRes.status, 200);
    const updateHtml = await updateRes.text();
    assert.match(updateHtml, /Complaint #C001 updated to &quot;Resolved&quot;\./);

    // 11. Student views complaint detail and sees updated status & remark
    const detailRes = await fetch(`${srv.baseUrl}/complaints/detail?id=C001`, {
      headers: { Cookie: studentCookie },
    });
    assert.equal(detailRes.status, 200);
    const detailHtml = await detailRes.text();
    assert.match(detailHtml, /Resolved/);
    assert.match(detailHtml, /Technician fixed the compressor\./);

    // 12. Student logout invalidates session
    const logoutRes = await fetch(`${srv.baseUrl}/logout`, {
      headers: { Cookie: studentCookie },
      redirect: "manual",
    });
    assert.equal(logoutRes.status, 302);
    assert.equal(logoutRes.headers.get("location"), "/login.html");

    const afterLogout = await fetch(`${srv.baseUrl}/student/dashboard`, {
      headers: { Cookie: studentCookie },
      redirect: "manual",
    });
    assert.equal(afterLogout.status, 302);
    assert.equal(afterLogout.headers.get("location"), "/login.html");
  } finally {
    await srv.close();
  }
});
