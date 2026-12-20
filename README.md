# PawCare: Vet Clinic Booking & Vaccination Reminder System

![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=white) ![n8n](https://img.shields.io/badge/n8n-EA4B71?style=flat-square&logo=n8n&logoColor=white) ![Airtable](https://img.shields.io/badge/Airtable-18BFFF?style=flat-square&logo=airtable&logoColor=white) ![Google Gemini](https://img.shields.io/badge/Google_Gemini-4285F4?style=flat-square&logo=googlegemini&logoColor=white) ![WhatsApp](https://img.shields.io/badge/WhatsApp-25D366?style=flat-square&logo=whatsapp&logoColor=white) ![Gmail](https://img.shields.io/badge/Gmail-EA4335?style=flat-square&logo=gmail&logoColor=white) [![tests](https://github.com/aisha-imam/pawcare-clinic-automation/actions/workflows/tests.yml/badge.svg)](https://github.com/aisha-imam/pawcare-clinic-automation/actions/workflows/tests.yml) ![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=flat-square) ![Status: portfolio demo](https://img.shields.io/badge/status-portfolio_demo-6E7781?style=flat-square)

**A vibe-coded clinic web app connected to two n8n workflows. Owners book online, the clinic never double-books, and every pet due for a vaccine gets a personal reminder by email and WhatsApp, automatically, every morning.**

Designed by a Doctor of Veterinary Medicine who has managed a clinic front desk.

![PawCare dashboard](screenshots/dashboard.png)

## Architecture

```mermaid
flowchart LR
  A[PawCare web app] -->|POST booking| B(n8n Webhook)
  B --> C{Valid?}
  C -->|no| X[400 to app]
  C -->|yes| D[(Airtable: day's bookings)]
  D --> E{Slot free?}
  E -->|no| Y[409 + next free slot]
  E -->|yes| F[(Save visit)] --> G[Gmail confirmation] --> H[200 to app]
  S([Daily 8am]) --> V[(Vaccines due)] --> W[Gemini writes email] --> M[Gmail] --> P[WhatsApp template] --> L[(Log reminder)]
  S --> N[(Yesterday's no-shows)] --> O[Rebooking email]
  S --> Q[(Yesterday's vaccinations)] --> Z[(Next due dates)]
```

**Live demo:** *(add the link to the hosted app here)*. Demo mode runs fully in the browser with sample patients.

## The problem

Small vet clinics lose income and put pets at risk in three quiet ways:

- **Missed boosters.** Nobody has time to check who is due, so reminders go out late or never.
- **Double bookings and phone tag.** Appointments are taken by phone and written in a book.
- **No-shows** are never followed up, so the visit is lost for good.

## The solution

| Part | What it does |
| --- | --- |
| **Web app** (`app/index.html`) | Front-desk dashboard: today's visits, vaccines due and overdue, online booking with live slot checking, patient list, reminders log. Mobile-friendly, no build step. |
| **n8n 1: Booking API** | Receives bookings from the app, validates them, checks the slot in Airtable, saves the visit, emails a confirmation and replies to the app (`200` booked, `409` taken with next free time, `400` invalid). |
| **n8n 2: Daily Reminders & Follow-ups** | Every day at 8am: AI-written reminder emails and WhatsApp template messages for vaccines due within 7 days or overdue, rebooking emails for yesterday's no-shows, and next due dates for yesterday's vaccinations. |

![Booking with slot check](screenshots/booking.png)

## How it works

```
Web app ──POST──▶ n8n Webhook ─▶ Validate ─▶ Airtable: that day's bookings ─▶ Slot free?
                                                       ├─ yes ─▶ Save visit ─▶ Gmail confirmation ─▶ 200 to app
                                                       └─ no  ─▶ 409 + next free slot to app

Every day 8am ─▶ Config ─┬▶ Vaccines due ─▶ Gemini writes email ─▶ Gmail ─▶ WhatsApp template ─▶ Log in Airtable
                         ├▶ Yesterday's no-shows ─▶ Rebooking email ─▶ Mark followed up
                         └▶ Yesterday's vaccinations ─▶ Next due date (per vaccine interval) ─▶ New Vaccinations row
```

## Design decisions

- **Nothing fails silently.** If Gemini is down, a safe template email goes out instead, and the record notes it. Rows with no email or phone are skipped, not crashed on.
- **WhatsApp done properly.** Clinic-initiated WhatsApp messages must use a template approved by Meta, so WhatsApp sends the approved `vaccine_reminder` template and the AI-personalised text goes by email.
- **The vet stays in charge.** Booster intervals live in one `Config` node as editable defaults. Unknown vaccines are never auto-scheduled.
- **Same contract in demo and live.** The app expects the same JSON from its in-browser demo and from n8n, so switching to live is just pasting a webhook URL.
- **Nigerian phone numbers** (`0803…`) are converted to international format (`234803…`) for WhatsApp.

## Tools

n8n · Airtable · Google Gemini API · Gmail · WhatsApp Business Cloud API · HTML/CSS/JavaScript

## Airtable structure (base: `PawCare Clinic`)

| Table | Fields |
| --- | --- |
| Owners | Owner Name, Email, WhatsApp |
| Pets | Pet Name, Species, Breed, Owner (link) |
| Vaccinations | Pet (link), Vaccine, Due Date, Last Reminded, Reminder Note, plus lookups: Pet Name, Species, Owner Name, Owner Email, Owner WhatsApp |
| Appointments | Booking ID, Owner Name, Owner Email, Owner Phone, Pet Name, Pet (link, set by front desk), Species, Service, Date, Time, Status (Booked / Completed / No-show / Cancelled), Source, Vaccines Given (multi-select), Follow-up Sent, Next Due Set |

Sample data for every table is in [`sample-data/`](sample-data/).

## Run it yourself

1. Create the Airtable base above and import the CSVs.
2. Import both files from `workflow/` into n8n.
3. Add credentials: Airtable token, Gmail, Header Auth for Gemini (`x-goog-api-key`), WhatsApp Business Cloud.
4. Replace `appREPLACE_BASE_ID`, the WhatsApp phone number ID and the booking link in **Config**.
5. Create and get approval for a WhatsApp template named `vaccine_reminder` with 4 body variables: owner first name, pet name, vaccine, due date.
6. Host `app/index.html` anywhere (Netlify, GitHub Pages), open it, and paste the Booking API's production webhook URL into the Book tab.

No API keys or credentials are stored in this repo. All people and pets in the sample data are fictional.

## Testing & monitoring

Every workflow's logic is covered by automated tests that run on each push ([GitHub Actions](../../actions)). They run the real Code-node JavaScript from the workflow file against realistic and broken inputs, with no n8n instance or API keys needed.

```bash
npm test
```

What the tests check:

- A complete booking passes validation.
- Bad email, a past date and an out-of-hours time are all rejected.
- A taken slot is refused and the next free slot is offered.
- A free slot gets a booking ID and a confirmation message.
- Reminders skip owners with no contact details and format WhatsApp numbers.
- If the AI fails, the clinic\.
- Next doses are scheduled and unknown vaccines are skipped.
- Every workflow file is structurally sound: all connections point to real steps, no step is left unconnected, every Code node compiles and no real credentials are committed.

**When something fails in production:** `workflow/error-alerts.json` is a shared error workflow. Set it as the *Error Workflow* in each workflow's settings and the owner gets an email within seconds naming the workflow, the failed step and the error, with a link to retry the run. Nothing fails silently.

## Repository structure

```
.gitignore
LICENSE
app/index.html
sample-data/appointments.csv
sample-data/owners.csv
sample-data/pets.csv
sample-data/vaccinations.csv
screenshots/booking.png
screenshots/dashboard.png
screenshots/mobile-vaccines.png
workflow/pawcare-booking-api.json
workflow/pawcare-daily-reminders.json
```

## Security & privacy

- No API keys, tokens or passwords are stored here. All credentials live in n8n's encrypted credential store.
- Every placeholder to replace is marked `REPLACE` in the workflow JSON.
- AI output is validated in code before it is saved or sent. Failures go to a human instead of failing silently.
- All people, businesses and figures in samples and screenshots are fictional.

## Work with me

Need something like this for your business? I build custom n8n, Make and Zapier automations. Find me on **Upwork: Aisha I., AI Automation Specialist**.

## License

[MIT](LICENSE) © Aisha Imam
