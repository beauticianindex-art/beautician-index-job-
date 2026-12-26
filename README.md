# beautician-index-job-

**BeauticianIndex Jobs** (`beauticianindex.in`) — A dedicated job portal connecting **beauty workers** (beauticians, hair stylists, bridal makeup artists, nail artists, spa therapists, receptionists, and academy trainers) with **parlours and salons seeking staff**.

## Features

- **Find Jobs:** Search and filter parlour/salon openings by role, city, job type, experience, and perks (`Accommodation`, `Food`, `Commission`), save jobs, apply online, or connect on WhatsApp.
- **Find Workers:** Browse beauty professional profiles filtered by specialization, city, and availability, save candidates, and send interview invites.
- **Job Vacancy Registration:** Dedicated 3-step registration form with live card preview, generated reference ID (`BIJ-YYYY-XXXX`), print receipt, pause/reopen/delete management, and CSV export.
- **Two-Way Paid Privacy Control:** Phone numbers, WhatsApp links, exact addresses, emails, and Google Maps links remain hidden unless **both** parties are Paid members (demo toggle included in the navbar).
- **Master Admin Control Panel:** Full unmasked view and editing controls for all jobs, workers, applications, interview invites, Paid/Free plans, Verified/Featured badges, approvals, site settings, CSV exports, and JSON backups.

## Run Locally (Windows, No Node/Python Required)

Double-click `start.bat`, or run in PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8080 -OpenBrowser
```

Then open `http://localhost:8080/`.

> **Note:** This version runs purely in the browser using `localStorage` for previewing. Sample listings use placeholder phone numbers (`+91 90000 00xxx`), and the Admin demo PIN defaults to `admin123` (changeable in **Admin → Site Settings**). Before public production launch, connect a backend database, real payment verification, and server-side authentication so hidden contact details are enforced server-side.
