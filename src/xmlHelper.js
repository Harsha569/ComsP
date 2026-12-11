import fs from "node:fs/promises";
import path from "node:path";

const USER_FIELDS = [
  "id",
  "firstName",
  "lastName",
  "rollNo",
  "branch",
  "year",
  "email",
  "phone",
  "password",
  "role",
];

const COMPLAINT_FIELDS = [
  "id",
  "studentId",
  "studentName",
  "rollNo",
  "branch",
  "email",
  "category",
  "subject",
  "description",
  "status",
  "date",
  "adminRemark",
];

const fileLocks = new Map();

/**
 * Serializes async read-modify-write operations on the same XML file path.
 */
function withFileLock(filePath, task) {
  const key = path.resolve(filePath);
  const previous = fileLocks.get(key) || Promise.resolve();
  const next = previous.then(task, task);
  fileLocks.set(
    key,
    next.catch(() => {})
  );
  return next;
}

export function escapeXml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function unescapeXml(value) {
  return String(value ?? "").replace(
    /&(amp|lt|gt|quot|apos);/g,
    (_, entity) => {
      switch (entity) {
        case "amp":
          return "&";
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "quot":
          return '"';
        case "apos":
          return "'";
        default:
          return _;
      }
    }
  );
}

function getTagValue(block, tagName) {
  const regex = new RegExp(`<${tagName}>([\\s\\S]*?)<\\/${tagName}>`);
  const match = block.match(regex);
  if (!match) return "";
  return unescapeXml(match[1]).trim();
}

function parseRecords(xmlContent, itemTag, fields) {
  const records = [];
  const itemRegex = new RegExp(`<${itemTag}>([\\s\\S]*?)<\\/${itemTag}>`, "g");
  let match;
  while ((match = itemRegex.exec(xmlContent)) !== null) {
    const block = match[1];
    const record = {};
    for (const field of fields) {
      record[field] = getTagValue(block, field);
    }
    records.push(record);
  }
  return records;
}

function serializeRecords(rootTag, itemTag, records, fields) {
  const lines = ['<?xml version="1.0" encoding="UTF-8"?>', `<${rootTag}>`];
  for (const record of records) {
    lines.push(`  <${itemTag}>`);
    for (const field of fields) {
      lines.push(`    <${field}>${escapeXml(record[field] ?? "")}</${field}>`);
    }
    lines.push(`  </${itemTag}>`);
  }
  lines.push(`</${rootTag}>`, "");
  return lines.join("\n");
}

async function readXmlOrEmpty(filePath, rootTag) {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      const initial = `<?xml version="1.0" encoding="UTF-8"?>\n<${rootTag}>\n</${rootTag}>\n`;
      await fs.writeFile(filePath, initial, "utf8");
      return initial;
    }
    throw err;
  }
}

export async function readAllUsers(filePath) {
  try {
    const xml = await readXmlOrEmpty(filePath, "users");
    return parseRecords(xml, "user", USER_FIELDS);
  } catch (err) {
    console.error("Failed to read users XML:", err);
    return [];
  }
}

export async function readAllComplaints(filePath) {
  try {
    const xml = await readXmlOrEmpty(filePath, "complaints");
    return parseRecords(xml, "complaint", COMPLAINT_FIELDS);
  } catch (err) {
    console.error("Failed to read complaints XML:", err);
    return [];
  }
}

export function addUser(filePath, userData) {
  return withFileLock(filePath, async () => {
    const users = await readAllUsers(filePath);
    const normalized = {};
    for (const field of USER_FIELDS) {
      normalized[field] = String(userData[field] ?? "");
    }
    users.push(normalized);
    const xml = serializeRecords("users", "user", users, USER_FIELDS);
    await fs.writeFile(filePath, xml, "utf8");
  });
}

export function addComplaint(filePath, complaintData) {
  return withFileLock(filePath, async () => {
    const complaints = await readAllComplaints(filePath);
    const normalized = {};
    for (const field of COMPLAINT_FIELDS) {
      normalized[field] = String(complaintData[field] ?? "");
    }
    complaints.push(normalized);
    const xml = serializeRecords(
      "complaints",
      "complaint",
      complaints,
      COMPLAINT_FIELDS
    );
    await fs.writeFile(filePath, xml, "utf8");
  });
}

export function updateComplaintStatus(filePath, complaintId, newStatus, remark) {
  return withFileLock(filePath, async () => {
    const complaints = await readAllComplaints(filePath);
    const target = complaints.find((c) => c.id === complaintId);
    if (!target) {
      return false;
    }
    target.status = String(newStatus ?? "");
    target.adminRemark = String(remark ?? "");
    const xml = serializeRecords(
      "complaints",
      "complaint",
      complaints,
      COMPLAINT_FIELDS
    );
    await fs.writeFile(filePath, xml, "utf8");
    return true;
  });
}

export async function findComplaintById(filePath, complaintId) {
  const all = await readAllComplaints(filePath);
  return all.find((c) => c.id === complaintId) || null;
}

export async function getComplaintsByStudent(filePath, studentId) {
  const all = await readAllComplaints(filePath);
  return all.filter((c) => c.studentId === studentId);
}

export async function generateNextComplaintId(filePath) {
  const all = await readAllComplaints(filePath);
  let max = 0;
  for (const c of all) {
    const id = c.id || "C000";
    const num = Number.parseInt(id.slice(1), 10);
    if (!Number.isNaN(num) && num > max) {
      max = num;
    }
  }
  return `C${String(max + 1).padStart(3, "0")}`;
}

export async function generateNextUserId(filePath) {
  const all = await readAllUsers(filePath);
  let max = 0;
  for (const u of all) {
    const id = u.id || "U000";
    if (id.startsWith("U")) {
      const num = Number.parseInt(id.slice(1), 10);
      if (!Number.isNaN(num) && num > max) {
        max = num;
      }
    }
  }
  return `U${String(max + 1).padStart(3, "0")}`;
}

export async function isRollNoTaken(filePath, rollNo) {
  const users = await readAllUsers(filePath);
  const needle = String(rollNo ?? "").toLowerCase();
  return users.some((u) => (u.rollNo || "").toLowerCase() === needle);
}
