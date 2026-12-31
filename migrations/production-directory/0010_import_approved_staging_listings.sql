-- Import the two owner-approved, public directory listings from staging.
-- No contact email or private submission record is copied.
-- Public copy and images match the reviewed staging listings as of 2026-12-25.
INSERT OR IGNORE INTO directory_sites (
  id,slug,website_url,url_key,website_name,category_slug,description,
  tagline,short_description,long_description,tags_json,pricing_model,
  platforms_json,favicon_url,image_url,gallery_json,language_code,
  status,published_at,updated_at,features_json
) VALUES (
  'a2a4c37d-9d93-46ac-b4f6-2a937d1eca49',
  'make-digital-work-flow-one-workspace-107-useful-b16373',
  'https://tools.nexaurenstory.com/',
  'https://tools.nexaurenstory.com',
  'Make digital work flow. One workspace. 107 useful tools.',
  'tools-software',
  'Edit images, manage PDFs, create QR codes and work with data in one focused browser workspace. Choose a task, adjust the details and get a usable result.',
  '107 practical browser tools for PDFs, images, QR codes, audio and everyday digital work.',
  'Edit images, manage PDFs, create QR codes and work with data in one focused browser workspace. Choose a task, adjust the details and get a usable result.',
  'Nexauren Tools is a browser-based collection of 107 online tools for everyday digital work. It includes image compression and conversion, PDF editing, QR code creation and scanning, text utilities, developer tools, generators, converters, calculators, audio tools, colour utilities and date and time tools. The tools are designed to work directly in the browser without requiring software installation.',
  '["online tools","PDF tools","image tools","QR code generator","developer tools"]',
  'unknown',
  '["Web"]',
  'https://tools.nexaurenstory.com/nexauren-symbol.svg',
  'https://tools.nexaurenstory.com/og-cover.png',
  '["https://tools.nexaurenstory.com/og-cover.png"]',
  'en',
  'published',
  '2026-12-25 14:50:12',
  '2026-12-25 14:50:12',
  '["Image compression and conversion","PDF editing and document tools","QR code creation and scanning","Developer, text and data utilities","Audio, colour and date tools"]'
),(
  '361f7a4e-f94f-4480-b3be-66ab5c67be4d',
  'free-business-tools-better-business-decisions-2573af',
  'https://business.nexaurenstory.com/',
  'https://business.nexaurenstory.com',
  'Free business tools. Better business decisions.',
  'business-services',
  'Free online business calculators and document tools for small businesses, freelancers and independent professionals. Work out prices, check profit, estimate costs and prepare everyday business documents.',
  'Free business calculators and document tools for independent businesses.',
  'Free online business calculators and document tools for small businesses, freelancers and independent professionals. Work out prices, check profit, estimate costs and prepare everyday business documents.',
  'Nexauren Business Studio brings free online business calculators and everyday document tools together in one workspace. Use calculators for profit margin, VAT, break-even, markup, freelance hourly rates and sales growth. The private workspace also helps users prepare quotes, invoices and receipts and manage client details. Public calculators can be used without an account. Tax rates, accounting rules and business requirements vary by country, so users can enter the values that apply to their situation.',
  '["business calculators","profit margin","VAT calculator","invoicing","small business"]',
  'unknown',
  '["Web"]',
  'https://business.nexaurenstory.com/favicon.svg',
  'https://ik.imagekit.io/rvvqacl3z/nexauren-discover/previews/business-nexaurenstory-com-1798210282465_tg5CNiHio.png',
  '["https://ik.imagekit.io/rvvqacl3z/nexauren-discover/previews/business-nexaurenstory-com-1798210282465_tg5CNiHio.png"]',
  'en',
  'published',
  '2026-12-25 14:54:22',
  '2026-12-25 14:54:22',
  '["Profit margin, VAT and break-even calculators","Markup and pricing calculations","Freelance hourly rate and sales growth tools","Quote, invoice and receipt workspace","Client details and business documents"]'
);
