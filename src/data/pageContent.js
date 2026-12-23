export const pageGuides = {
  '50kb': {
    eyebrow: '50KB Upload Guide',
    title: 'How to Keep Photos Sharp Under 50KB',
    intro:
      'A 50KB ceiling is common on passport, visa, exam registration, and signature upload forms. Reaching it cleanly usually takes a combination of smart resizing and lossy encoding rather than cranking quality down alone.',
    cards: [
      {
        title: 'Downscale Huge Camera Photos First',
        body: 'A 4000×3000px phone photo compressed to 50KB will look blocky. Lowering Resolution Scaling to 40–60% lets the encoder keep crisp facial features and readable text inside the same 50KB budget.',
      },
      {
        title: 'Choose JPG for Portals, WebP for Web',
        body: 'Most government and university forms only accept .jpg or .jpeg. Leave Output Format set to JPG/JPEG for application uploads, or switch to WebP if the site accepts it.',
      },
      {
        title: 'Use a Plain Light Background',
        body: 'Complex backgrounds consume bits that should go toward the subject. For passport photos and scanned signatures, cropping tightly around a clean background dramatically improves clarity under 50KB.',
      },
    ],
    table: {
      heading: 'Typical 50KB Portal Use Cases',
      headers: ['Upload Type', 'Typical Dimensions', 'Recommended Format', 'Tip'],
      rows: [
        ['Passport / ID Photo', '400×500 to 600×600 px', 'JPG / JPEG', 'Crop closely to head and shoulders'],
        ['Scanned Signature', '300×120 to 600×200 px', 'JPG / JPEG', 'High contrast white background'],
        ['Thumb Impression', '240×240 px', 'JPG / JPEG', 'Avoid extreme blur or shadows'],
      ],
    },
    faqs: [
      {
        q: 'Why does my image still look blurry at 50KB?',
        a: 'If the original pixel dimensions are very large (e.g., 3000px+), too much detail must be discarded to fit into 50KB. Try reducing Resolution Scaling to 30–50% or cropping out empty margins before compressing.',
      },
      {
        q: 'Can I compress a scanned PNG signature under 50KB?',
        a: 'Yes. Select JPG/JPEG or WebP as the output format because PNG is lossless and rarely shrinks flat scans as efficiently as JPEG or WebP.',
      },
      {
        q: 'Will my file be strictly 50KB or smaller?',
        a: 'In target-size mode the engine searches quality and dimensions so the output stays at or below 50KB, while preserving your original if it is already smaller.',
      },
    ],
    relatedLinks: [
      { href: '/compress-to-100kb/', label: 'Compress to 100KB' },
      { href: '/compress-jpg/', label: 'Compress JPG' },
      { href: '/image-resizer/', label: 'Image Resizer' },
    ],
  },

  '100kb': {
    eyebrow: '100KB Optimization Guide',
    title: 'Getting the Best Quality at 100KB',
    intro:
      '100KB is the sweet spot for job portals, scholarship forms, CMS thumbnails, and lightweight email attachments. At moderate dimensions, you can keep sharp details with virtually no visible artifacts.',
    cards: [
      {
        title: 'Ideal for Document Scans & Portraits',
        body: 'At around 800–1200px wide, a 100KB JPEG keeps text crisp and skin tones smooth—well suited for ID cards, certificates, resumes, and profile pictures.',
      },
      {
        title: 'Convert Screenshots From PNG',
        body: 'Uncompressed screenshots often sit between 600KB and 2MB. Switching Output Format to WebP or JPEG cuts file weight dramatically so they easily drop under 100KB.',
      },
      {
        title: 'Batch Process Entire Folders',
        body: 'Drop multiple photos at once—every image is compressed locally inside a background Web Worker so the page stays responsive even when processing a large set.',
      },
    ],
    table: {
      heading: 'How 100KB Compares Across Formats',
      headers: ['Format', 'Typical Visual Quality at 100KB', 'Portal Compatibility', 'Best Use Case'],
      rows: [
        ['JPG / JPEG', 'Very good up to ~1000px wide', 'Universal', 'Forms, government sites, email'],
        ['WebP', 'Excellent up to ~1400px wide', 'Modern browsers & CMS', 'Blogs, product cards, avatars'],
        ['PNG', 'Best only for small icons/logos', 'Universal', 'Simple graphics with transparency'],
      ],
    },
    faqs: [
      {
        q: 'How do I compress an image to exactly 100KB?',
        a: 'Keep the 100 KB preset active and click Compress Images. If the original is larger than 100KB, the compressor fits quality (and dimensions if needed) right up to 100KB.',
      },
      {
        q: 'What if my photo is already smaller than 100KB?',
        a: 'The tool never inflates a file that is already below your target size—it keeps your original file untouched.',
      },
      {
        q: 'Is it safe to compress ID cards or certificates to 100KB here?',
        a: 'Yes. Files are processed locally inside your browser using Canvas APIs and are never uploaded to any server.',
      },
    ],
    relatedLinks: [
      { href: '/compress-to-50kb/', label: 'Compress to 50KB' },
      { href: '/compress-to-200kb/', label: 'Compress to 200KB' },
      { href: '/bulk-image-compressor/', label: 'Bulk Compressor' },
    ],
  },

  '200kb': {
    eyebrow: '200KB Guide',
    title: 'Balancing Detail and Speed at 200KB',
    intro:
      'A 200KB budget works exceptionally well for e-commerce product photos, blog article images, portfolio previews, and web portals that reject multi-megabyte smartphone uploads.',
    cards: [
      {
        title: 'Clean E-Commerce & Product Grids',
        body: 'Keeping catalog photos under 200KB helps category pages load quickly on mobile networks while preserving fabric texture, labels, and color accuracy.',
      },
      {
        title: 'Strong Core Web Vitals (LCP)',
        body: 'Large hero and inline images are the most common cause of slow Largest Contentful Paint scores. Dropping 2MB originals to 150–200KB noticeably speeds up page loads.',
      },
      {
        title: 'No Quality Guesswork',
        body: 'Instead of manually exporting five times in a photo editor, the target-size engine automatically finds the highest quality that fits under 200KB.',
      },
    ],
    faqs: [
      {
        q: 'Should I use 200KB or 500KB for website images?',
        a: 'Use 100–200KB for inline content, product cards, and mobile banners. Reserve 300–500KB for wide desktop hero photographs with fine detail.',
      },
      {
        q: 'Does 200KB compression keep image aspect ratio intact?',
        a: 'Yes. If an image needs downscaling to fit under 200KB, width and height are reduced proportionally so nothing gets stretched or cropped.',
      },
      {
        q: 'Which format looks best at 200KB?',
        a: 'WebP typically retains noticeably sharper edges than JPEG at the same 200KB budget, making it ideal for websites.',
      },
    ],
    relatedLinks: [
      { href: '/compress-to-100kb/', label: 'Compress to 100KB' },
      { href: '/compress-to-500kb/', label: 'Compress to 500KB' },
      { href: '/compress-webp/', label: 'Compress WebP' },
    ],
  },

  '500kb': {
    eyebrow: '500KB Guide',
    title: 'High-Resolution Photos Under 500KB',
    intro:
      'For wide desktop banners, real-estate galleries, and high-detail product zoom shots, 500KB offers plenty of headroom for crisp detail without bogging down visitors on slower connections.',
    cards: [
      {
        title: 'Ideal for Full-Width Web Banners',
        body: 'A 1600–1920px wide photograph encoded to WebP or JPEG at 400–500KB looks sharp on Retina and 1080p displays while loading far faster than a 4MB raw export.',
      },
      {
        title: 'Better Email & Slack Sharing',
        body: 'Attaching a batch of 500KB photos instead of 6MB phone shots keeps email threads well below attachment caps and prevents slow previews.',
      },
      {
        title: 'Preview Before Saving',
        body: 'Click any finished card to open the preview modal and inspect fine textures, typography, and gradients before downloading.',
      },
    ],
    faqs: [
      {
        q: 'Will a 500KB image lose noticeable quality on desktop screens?',
        a: 'Usually no. For most photographs under 2000px wide, 500KB in JPEG or WebP looks visually indistinguishable from a multi-megabyte original at normal viewing distances.',
      },
      {
        q: 'Can I compress multiple 5MB camera photos to 500KB at once?',
        a: 'Yes. Drop all files together, keep the 500 KB preset selected, compress them, and grab everything in one ZIP download.',
      },
      {
        q: 'Should I choose PNG or WebP for graphics under 500KB?',
        a: 'WebP handles both transparency and gradients much more compactly than PNG, giving you sharper graphics inside the 500KB cap.',
      },
    ],
    relatedLinks: [
      { href: '/compress-to-200kb/', label: 'Compress to 200KB' },
      { href: '/compress-to-1mb/', label: 'Compress to 1MB' },
      { href: '/bulk-image-compressor/', label: 'Bulk Compressor' },
    ],
  },

  '1mb': {
    eyebrow: '1MB Guide',
    title: 'Shrinking Multi-Megabyte Camera Photos Below 1MB',
    intro:
      'Modern phones and mirrorless cameras produce 5MB to 15MB files by default. Bringing them under 1MB strips wasted bloat while keeping high resolution suitable for full-screen viewing and sharing.',
    cards: [
      {
        title: 'Built for DSLR & iPhone Originals',
        body: 'Drop heavy JPEG or PNG exports straight from your camera roll or editing software. Off-thread Web Worker encoding keeps the tab smooth while shrinking them.',
      },
      {
        title: 'Preserve Large Print-Preview Dimensions',
        body: 'Unlike tiny 50KB limits, a 1MB ceiling lets you preserve 2000px+ dimensions so photos remain usable for slide decks, PDF portfolios, and client review proofs.',
      },
      {
        title: 'Instant Bulk ZIP Export',
        body: 'After shrinking dozens of high-res photos below 1MB, download the entire batch in one archive using fast browser-side ZIP packaging.',
      },
    ],
    faqs: [
      {
        q: 'How much smaller is 1MB compared to a typical phone photo?',
        a: 'Most 12MP–48MP smartphone photos are 3MB to 12MB. Compressing to under 1MB reduces file size by 65% to 90% with minimal visible difference on screens.',
      },
      {
        q: 'Can I keep my original 4000px dimensions under 1MB?',
        a: 'For many images, yes. If an image is especially detailed or noisy, the engine gently scales resolution only after lowering quality alone is no longer enough.',
      },
      {
        q: 'Is there a daily upload limit or watermark?',
        a: 'No. Because processing happens directly on your device, there are no server limits, account walls, or watermarks.',
      },
    ],
    relatedLinks: [
      { href: '/compress-to-500kb/', label: 'Compress to 500KB' },
      { href: '/bulk-image-compressor/', label: 'Bulk Compressor' },
      { href: '/compress-jpg/', label: 'Compress JPG' },
    ],
  },

  jpg: {
    eyebrow: 'JPG / JPEG Optimization',
    title: 'How JPG Compression Works Best',
    intro:
      'JPEG uses lossy compression tuned for human vision, making it the standard choice for photographs, portraits, gradients, and universal portal compatibility.',
    cards: [
      {
        title: '75–85% Quality Is the Sweet Spot',
        body: 'Most cameras save JPEGs at 92–98% quality, which doubles or triples file size for negligible visual gain. Dropping to 75–82% routinely saves 50–70% of bytes.',
      },
      {
        title: 'Automatic Metadata Stripping',
        body: 'Re-encoding through HTML5 Canvas discards bulky EXIF blocks, GPS coordinates, and embedded camera thumbnails—making images both smaller and more private.',
      },
      {
        title: 'Know When to Switch Away From JPG',
        body: 'JPG does not support transparency and introduces subtle halos around sharp UI text or logos. For screenshots, icons, or transparent assets, use WebP or PNG instead.',
      },
    ],
    faqs: [
      {
        q: 'Is JPG the same as JPEG?',
        a: 'Yes. They are identical formats—.jpg simply uses a three-letter extension originally required by older Windows systems.',
      },
      {
        q: 'Does re-compressing a JPG multiple times degrade quality?',
        a: 'Yes, repeated lossy saves compound compression artifacts. Always compress from your original master photo whenever possible.',
      },
      {
        q: 'Why did my JPG get filled with a white background?',
        a: 'When converting a transparent PNG or WebP to JPEG, transparent pixels have no alpha channel in JPG, so they are cleanly flattened onto white.',
      },
    ],
    relatedLinks: [
      { href: '/compress-png/', label: 'Compress PNG' },
      { href: '/compress-webp/', label: 'Compress WebP' },
      { href: '/compress-to-100kb/', label: 'Compress to 100KB' },
    ],
  },

  png: {
    eyebrow: 'PNG Optimization',
    title: 'Compressing PNG Without Breaking Transparency',
    intro:
      'PNG uses lossless compression, which keeps logos, UI icons, and sharp screenshots crystal clear—at the cost of much larger files for photographs and noisy gradients.',
    cards: [
      {
        title: 'Transparency-Aware Smart Conversion',
        body: 'When you lower quality or scale down a PNG, our engine checks for transparent pixels. Images with alpha stay transparent via WebP; opaque photos can shrink much further as JPEG or WebP.',
      },
      {
        title: 'Stop Uploading PNG Photographs',
        body: 'If your PNG is a camera photo or screenshot over 1MB, converting it to WebP or JPEG often cuts file size by 70–85% with virtually identical appearance.',
      },
      {
        title: 'Keep Crisp UI Graphics Lossless',
        body: 'For small logos, badges, or crisp diagrams with sharp edges and flat colors, keep quality near 100% and scale only to the exact size your layout needs.',
      },
    ],
    faqs: [
      {
        q: 'Why is my PNG file bigger than a JPG of the same picture?',
        a: 'PNG is lossless and stores every pixel accurately, so complex photographic textures and gradients cannot be discarded the way lossy JPEG or WebP encoders do.',
      },
      {
        q: 'Will transparent backgrounds be preserved?',
        a: 'Yes—when transparency is detected, the compressor avoids flattening onto white and uses an alpha-capable format such as PNG or WebP.',
      },
      {
        q: 'What is the best alternative to PNG for websites?',
        a: 'WebP supports full alpha transparency like PNG while producing significantly smaller files for both photos and transparent graphics.',
      },
    ],
    relatedLinks: [
      { href: '/compress-webp/', label: 'Compress WebP' },
      { href: '/image-format-converter/', label: 'Format Converter' },
      { href: '/compress-jpg/', label: 'Compress JPG' },
    ],
  },

  webp: {
    eyebrow: 'WebP Optimization',
    title: 'Why WebP Makes Websites Noticeably Faster',
    intro:
      'WebP delivers substantially smaller files than both JPEG and PNG while supporting transparency, making it the default recommended format for modern web performance and Core Web Vitals.',
    cards: [
      {
        title: '25–35% Smaller Than Equivalent JPEG',
        body: 'At comparable visual quality, WebP encodes gradients and edges more efficiently than JPEG, shrinking image payload across hero banners, blogs, and product grids.',
      },
      {
        title: 'Transparent Graphics Without PNG Bloat',
        body: 'WebP supports full 8-bit alpha transparency at a fraction of PNG file size—great for stickers, product cutouts, and layered UI assets.',
      },
      {
        title: 'Supported Across All Modern Browsers',
        body: 'Chrome, Safari, Firefox, and Edge all natively decode WebP, so you can safely serve it to the vast majority of desktop and mobile visitors.',
      },
    ],
    table: {
      heading: 'WebP vs JPG vs PNG at a Glance',
      headers: ['Feature', 'WebP', 'JPG', 'PNG'],
      rows: [
        ['Transparency (Alpha)', 'Yes', 'No', 'Yes'],
        ['Compression Efficiency', 'High', 'Medium', 'Low (photos)'],
        ['Best For', 'Websites & apps', 'Forms & email', 'Logos & lossless masters'],
        ['Browser Support', 'All modern browsers', 'Universal', 'Universal'],
      ],
    },
    faqs: [
      {
        q: 'Can I convert JPG or PNG directly to WebP here?',
        a: 'Yes. Select WEBP in Output Format, adjust quality or a target KB size, and compress—your download will automatically use the .webp extension.',
      },
      {
        q: 'Does switching to WebP help SEO?',
        a: 'Indirectly, yes. Smaller images improve page load speed and Largest Contentful Paint (LCP), which are key factors in user experience and Core Web Vitals.',
      },
      {
        q: 'Should I use WebP for government or job application forms?',
        a: 'Usually no—many older upload portals still require JPG/JPEG. Check accepted extensions first and use our JPG compressor when needed.',
      },
    ],
    relatedLinks: [
      { href: '/compress-avif/', label: 'Compress AVIF' },
      { href: '/compress-png/', label: 'Compress PNG' },
      { href: '/image-format-converter/', label: 'Format Converter' },
    ],
  },

  avif: {
    eyebrow: 'AVIF Optimization',
    title: 'Next-Gen Compression With AVIF',
    intro:
      'AVIF uses AV1 video-codec intra-frame compression to achieve smaller file sizes than both JPEG and WebP, especially on smooth gradients, illustrations, and high-resolution photographs.',
    cards: [
      {
        title: 'Ultra-Compact File Sizes',
        body: 'AVIF excels at low bitrates, often cutting file size dramatically below JPEG while avoiding harsh blocking artifacts on skies, skin tones, and shadows.',
      },
      {
        title: 'Encoding Takes More CPU',
        body: 'Because AVIF encoding is far more compute-intensive than JPEG or WebP, our compressor runs it inside a background Web Worker so your browser tab stays responsive.',
      },
      {
        title: 'Check Browser Support',
        body: 'AVIF works in current Chrome, Firefox, Edge, and Safari versions, though older apps and email clients may still expect JPG or WebP fallbacks.',
      },
    ],
    faqs: [
      {
        q: 'Why is AVIF slower to compress than JPG or WebP?',
        a: 'AVIF software encoders analyze much larger prediction blocks and complex transforms, requiring more CPU per image. Using WebP is much faster when converting large batches.',
      },
      {
        q: 'What if my browser cannot encode AVIF natively?',
        a: 'If a browser does not support AVIF export on Canvas, the engine automatically falls back to WebP or JPEG so your compression still succeeds.',
      },
      {
        q: 'Is AVIF always smaller than WebP?',
        a: 'For most photographs and smooth gradients, yes—though on very small icons or sharp text screenshots, WebP or PNG can sometimes match or beat it.',
      },
    ],
    relatedLinks: [
      { href: '/compress-webp/', label: 'Compress WebP' },
      { href: '/image-format-converter/', label: 'Format Converter' },
      { href: '/bulk-image-compressor/', label: 'Bulk Compressor' },
    ],
  },

  bulk: {
    eyebrow: 'Batch Processing Guide',
    title: 'Tips for Compressing Large Batches Smoothly',
    intro:
      'Whether you are optimizing a folder of product photos, wedding previews, or blog assets, batch compression runs locally in a background Web Worker so you can drop dozens of files at once with zero upload queues.',
    cards: [
      {
        title: 'Apply One Consistent Target Across All Files',
        body: 'Pick a single KB preset or quality level once—every image in the queue uses those settings automatically, ensuring uniform weight across your whole gallery.',
      },
      {
        title: 'Upload a ZIP Directly',
        body: 'Have images packed inside a .zip archive? Drop the ZIP straight into the upload box to extract, compress every photo inside, and re-download them together.',
      },
      {
        title: 'One-Click Fast ZIP Export',
        body: 'When finished, Download All as ZIP bundles your already-compressed images instantly using STORE mode so your browser never stalls re-compressing binary files.',
      },
    ],
    faqs: [
      {
        q: 'Is there a maximum number of images I can compress at once?',
        a: 'There is no artificial server limit. Practical limits depend only on your device memory—on mobile phones, batches of 20–50 large photos at a time stay smoothest.',
      },
      {
        q: 'Will compressing 50 images freeze my browser tab?',
        a: 'No. Image decoding, resizing, encoding, and thumbnail generation run inside a background Web Worker with OffscreenCanvas when supported.',
      },
      {
        q: 'Can I preview individual compressed images from a batch?',
        a: 'Yes. Click Preview on any completed file card to inspect the compressed image before saving it individually or as part of the ZIP.',
      },
    ],
    relatedLinks: [
      { href: '/compress-zip/', label: 'ZIP Compressor' },
      { href: '/zip-image-compressor/', label: 'ZIP Image Compressor' },
      { href: '/compress-to-200kb/', label: 'Compress to 200KB' },
    ],
  },

  resizer: {
    eyebrow: 'Scaling & Resolution Guide',
    title: 'How Resizing Reduces File Size Fast',
    intro:
      'Pixel count is the biggest driver of image file weight. Cutting an image width and height in half reduces total pixels by 75%—often delivering a sharper result at low KB targets than extreme compression alone.',
    cards: [
      {
        title: 'Percentage Scaling Preserves Aspect Ratio',
        body: 'Drag the Resolution Scaling slider from 100% down to 20% to shrink width and height proportionally with zero stretching or accidental cropping.',
      },
      {
        title: 'Right-Size for Actual Display Width',
        body: 'If your website displays blog photos at 800px wide, serving a 4000px camera image wastes bandwidth and forces browsers to resize every frame during rendering.',
      },
      {
        title: 'Pair Scaling With Quality or Target KB',
        body: 'Combining moderate scaling (60–80%) with 75–85% quality or a target preset (100KB, 200KB, 500KB) produces cleaner edges than squeezing a full-size file down.',
      },
    ],
    table: {
      heading: 'How Percentage Scaling Affects Total Pixels',
      headers: ['Scale Setting', '4000×3000px Becomes', 'Total Pixels Remaining', 'Best For'],
      rows: [
        ['100%', '4000×3000 px', '12.0 MP (100%)', 'Full-res archiving & zoom views'],
        ['75%', '3000×2250 px', '6.75 MP (56%)', 'Hero banners & high-DPI displays'],
        ['50%', '2000×1500 px', '3.0 MP (25%)', 'Blog posts, emails & galleries'],
        ['25%', '1000×750 px', '0.75 MP (6%)', 'Thumbnails & strict 50–100KB limits'],
      ],
    },
    faqs: [
      {
        q: 'Does scaling down hurt sharpness?',
        a: 'No—downscaling with high-quality smoothing keeps images sharp as long as the final pixel dimensions are still equal to or larger than where the image is displayed.',
      },
      {
        q: 'Can I resize multiple images at once?',
        a: 'Yes. Upload as many photos as you need, set Resolution Scaling once, and download all resized images individually or as a single ZIP.',
      },
      {
        q: 'Why does resizing help me hit 50KB or 100KB more cleanly?',
        a: 'Fewer pixels mean the encoder spends more bits per pixel, reducing visible blocky artifacts and ringing around edges.',
      },
    ],
    relatedLinks: [
      { href: '/compress-to-50kb/', label: 'Compress to 50KB' },
      { href: '/compress-to-100kb/', label: 'Compress to 100KB' },
      { href: '/image-format-converter/', label: 'Format Converter' },
    ],
  },

  converter: {
    eyebrow: 'Format Conversion Guide',
    title: 'Choosing the Right Output Image Format',
    intro:
      'Picking the right format saves more bytes than almost any quality tweak. Use the Output Format dropdown above to convert JPG, PNG, WebP, and AVIF files while compressing them in one step.',
    cards: [
      {
        title: 'Convert PNG Photos to WebP or JPG',
        body: 'Large photographic PNGs shrink the most—switching to WebP or JPG routinely cuts file size by 70% or more without noticeable loss.',
      },
      {
        title: 'Convert WebP Back to JPG for Portals',
        body: 'If an application form, printer, or older editor rejects .webp downloads, switch Output Format to JPG/JPEG for universal compatibility.',
      },
      {
        title: 'Upgrade Older JPEGs to WebP or AVIF',
        body: 'For websites and apps, converting legacy JPG catalogs to WebP (or AVIF where supported) speeds up loading times and improves Core Web Vitals.',
      },
    ],
    table: {
      heading: 'Quick Format Decision Table',
      headers: ['Your Goal', 'Best Output Format', 'Why'],
      rows: [
        ['Fastest website loading', 'WebP or AVIF', 'Smallest files across modern browsers'],
        ['Government / job portal upload', 'JPG / JPEG', 'Accepted by virtually every upload form'],
        ['Transparent logo or icon', 'PNG or WebP', 'Full alpha transparency support'],
        ['Emailing sharp photographs', 'JPG / JPEG', 'Renders reliably in all mail clients'],
      ],
    },
    faqs: [
      {
        q: 'Can I convert and compress at the same time?',
        a: 'Yes. Select your target Output Format plus either a KB preset or Custom Quality slider, and both happen in a single local pass.',
      },
      {
        q: 'Are converted files renamed with the right extension?',
        a: 'Yes. Single downloads and ZIP exports automatically update the filename extension (.jpg, .png, .webp, or .avif).',
      },
      {
        q: 'Do my images get uploaded to convert formats?',
        a: 'Never. All decoding and encoding happens inside your browser with zero server uploads.',
      },
    ],
    relatedLinks: [
      { href: '/compress-webp/', label: 'Compress WebP' },
      { href: '/compress-png/', label: 'Compress PNG' },
      { href: '/compress-avif/', label: 'Compress AVIF' },
    ],
  },

  'zip-images': {
    eyebrow: 'ZIP Image Workflow',
    title: 'Compress Photos Inside a ZIP Without Unzipping Manually',
    intro:
      'Skip manually extracting folders, running each image through a tool, and zipping everything back up. Drop your .zip archive right above to batch-compress embedded photos to a target KB size.',
    cards: [
      {
        title: 'Automatic Extraction in Memory',
        body: 'JSZip reads your uploaded archive right inside your browser, finds every JPG, PNG, WebP, or AVIF file (including nested subfolders), and queues them automatically.',
      },
      {
        title: 'Exact KB Presets for Every Photo',
        body: 'Apply 50KB, 100KB, 200KB, 500KB, 1MB, or custom quality across every extracted photo at once, then inspect individual sizes before downloading.',
      },
      {
        title: 'Need Non-Image Files Preserved?',
        body: 'If your ZIP also contains PDFs, code, JSON, or Office documents that must stay inside the archive, switch to our dedicated ZIP Archive Compressor.',
      },
    ],
    faqs: [
      {
        q: 'What is the difference between this page and Compress ZIP?',
        a: 'This page extracts images from a ZIP so you can preview them individually and hit exact KB limits. The Compress ZIP page keeps the entire archive intact (including PDFs, docs, and code) and re-packages it with smart compression.',
      },
      {
        q: 'Does it preserve nested folder names when re-zipping?',
        a: 'Yes, extracted files retain their source archive grouping when exported back to a ZIP file.',
      },
      {
        q: 'Is it safe for private photo archives?',
        a: 'Yes. Neither the ZIP archive nor the photos inside it are ever uploaded to a server.',
      },
    ],
    relatedLinks: [
      { href: '/compress-zip/', label: 'Full ZIP Archive Compressor' },
      { href: '/bulk-image-compressor/', label: 'Bulk Image Compressor' },
      { href: '/compress-to-100kb/', label: 'Compress to 100KB' },
    ],
  },
};
