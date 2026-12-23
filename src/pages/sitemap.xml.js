const pages = [
  { path: "", priority: "1.0", changefreq: "weekly" },
  { path: "compress-to-50kb/", priority: "0.8", changefreq: "monthly" },
  { path: "compress-to-100kb/", priority: "0.8", changefreq: "monthly" },
  { path: "compress-to-200kb/", priority: "0.8", changefreq: "monthly" },
  { path: "compress-to-500kb/", priority: "0.8", changefreq: "monthly" },
  { path: "compress-to-1mb/", priority: "0.8", changefreq: "monthly" },
  { path: "compress-jpg/", priority: "0.8", changefreq: "monthly" },
  { path: "compress-png/", priority: "0.8", changefreq: "monthly" },
  { path: "compress-webp/", priority: "0.8", changefreq: "monthly" },
  { path: "compress-avif/", priority: "0.8", changefreq: "monthly" },
  { path: "bulk-image-compressor/", priority: "0.8", changefreq: "monthly" },
  { path: "zip-image-compressor/", priority: "0.8", changefreq: "monthly" },
  { path: "compress-zip/", priority: "0.9", changefreq: "monthly" },
  { path: "image-resizer/", priority: "0.8", changefreq: "monthly" },
  { path: "image-format-converter/", priority: "0.8", changefreq: "monthly" },
  { path: "faq/", priority: "0.7", changefreq: "monthly" },
  { path: "about/", priority: "0.5", changefreq: "yearly" },
  { path: "privacy/", priority: "0.5", changefreq: "yearly" }
];

const siteUrl = "https://onlinecompressimage.com";

export async function GET() {
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
  .map(
    (page) => `  <url>
    <loc>${siteUrl}/${page.path}</loc>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>`;

  return new Response(sitemap, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
    },
  });
}
