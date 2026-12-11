"""Builds the per-feature ad landing pages under /lp/<slug>/ from one template.

Same layout as the hand-made /lp/quoting/ page: noindex, one action (the live
demo, tagged ?try=<slug> so demo visits are reported by page), store badges,
how-it-works steps with real app screenshots, a feature grid, FAQ and a CTA band.

    python3 tools/build_feature_lps.py      # rewrites lp/<slug>/index.html for every page below
"""
import html
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
E = html.escape

# Real app screenshots (width x height) already in the repo
IMG = {
    "room": ("/tour/img/03-5fd6a3.webp", 600, 1246, "The Add Room form with Full Room selected, a room name and measurements"),
    "floor-opts": ("/tour/img/05-ac835c.webp", 600, 1246, "Floor Options with include floor, wetroom tray, floor prep and underfloor heating"),
    "tile-types": ("/tour/img/07-6fc1fc.webp", 600, 1246, "The Tile Type list: Ceramic, Porcelain, Natural Stone, Modular Pattern, Herringbone and Mosaic"),
    "room-total": ("/tour/img/09-b04cdd.webp", 600, 1246, "The estimated room total with tiles, adhesive, grout, tanking, prep and labour"),
    "materials": ("/guides/img/app-materials.webp", 600, 1300, "The Materials screen with job totals for tiles, adhesive, grout, sealant and tanking kits, then each room"),
    "disto": ("/images/tileiq-add-room-screen.png", 520, 1167, "The Add Room screen with the Disto button at the top"),
    "estimate": ("/tour/img/10-003b2e.webp", 600, 1246, "A generated estimate in TileIQ Pro"),
    "ai-card": ("/tour/img/11-a4314f.webp", 600, 1246, "The AI Description card on an estimate with a style picker and a Generate button"),
    "ai-styles": ("/tour/img/12-a12c73.webp", 600, 1246, "AI description styles: Professional, Labour Focused, Materials, Fixing Method, Subfloor Prep, Customer Friendly"),
    "accepted": ("/tour/img/16-688ec1.webp", 600, 1246, "A job showing the estimate accepted, with a Schedule Job button"),
    "schedule": ("/tour/img/17-c75c8f.webp", 600, 1298, "The Schedule Job sheet with start and end dates and Save and Send to Customer"),
    "date-email": ("/tour/img/18-e5162e.webp", 600, 1246, "The email a customer receives with the proposed date, Confirm and Suggest buttons and a calendar file"),
    "calendar": ("/tour/img/22-11eed7.webp", 600, 1246, "The Calendar tab showing a booked job"),
    "accounts": ("/tour/img/23-de17a5.webp", 600, 1246, "Accounting Software options: None, FreeAgent, QuickBooks and Xero"),
    "to-invoice": ("/tour/img/24-a5ae21.webp", 600, 1246, "An estimate with Convert to Invoice and an Export button for FreeAgent"),
    "finished": ("/tour/img/27-fa4744.webp", 600, 1298, "A completed job with finished photos"),
    "jobs": ("/tour/img/30-916846.webp", 600, 1246, "The TileIQ Pro jobs list with a progress tracker on each job"),
    "pf-home": ("/guides/img/portfolio-home.webp", 600, 1300, "A TileIQ portfolio home page showing a tiler's projects, work filters and a Request a quote button"),
    "pf-project": ("/guides/img/portfolio-project.webp", 600, 1300, "A TileIQ portfolio project page with a photo gallery and project details"),
    "money-year": ("/lp/money/img/money-tax-year.webp", 600, 1298, "The Money screen for the tax year: money in, CIS kept back by contractors, job and business costs, and cash surplus before tax"),
    "money-export": ("/lp/money/img/money-export.webp", 600, 1298, "Export for your accountant: a summary PDF and money in and money out spreadsheets"),
    "business-costs": ("/lp/money/img/business-costs.webp", 600, 1298, "Business costs by tax quarter, with Scan receipt and Add business cost buttons"),
    "money-went": ("/lp/money/img/where-the-money-went.webp", 600, 1298, "Money in and out month by month, and where the money went by category"),
    "customers": ("/lp/customers/img/customers.webp", 600, 1298, "The Customers screen with a search box and each customer's address and phone number"),
    "add-customer": ("/lp/customers/img/add-customer.webp", 600, 1298, "The Add Customer form with name, phone, email, address and notes"),
    "enquiry-job": ("/lp/web-enquiries/img/4-enquiry-in-tileiq.webp", 600, 1298, "A customer's job in TileIQ with their name, phone and email, and the job's progress tracker"),
}

PAGES = [
    dict(slug="measuring", kicker="MEASURING & MATERIALS",
         title="Measure once, TileIQ works out the materials",
         desc="Type the sizes in or send them from a Leica Disto. TileIQ works out the tiles, adhesive, grout, prep and labour for every room, wastage included.",
         h1=("Measure once.", "TileIQ works out the rest."),
         intro="Type the sizes in, or send them straight from a Leica Disto. TileIQ works out the tiles, adhesive, grout, prep and labour for every room, with your wastage built in.",
         hero="materials",
         steps_h="Four steps per room. No calculator.",
         steps=[("room", "Add the room", "Full room, floor only, walls only or a shower. Type the length, width and height, or tap Disto and measure."),
                ("tile-types", "Pick the tile", "Ceramic, porcelain, natural stone, modular, herringbone or mosaic, with your tile size, thickness and grout joint."),
                ("floor-opts", "Add the prep", "Floor prep, levelling, underfloor heating, a wet room tray, tanking and primer, ticked off as you survey."),
                ("room-total", "See the room total", "Tiles, adhesive, grout, prep and labour for the room, priced with your own rates.")],
         grid_h="Every bag and box counted.",
         grid=[("Leica Disto by Bluetooth", "Pair a compatible Leica Disto and measurements go straight into the room. No writing sizes on a bit of cardboard."),
               ("Wastage your way", "Set your own wall and floor wastage. It's added to the tiles you order and the price."),
               ("The whole materials list", "Tiles in m², adhesive and grout bags, trims, sealant and tanking kits, added up for the whole job."),
               ("Room by room", "Bathroom walls, en-suite floor, kitchen splashback: each room is worked out on its own, then totalled."),
               ("Extra work", "Add anything else with a description and a price, like boxing in or removing a bath."),
               ("Works offline", "No signal in the loft? Keep measuring. It syncs when you're back online.")],
         extra_img=None,
         faq=[("Which Leica Disto models work?", "TileIQ connects to compatible Leica Disto models by Bluetooth. If you're not sure about yours, check it supports Bluetooth, or ask us."),
              ("Do I need a Disto?", "No. You can type every measurement in yourself. The Disto just saves writing them down."),
              ("Can I set my own wastage?", "Yes. Wall and floor wastage percentages are in each room, and your defaults are in Settings."),
              ("Does it work out adhesive and grout?", "Yes. Adhesive and grout bags come from the area, your tile size, thickness and grout joint."),
              ("Does it work on iPhone and Android?", "Yes. TileIQ Pro is on the App Store and Google Play.")],
         cta=("Stop doing the maths on the back of a tile box.", "Try the live demo now. Unlimited estimates free for your first 14 days, no sign-up.")),

    dict(slug="invoices", kicker="INVOICES & ACCOUNTS",
         title="Estimate accepted, invoice in one tap",
         desc="Turn the estimate into an invoice without retyping it, record deposits and payments, see who owes you, and send it to FreeAgent, QuickBooks or Xero.",
         h1=("Estimate accepted.", "Invoice in one tap."),
         intro="Turn the estimate into an invoice without typing anything twice. Record deposits and payments, see who still owes you, and send it all to FreeAgent, QuickBooks or Xero.",
         hero="to-invoice",
         steps_h="From estimate to paid.",
         steps=[("estimate", "Convert to invoice", "The accepted estimate becomes the invoice: same customer, same rooms, same prices."),
                ("money-export", "Send it and get paid", "Email the invoice PDF or share it. Record the payment when it lands, and TileIQ shows what's still owed."),
                ("accounts", "Into your accounts", "Connect FreeAgent, QuickBooks or Xero and send the invoice across, so nobody types it in again.")],
         grid_h="The bits that usually eat your evenings.",
         grid=[("Deposits and part payments", "Take a deposit before you start. The invoice shows it, and the balance left to pay."),
               ("See who owes you", "Money owed to you, in one place, with overdue invoices flagged."),
               ("Payment terms", "Set your payment terms once, and TileIQ knows when each invoice is due."),
               ("CIS and reverse charge", "Working for a main contractor? Invoice with CIS deductions and reverse charge VAT, with materials at cost."),
               ("PDF or a link", "Send the invoice PDF by email, or share it however your customer likes."),
               ("FreeAgent, QuickBooks, Xero", "Connect your accounting software and invoices go straight across.")],
         extra_img=None,
         faq=[("Do I have to retype the estimate?", "No. Convert to Invoice turns the accepted estimate into the invoice, with everything already on it."),
              ("Can I take a deposit?", "Yes. Record a deposit before the job starts and it's taken off the balance on the invoice."),
              ("Which accounting software does it work with?", "FreeAgent, QuickBooks and Xero. Pick yours in Settings and connect it."),
              ("Does it handle CIS?", "Yes. You can invoice main contractors with CIS deductions and reverse charge VAT, and record the CIS they keep back."),
              ("Does it work on iPhone and Android?", "Yes. TileIQ Pro is on the App Store and Google Play.")],
         cta=("Invoice from the van, not the kitchen table.", "Try the live demo now. Unlimited estimates free for your first 14 days, no sign-up.")),

    dict(slug="diary", kicker="DIARY & SCHEDULING",
         title="Book jobs in, customers confirm the date",
         desc="When an estimate's accepted, pick the dates and send them to the customer. They confirm or suggest another date online, and it's all in your TileIQ calendar.",
         h1=("Book the job in.", "The customer confirms the date."),
         intro="When an estimate's accepted, pick the start and end dates and send them to the customer. They confirm or suggest another date from their phone, and it all lands in your TileIQ calendar.",
         hero="jobs",
         steps_h="No more back and forth by text.",
         steps=[("accepted", "Estimate accepted", "The job shows it's been accepted, with a Schedule Job button right there."),
                ("schedule", "Pick the dates", "Choose the start and end dates and send them to the customer in one go."),
                ("date-email", "They confirm", "The customer gets an email to confirm the date, or suggest another, plus a calendar file for their phone."),
                ("calendar", "It's in your diary", "Booked jobs show in the calendar. Tap any day to see what's on.")],
         grid_h="Know where you're meant to be.",
         grid=[("Confirmed online", "Customers confirm from the email. You see it in TileIQ, no phone tag."),
               ("Suggest a different date", "If the date doesn't suit them, they pick another and add a note."),
               ("This week on the home screen", "This week's jobs are on your home screen the moment you open the app."),
               ("Every job's progress", "Enquiry, surveyed, estimate sent, accepted, scheduled, in progress: see where each job is at a glance."),
               ("Google Calendar", "Connect your Google Calendar to see your other events alongside your jobs."),
               ("Customer messages", "Questions and date suggestions from customers appear on the job.")],
         extra_img=None,
         faq=[("Does the customer need the app?", "No. They get an email with Confirm and Suggest buttons and a calendar file."),
              ("What if they want a different date?", "They can suggest one with a note, and you'll see it in TileIQ."),
              ("Does it work with Google Calendar?", "Yes. You can connect your Google Calendar in TileIQ."),
              ("Can I move a job?", "Yes. Open the job and tap Edit Schedule."),
              ("Does it work on iPhone and Android?", "Yes. TileIQ Pro is on the App Store and Google Play.")],
         cta=("Spend less time arranging dates and more time tiling.", "Try the live demo now. Unlimited estimates free for your first 14 days, no sign-up.")),

    dict(slug="portfolio", kicker="PORTFOLIO WEBSITE",
         title="A portfolio of your work, without building a website",
         desc="Turn photos of finished jobs into a portfolio page with project galleries and a Request a quote button. Share the link, or put it on your own domain.",
         h1=("Show off your work.", "No website to build."),
         intro="Turn photos of your finished jobs into a portfolio page, with a gallery for each project and a Request a quote button. Share the link, or put it on a domain you already own.",
         hero="pf-home",
         steps_h="From finished job to shop window.",
         steps=[("finished", "Take your photos", "Add finished photos to the job when you're done, the way you already do."),
                ("pf-project", "Make it a project", "Each project gets a gallery, a category, the town and a short description, all on your portfolio page.")],
         grid_h="A shop window that updates itself.",
         grid=[("Request a quote button", "Visitors can ask you for an estimate straight from your portfolio."),
               ("Your own domain", "Use a tile-iq.com address, or connect a domain you already own."),
               ("Put it on your website", "Already have a site? Add your portfolio with a bit of embed code, or a button that links to it."),
               ("Share one job or all of them", "Send a single project or your whole portfolio by WhatsApp, Facebook or email."),
               ("Sorted by type of work", "Projects have categories, so customers can find bathrooms, kitchens or floors."),
               ("Keep jobs private", "Hide any project from your public portfolio with one switch.")],
         extra_img=None,
         faq=[("Do I need a website already?", "No. Your portfolio is a web page of its own. If you do have a website, you can add your portfolio to it."),
              ("Can I use my own domain?", "Yes. Use a tile-iq.com address, or connect a domain you already own."),
              ("Where do enquiries go?", "The Request a quote button sends enquiries straight to you."),
              ("Can I hide a job?", "Yes. Any project can be hidden from your public portfolio."),
              ("Does it work on iPhone and Android?", "Yes. TileIQ Pro is on the App Store and Google Play.")],
         cta=("Let your work win your next job.", "Try the live demo now. Unlimited estimates free for your first 14 days, no sign-up.")),

    dict(slug="money", kicker="MONEY & CIS",
         title="Money in, costs out, CIS sorted",
         desc="Record payments, deposits and CIS deductions, keep receipts for your costs, see your figures by tax quarter, and export them for your accountant.",
         h1=("Money in, costs out.", "Ready for your accountant."),
         intro="Record payments, deposits and the CIS your contractors keep back. Snap or forward your receipts, see your costs by tax quarter, and send your accountant a summary and spreadsheets.",
         hero="money-year",
         steps_h="Your books, kept as you go.",
         steps=[("money-went", "See where you stand", "Money in, CIS kept back, job costs and business costs for the month, quarter or tax year."),
                ("business-costs", "Keep your receipts", "Photograph a receipt or forward supplier emails. Costs are grouped by tax quarter."),
                ("money-export", "Send it to your accountant", "A summary PDF plus money in and money out spreadsheets, for any period.")],
         grid_h="The money side of the job, in the same app.",
         grid=[("Payments and deposits", "Record what you've been paid, by bank transfer, cash, card or cheque, and refunds if you give one."),
               ("CIS deductions", "Record the CIS a contractor keeps back, with the statement reference. It's counted as tax already paid."),
               ("Scan receipts", "Take a photo of a receipt and it's kept with the cost. Receipts can be a photo or a PDF."),
               ("Forward receipt emails", "Get your own receipt email address and forward supplier receipts to it."),
               ("Job costs and business costs", "Materials, skip hire and parking against each job, and van, phone and insurance for the business."),
               ("By tax quarter", "Business costs are shown by tax-year quarter, with a business share for things like the van.")],
         extra_img=None,
         faq=[("Is this my tax return?", "No. It keeps your money in and out in order, so your accountant (or you) can do the return. Figures are before tax."),
              ("Can I record CIS deductions?", "Yes. Record the payment and the CIS the contractor kept back, with the statement reference."),
              ("How do I keep receipts?", "Photograph them with Scan receipt, or forward supplier emails to your own receipt address."),
              ("What can I send my accountant?", "A summary PDF and money in and money out spreadsheets (CSV) for any period."),
              ("Does it work on iPhone and Android?", "Yes. TileIQ Pro is on the App Store and Google Play.")],
         cta=("No more shoebox of receipts at the end of the year.", "Try the live demo now. Unlimited estimates free for your first 14 days, no sign-up.")),

    dict(slug="customers", kicker="CUSTOMER RECORDS",
         title="Every customer, every job, in one place",
         desc="Keep every customer's details, address and jobs in TileIQ. Search by name, phone or address, start a new job for a repeat customer, and tap to call or email.",
         h1=("Every customer.", "Every job. One place."),
         intro="Keep every customer's details, address and jobs together. Search by name, phone or address, start a new job for a repeat customer in a tap, and call or email them from the job.",
         hero="customers",
         steps_h="No more scrolling through texts for a number.",
         steps=[("add-customer", "Add them once", "Name, phone, email, address and any notes. Or let a web enquiry fill it in for you."),
                ("enquiry-job", "Everything on the job", "Their details sit on every job, with tap to call, email and directions.")],
         grid_h="Built for how customers actually get in touch.",
         grid=[("Repeat customers", "Tap + Job on a customer to start their next estimate with their details already in."),
               ("Find them fast", "Search your customers by name, phone number or address."),
               ("Tap to call, email or get directions", "Phone numbers, emails and addresses on a job open your phone, email or maps straight away."),
               ("Notes", "Keep notes on a customer, like access, parking or pets."),
               ("Web enquiries", "Customers who enquire on your enquiry page arrive with their details filled in."),
               ("Know when they've looked", "See when a customer views, accepts or declines your estimate.")],
         extra_img=None,
         faq=[("Do web enquiries add the customer?", "Yes. A customer who enquires on your enquiry page arrives with their name, phone, email and postcode filled in."),
              ("Can I search my customers?", "Yes. Search by name, phone number or address."),
              ("Can I start a new job for an old customer?", "Yes. Tap + Job on the customer and their details are already filled in."),
              ("Will I know when they've read the estimate?", "Yes. TileIQ tells you when a customer views, accepts or declines it."),
              ("Does it work on iPhone and Android?", "Yes. TileIQ Pro is on the App Store and Google Play.")],
         cta=("Know who's who, without digging through your phone.", "Try the live demo now. Unlimited estimates free for your first 14 days, no sign-up.")),

    dict(slug="ai-estimates", kicker="AI ESTIMATE WORDING",
         title="AI writes the wording on your estimates",
         desc="TileIQ's AI writes a clear scope of works for your estimate from the rooms you've measured, in one of six styles. Edit anything before it goes.",
         h1=("The estimate's priced.", "AI writes the wording."),
         intro="TileIQ's AI writes a clear scope of works for your estimate from the rooms you've measured. Pick one of six styles, edit anything you like, then send.",
         hero="estimate",
         steps_h="Professional wording in seconds.",
         steps=[("room-total", "Measure and price", "Add the rooms as usual. TileIQ already knows the areas, tile sizes and tile types."),
                ("ai-styles", "Pick a style", "Professional, labour focused, materials, fixing method, subfloor prep or customer friendly."),
                ("ai-card", "Generate and edit", "Tap Generate, read it through and change anything before it goes to the customer.")],
         grid_h="Sound like the professional you are.",
         grid=[("Six styles", "From a short professional summary to a detailed fixing method, or plain English for homeowners."),
               ("Written from your job", "It uses the rooms, areas, tile sizes and tile type on the estimate, not a generic template."),
               ("Always editable", "Change any word before you send it. Nothing goes without you seeing it."),
               ("Short and to the point", "Two to four sentences, no bullet points and no prices: just the scope of works."),
               ("Customer friendly", "A version that explains the work in plain English for homeowners."),
               ("Part of the estimate", "The wording sits on the estimate the customer opens and accepts.")],
         extra_img=None,
         faq=[("Does the AI change my prices?", "No. It only writes the description. Prices come from your measurements and your rates."),
              ("Can I edit what it writes?", "Yes. Always. Nothing is sent until you send it."),
              ("What styles are there?", "Professional, Labour Focused, Materials, Fixing Method, Subfloor Prep and Customer Friendly."),
              ("Do I have to use it?", "No. You can write your own description or leave it out."),
              ("Does it work on iPhone and Android?", "Yes. TileIQ Pro is on the App Store and Google Play.")],
         cta=("Send estimates that read as well as they price.", "Try the live demo now. Unlimited estimates free for your first 14 days, no sign-up.")),
]

BADGES = ('<div class="lp-badges"><a class="gp" href="https://play.google.com/store/apps/details?id=com.tileiqpro.android" target="_blank" rel="noopener noreferrer" aria-label="Get TileIQ on Google Play"><img src="https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png" alt="Get it on Google Play"></a>'
          '<a class="as" href="https://apps.apple.com/gb/app/tileiq-pro/id6787447373" target="_blank" rel="noopener noreferrer" aria-label="Download TileIQ Pro on the App Store"><img src="https://developer.apple.com/assets/elements/badges/download-on-the-app-store.svg" alt="Download on the App Store"></a></div>')


def img(key, lazy=True, alt=None):
    src, w, h, a = IMG[key]
    return f'<img src="{src}" alt="{E(a if alt is None else alt)}"{" loading=\"lazy\"" if lazy else ""} width="{w}" height="{h}">'


def page(p):
    demo = f"/app/demo?try={p['slug']}"
    title = f"{p['title']} | TileIQ Pro"
    steps = "\n".join(
        f'          <article class="lp-step">{img(k, alt="")}<span class="lp-num">STEP {i}</span><h3>{E(t)}</h3><p>{E(d)}</p></article>'
        for i, (k, t, d) in enumerate(p["steps"], 1))
    grid = "\n".join(f"          <article><h3>{E(t)}</h3><p>{E(d)}</p></article>" for t, d in p["grid"])
    faq = "\n".join(f"          <details><summary>{E(q)}</summary><p>{E(a)}</p></details>" for q, a in p["faq"])
    extra = ""
    if p.get("extra_img"):
        extra = f'\n        <div class="lp-extra">{img(p["extra_img"])}</div>'
    n4 = " lp-steps-4" if len(p["steps"]) == 4 else ""
    return f"""<!doctype html>
<html lang="en-GB">
<head>
<!-- TileIQ analytics: Google tag G-274KES4P2G with Consent Mode v2 (see /analytics.js) -->
<script src="/analytics.js"></script>
  <meta charset="utf-8" />
  <link rel="icon" href="/favicon.ico" sizes="48x48" />
  <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover" />
  <title>{E(title)}</title>
  <meta name="description" content="{E(p['desc'])}" />
  <!-- Ad landing page (built by tools/build_feature_lps.py): kept out of search so it doesn't compete with the feature pages -->
  <meta name="robots" content="noindex" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="TileIQ" />
  <meta property="og:url" content="https://tile-iq.com/lp/{p['slug']}/" />
  <meta property="og:title" content="{E(title)}" />
  <meta property="og:description" content="{E(p['desc'])}" />
  <meta property="og:image" content="https://tile-iq.com/images/og-image.jpg" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/style.css" />
  <link rel="stylesheet" href="/lp/lp.css" />
  <link rel="stylesheet" href="/site.css" />
</head>
<body class="features-page lp-page">
  <header class="site-header contact-header">
    <div class="container nav">
      <a class="brand brand-image" href="/" aria-label="TileIQ Pro home"><img src="/images/tileiq-pro-logo.png" alt="TileIQ Pro"></a>
      <a class="btn btn-primary btn-small lp-header-cta" href="{demo}">Try the live demo</a>
    </div>
  </header>

  <main>
    <section class="features-hero">
      <div class="container lp-hero">
        <div>
          <span class="kicker">{E(p['kicker'])}</span>
          <h1>{E(p['h1'][0])}<br><span>{E(p['h1'][1])}</span></h1>
          <p>{E(p['intro'])}</p>
          <div class="lp-actions">
            <a class="btn btn-primary btn-large" href="{demo}">Try the live demo <span>→</span></a>
            <span class="lp-note">The real app with sample jobs, in your browser. No download, no sign-up.</span>
            {BADGES}
          </div>
        </div>
        <div class="lp-phone">{img(p['hero'], lazy=False)}</div>
      </div>
    </section>

    <section class="feature-category">
      <div class="container">
        <div class="feature-category-heading"><span class="category-num">01</span><div><span class="kicker">HOW IT WORKS</span><h2>{E(p['steps_h'])}</h2></div></div>
        <div class="lp-steps{n4}">
{steps}
        </div>
      </div>
    </section>

    <section class="feature-category">
      <div class="container">
        <div class="feature-category-heading"><span class="category-num">02</span><div><span class="kicker">WHAT YOU GET</span><h2>{E(p['grid_h'])}</h2></div></div>
        <div class="feature-detail-grid">
{grid}
        </div>{extra}
      </div>
    </section>

    <section class="feature-category">
      <div class="container">
        <div class="lp-try">
          <div>
            <span class="kicker">TRY TILEIQ FREE</span>
            <h2>Less paperwork. More tiling.</h2>
            <ul class="lp-ticks">
              <li>Unlimited estimates free for your first 14 days</li>
              <li>No sign-up needed to start</li>
              <li>On Android and iPhone</li>
            </ul>
            <small>After the 14 days, start a 30-day free trial through the App Store or Google Play.</small>
          </div>
          <a class="btn btn-primary btn-large" href="{demo}">Open the demo <span>→</span></a>
        </div>
      </div>
    </section>

    <section class="feature-category">
      <div class="container lp-more">
        <p><b>And that's just one part of it.</b> TileIQ also runs your estimates, diary, invoices, accounts, Google reviews and social posts, all in one app built for tilers.</p>
        <a href="/lp/full-app/">See everything TileIQ does →</a>
      </div>
    </section>

    <section class="feature-category">
      <div class="container">
        <div class="feature-category-heading"><span class="category-num">03</span><div><span class="kicker">FAQ</span><h2>Common questions.</h2></div></div>
        <div class="guide-faq">
{faq}
        </div>
      </div>
    </section>

    <section class="cta-section">
      <div class="container cta-card">
        <div><h2>{E(p['cta'][0])}</h2><p>{E(p['cta'][1])}</p></div>
        <a class="btn btn-dark" href="{demo}">Try the live demo →</a>
      </div>
    </section>
  </main>

  <footer class="lp-footer">
    <div class="container">
      <span>© TileIQ Pro · Built for tilers</span>
      <span><a href="/privacy">Privacy</a> · <a href="/contact">Contact</a> · <a href="tel:08002461951">0800 246 1951</a></span>
    </div>
  </footer>
  <a class="lp-sticky" href="{demo}">Try the live demo · no sign-up</a>
<script src="/mobile-menu.js"></script>
<script src="/site.js" defer></script>
</body>
</html>
"""


if __name__ == "__main__":
    for p in PAGES:
        d = os.path.join(ROOT, "lp", p["slug"])
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as f:
            f.write(page(p))
        print("wrote", f"lp/{p['slug']}/index.html")
