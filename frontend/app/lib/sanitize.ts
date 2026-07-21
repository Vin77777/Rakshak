function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

const SAFE_HTML_TAGS = new Set(["h3", "h4", "strong", "li", "br"]);

export function sanitizeAndFormat(content: string): string {
  let safe = escapeHtml(content);

  safe = safe
    .replace(/### (.*)/g, '<h4 class="text-sm font-bold text-slate-900 dark:text-white mt-3 mb-1">$1</h4>')
    .replace(/## (.*)/g, '<h3 class="text-base font-bold text-slate-900 dark:text-white mt-4 mb-2">$1</h3>')
    .replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold">$1</strong>')
    .replace(/\n- (.*)/g, '<li class="text-sm ml-4 mt-1 list-disc">$1</li>')
    .replace(/\n(\d+)\. (.*)/g, '<li class="text-sm ml-4 mt-1 list-decimal">$2</li>')
    .replace(/\n\n/g, '<br class="mt-2" />')
    .replace(/\n/g, '<br />');

  return safe;
}

export function sanitizeHtmlForMap(str: string): string {
  return escapeHtml(str);
}
