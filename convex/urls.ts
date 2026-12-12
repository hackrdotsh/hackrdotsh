// Only http(s) URLs may be stored - they are rendered as hrefs, so other
// schemes (javascript:, data:, ...) would be an XSS vector.
export function assertHttpUrl(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid URL");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http(s) URLs are allowed");
  }
}
