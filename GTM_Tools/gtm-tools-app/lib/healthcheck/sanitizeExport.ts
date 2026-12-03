/** Removes secrets and fields the audit does not need before a container export leaves our server. */

type Json = Record<string, unknown>;

const SECRET_NAME = /token|secret|password|passwd|api[_\- ]?key|authorization|private[_\- ]?key/i;
const SECRET_VALUE = /sk-ant-[\w-]{10,}|EAA[A-Za-z0-9]{30,}|Bearer\s+[\w.~+/=-]{16,}|AIza[\w-]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;
const REDACTED = "[REDACTED]";

// Template source is large; Claude is told it is omitted.
const DROPPED_KEYS = new Set(["path", "accountId", "containerId", "workspaceId", "fingerprint", "tagManagerUrl", "templateData", "galleryReference"]);

const isVariableReference = (value: string) => /^\{\{[^{}]+\}\}$/.test(value.trim());

/** Redacts the literal values inside a GTM parameter tree, keeping its structure. */
function redactValues(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(redactValues);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node as Json).map(([key, child]) => {
      if (key === "value" && typeof child === "string") {
        return [key, child && !isVariableReference(child) ? REDACTED : child];
      }
      return [key, redactValues(child)];
    })
  );
}

export function sanitizeExport(node: unknown): unknown {
  if (typeof node === "string") return node.replace(SECRET_VALUE, REDACTED);
  if (Array.isArray(node)) return node.map(sanitizeExport);
  if (!node || typeof node !== "object") return node;

  const record = node as Json;

  // A parameter such as {key: "accessToken", value: "..."}.
  if (typeof record.key === "string" && SECRET_NAME.test(record.key)) return redactValues(record);

  // A table row such as {map: [{key: "name", value: "Authorization"}, {key: "value", value: "..."}]}.
  if (Array.isArray(record.map)) {
    const entries = record.map as Json[];
    const name = entries.find((entry) => /^(key|name|fieldName|parameter)$/i.test(String(entry?.key)))?.value;
    if (typeof name === "string" && SECRET_NAME.test(name)) {
      return {
        ...record,
        map: entries.map((entry) => (/value$/i.test(String(entry?.key)) ? redactValues(entry) : sanitizeExport(entry))),
      };
    }
  }

  // A constant variable whose name says it holds a secret.
  const secretConstant = record.type === "c" && typeof record.name === "string" && SECRET_NAME.test(record.name);

  return Object.fromEntries(
    Object.entries(record)
      .filter(([key]) => !DROPPED_KEYS.has(key))
      .map(([key, child]) => [key, secretConstant && key === "parameter" ? redactValues(child) : sanitizeExport(child)])
  );
}
