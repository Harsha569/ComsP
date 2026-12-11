export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderLayout(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="/css/style.css" />
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

export function renderStudentDashboard({ name, complaints = [], msgText = null, msgType = "error" }) {
  const alertHtml = msgText
    ? `<div class="msg-${escapeHtml(msgType)}">${escapeHtml(msgText)}</div>`
    : "";

  const rowsHtml =
    complaints.length === 0
      ? `<tr><td colspan="6" style="text-align: center;">No complaints found.</td></tr>`
      : complaints
          .map(
            (c) => `
        <tr>
          <td>${escapeHtml(c.id)}</td>
          <td>${escapeHtml(c.category)}</td>
          <td>${escapeHtml(c.subject)}</td>
          <td>${escapeHtml(c.date)}</td>
          <td class="badge">${escapeHtml(c.status || "Pending")}</td>
          <td>
            <a href="/complaints/detail?id=${encodeURIComponent(c.id || "")}">View</a>
          </td>
        </tr>`
          )
          .join("");

  return renderLayout(
    "Student Dashboard",
    `  <div class="container">
    <div class="header">
      <h2>Student Dashboard</h2>
      <p>Welcome, ${escapeHtml(name)}</p>
      <a href="/student/complaints/new" class="btn">Submit New Complaint</a>
      <a href="/logout" class="btn">Logout</a>
    </div>

    ${alertHtml}

    <h3>My Complaints</h3>
    <table border="1">
      <tr>
        <th>ID</th>
        <th>Category</th>
        <th>Subject</th>
        <th>Date</th>
        <th>Status</th>
        <th>Action</th>
      </tr>
      ${rowsHtml}
    </table>
  </div>`
  );
}

export function renderAdminDashboard({ complaints = [], msgText = null, msgType = "error" }) {
  const alertHtml = msgText
    ? `<div class="msg-${escapeHtml(msgType || "error")}">${escapeHtml(msgText)}</div>`
    : "";

  const rowsHtml =
    complaints.length === 0
      ? `<tr><td colspan="6" style="text-align: center;">No complaints submitted yet.</td></tr>`
      : complaints
          .map(
            (c) => `
        <tr>
          <td>${escapeHtml(c.id)}</td>
          <td>${escapeHtml(c.studentName)} (${escapeHtml(c.rollNo)})</td>
          <td>${escapeHtml(c.category)}</td>
          <td>${escapeHtml(c.subject)}</td>
          <td class="badge">${escapeHtml(c.status || "Pending")}</td>
          <td>
            <a href="/complaints/detail?id=${encodeURIComponent(c.id || "")}">View &amp; Update</a>
          </td>
        </tr>`
          )
          .join("");

  return renderLayout(
    "Admin Dashboard",
    `  <div class="container">
    <div class="header">
      <h2>Admin Dashboard</h2>
      <p>View and resolve student complaints.</p>
      <a href="/logout" class="btn">Logout</a>
    </div>

    ${alertHtml}

    <h3>All Complaints</h3>
    <select id="statusFilter" onchange="filterByStatus()" style="margin-bottom: 10px; padding: 5px; width: 100%; max-width: 300px;">
      <option value="">All Statuses</option>
      <option value="PENDING">Pending</option>
      <option value="IN PROGRESS">In Progress</option>
      <option value="RESOLVED">Resolved</option>
      <option value="REJECTED">Rejected</option>
    </select>
    <table border="1" id="complaintsTable">
      <tr>
        <th>ID</th>
        <th>Student</th>
        <th>Category</th>
        <th>Subject</th>
        <th>Status</th>
        <th>Actions</th>
      </tr>
      ${rowsHtml}
    </table>
  </div>
  <script>
    function filterByStatus() {
      var select = document.getElementById("statusFilter");
      var filter = select.value.toUpperCase();
      var table = document.getElementById("complaintsTable");
      var tr = table.getElementsByTagName("tr");
      for (var i = 1; i < tr.length; i++) {
        var td = tr[i].getElementsByTagName("td")[4];
        if (td) {
          var txtValue = td.textContent || td.innerText;
          if (filter === "" || txtValue.toUpperCase() === filter) {
            tr[i].style.display = "";
          } else {
            tr[i].style.display = "none";
          }
        }
      }
    }
  </script>`
  );
}

export function renderSubmitComplaint() {
  return renderLayout(
    "Submit Complaint",
    `  <div class="container">
    <div class="header">
      <h2>Submit New Complaint</h2>
      <a href="/student/dashboard">Back to Dashboard</a>
    </div>
    <form action="/student/complaints" method="POST">
      <div class="form-group">
        <label>Category:</label>
        <select name="category" required>
          <option value="">--Select--</option>
          <option>Academic</option>
          <option>Hostel</option>
          <option>Canteen</option>
          <option>Infrastructure</option>
          <option>Library</option>
          <option>Transport</option>
          <option>Other</option>
        </select>
      </div>
      <div class="form-group">
        <label>Subject:</label>
        <input type="text" name="subject" required />
      </div>
      <div class="form-group">
        <label>Description:</label>
        <textarea name="description" required rows="5" minlength="20"></textarea>
      </div>
      <button type="submit" class="btn">Submit Complaint</button>
    </form>
  </div>`
  );
}

export function renderSubmitSuccess({ complaintId }) {
  return renderLayout(
    "Success",
    `  <div class="container" style="text-align: center;">
    <h2 class="msg-success">Complaint Submitted Successfully!</h2>
    <p>Your Complaint ID is: <strong>${escapeHtml(complaintId || "N/A")}</strong></p>
    <br /><br />
    <a href="/student/dashboard" class="btn">Go to Dashboard</a>
  </div>`
  );
}

export function renderComplaintDetail({ complaint, isAdmin }) {
  const status = complaint.status || "Pending";
  const backUrl = isAdmin ? "/admin/dashboard" : "/student/dashboard";
  const statuses = ["Pending", "In Progress", "Resolved", "Rejected"];

  const adminSection = isAdmin
    ? `
      <hr style="margin: 20px 0;" />
      <h3>Update Status (Admin)</h3>
      <form action="/admin/complaints/update" method="POST">
        <input type="hidden" name="action" value="updateStatus" />
        <input type="hidden" name="complaintId" value="${escapeHtml(complaint.id)}" />

        <div class="form-group">
          <label>Status:</label>
          <select name="status">
            ${statuses
              .map(
                (s) =>
                  `<option value="${escapeHtml(s)}" ${s === status ? "selected" : ""}>${escapeHtml(s)}</option>`
              )
              .join("")}
          </select>
        </div>
        <div class="form-group">
          <label>Remark:</label>
          <textarea name="remark" rows="3">${escapeHtml(complaint.adminRemark || "")}</textarea>
        </div>
        <button type="submit" class="btn">Update Complaint</button>
      </form>`
    : "";

  return renderLayout(
    "Complaint Detail",
    `  <div class="container">
    <div class="header">
      <h2>Complaint #${escapeHtml(complaint.id)}</h2>
      <a href="${backUrl}">Back to Dashboard</a>
    </div>

    <p><strong>Status:</strong> <span class="badge">${escapeHtml(status)}</span></p>
    <p><strong>Submitted Date:</strong> ${escapeHtml(complaint.date)}</p>
    <p><strong>Student Name:</strong> ${escapeHtml(complaint.studentName || "-")}</p>
    <p><strong>Roll Number:</strong> ${escapeHtml(complaint.rollNo || "-")}</p>
    <p><strong>Category:</strong> ${escapeHtml(complaint.category || "-")}</p>
    <p><strong>Subject:</strong> ${escapeHtml(complaint.subject || "-")}</p>

    <div style="border: 1px solid #ccc; padding: 10px; margin-top: 10px; background: #fff;">
      <p><strong>Description:</strong></p>
      <p>${escapeHtml(complaint.description || "No description provided.")}</p>
    </div>

    <div style="border: 1px solid #ccc; padding: 10px; margin-top: 10px; background: #ffffee;">
      <p><strong>Admin Remark:</strong></p>
      <p>${escapeHtml(complaint.adminRemark || "No remark yet.")}</p>
    </div>

    ${adminSection}
  </div>`
  );
}
