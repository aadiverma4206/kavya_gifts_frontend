export function toDirectImageUrl(url) {
  if (!url) return "";

  if (Array.isArray(url)) {
    const firstValid = url.find((u) => u && (typeof u === "string" || typeof u === "object"));
    return firstValid ? toDirectImageUrl(firstValid) : "";
  }

  if (url && typeof url === "object") {
    const candidate = url.url || url.src || url.image || url.thumbnail || url.image_url;
    return typeof candidate === "string" ? toDirectImageUrl(candidate) : "";
  }

  if (typeof url !== "string") return "";

  const trimmed = url.trim();
  if (!trimmed) return "";

  if (trimmed.includes("dropbox.com")) {
    return trimmed.replace(/([?&])dl=0\b/, "$1raw=1");
  }

  const isGoogleDriveUrl =
    trimmed.includes("drive.google.com") || trimmed.includes("docs.google.com");

  if (isGoogleDriveUrl) {
    const patterns = [
      /\/file\/d\/([a-zA-Z0-9_-]+)/,
      /[?&]id=([a-zA-Z0-9_-]+)/,
      /\/d\/([a-zA-Z0-9_-]+)/,
    ];

    for (const pattern of patterns) {
      const match = trimmed.match(pattern);
      if (match) {
        const fileId = match[1];
        return `https://lh3.googleusercontent.com/d/${fileId}`;
      }
    }
  }

  return trimmed;
}
