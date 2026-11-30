/**
 * NoSQL Injection Protection Middleware
 * Recursively scans and sanitizes request query, body, and params
 * to prevent MongoDB operator injection (e.g. { $gt: "" }, { $ne: "" }, $where).
 */

const sanitizeObject = (target) => {
  if (!target || typeof target !== 'object') {
    return target;
  }

  if (Array.isArray(target)) {
    return target.map(sanitizeObject);
  }

  const clean = {};
  for (const [key, value] of Object.entries(target)) {
    // Strip keys that start with $ (Mongo query operators) or contain . (dot notation traversal)
    if (key.startsWith('$') || key.includes('.')) {
      continue;
    }

    if (value && typeof value === 'object') {
      clean[key] = sanitizeObject(value);
    } else {
      clean[key] = value;
    }
  }

  return clean;
};

export const sanitizeNoSql = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }

  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query);
  }

  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeObject(req.params);
  }

  next();
};

export default sanitizeNoSql;
