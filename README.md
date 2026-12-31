

# HeyTap

### Book. Manage. Experience.

[Run the unified demo](#11-getting-started) for flights, trains, events and shared booking management. The other categories below are planned.

HeyTap is a unified booking and management platform designed to bring travel, transportation, entertainment, and accommodation services together in one convenient digital experience.

From booking flights and buses to discovering events, movies, trains, and hotels, HeyTap aims to simplify how people discover, book, and manage their experiences.

---

## 1. Project Overview

**HeyTap** is designed as a central platform where users can explore multiple services, complete bookings, and manage their reservations through a consistent and intuitive interface.

### Core Objectives

- Provide a unified booking experience.
- Simplify service discovery and reservation management.
- Deliver a consistent experience across all service categories.
- Maintain a clean, modern, and responsive interface.
- Prioritise usability, reliability, and data integrity.
- Build a modular architecture that supports future expansion.

## 2. Platform Modules

HeyTap covers the following service categories:

| Module | Description |
|---|---|
| Flights | Flight discovery and booking management |
| Buses | Bus search and reservation management |
| Trains | Train discovery and booking management |
| Transportation | Additional transportation services |
| Events | Event discovery and ticket booking |
| Movies | Movie discovery and ticket booking |
| Accommodation | Hotel and accommodation booking |
| My Bookings | Centralised booking history and management |
| User Profile | Personal information and account management |

Each module should follow a consistent design and interaction pattern while supporting its own service-specific requirements.

## 3. Technology Stack

The following technology stack is mandatory for this project.

### Frontend

- HTML5
- CSS3
- Vanilla JavaScript (ES6+)

**Restrictions:**
- No React, Next.js, Angular, Vue, or Svelte.
- No TypeScript.
- No jQuery.
- No Bootstrap or Tailwind CSS.
- No unapproved frontend frameworks or component libraries.

### Backend

- Python 3
- Flask

Use Flask Blueprints to organise backend modules and maintain separation of responsibilities.

**Restrictions:**
- No Django.
- No FastAPI.
- No Node.js backend.
- No unapproved backend frameworks.

### Data Storage

The approved storage approach uses Python's built-in data structures and JSON file persistence.

- Python dictionaries (`dict`)
- Python lists (`list`)
- JSON (`json`)
- Python standard-library file operations

**Restrictions:**
- No PostgreSQL.
- No MySQL.
- No MongoDB.
- No SQLite.
- No Redis.
- No Firebase or Supabase.
- No ORM or external database services.

> **Important:** JSON-based persistence is intended for a controlled prototype or single-instance environment. It is not a substitute for transactional database infrastructure in a production system handling concurrent reservations, payments, or inventory allocation.

### CSV Export

Use Python's standard-library `csv` module.

Supported export categories should include:

- User records
- Flight bookings
- Bus bookings
- Train bookings
- Event bookings
- Movie bookings
- Accommodation bookings
- Payment transaction records
- Booking history

All exports must use UTF-8 encoding, appropriate headers, correct CSV escaping, and filtered data where applicable.

Never include passwords, authentication secrets, or sensitive payment credentials in exports.

## 4. Brand Identity

HeyTap follows a modern, accessible, and globally oriented visual identity.

### Brand Colours

| Colour | HEX | Purpose |
|---|---|---|
| Royal Blue | `#1646A0` | Primary brand and actions |
| Signal Red | `#E31E36` | Promotional accents |
| Midnight Black | `#101828` | Headings and primary typography |
| Pure White | `#FFFFFF` | Main backgrounds |
| Warm Yellow | `#FFC928` | Highlights and special offers |
| Soft Ivory | `#FFF9F0` | Alternate backgrounds |
| Light Grey | `#F2F4F7` | Cards and surfaces |
| Muted Grey | `#667085` | Secondary text |

### Colour Distribution

- White and ivory: approximately 55%
- Blue: approximately 25%
- Black: approximately 10%
- Red: approximately 7%
- Yellow: approximately 3%

These proportions are visual guidance rather than strict implementation limits.

### Typography

**Primary font:** Plus Jakarta Sans

Used for:
- Brand identity
- Headings
- Navigation
- Buttons
- Card titles

**Secondary font:** Inter

Used for:
- Body content
- Forms
- Booking information
- Tables
- Transaction details
- Metadata

Do not introduce additional font families without approval.

## 5. Design Principles

HeyTap should maintain a consistent visual experience across every module.

### Design Direction

- White-first interface.
- Blue as the dominant interaction colour.
- Red for important emphasis and promotional elements.
- Yellow used sparingly.
- Clean layouts with clear visual hierarchy.
- Consistent spacing and component sizing.
- Subtle borders and shadows.
- Accessible colour contrast.
- Responsive layouts for desktop, tablet, and mobile.

### UI Restrictions

Avoid:

- Excessive gradients.
- Neon colour combinations.
- Heavy shadows.
- Unnecessary glassmorphism.
- Overcrowded layouts.
- Inconsistent typography.
- Unnecessary animations.
- Decorative elements that reduce usability.

Design inspiration may be drawn from Airbnb, Booking.com, Stripe, Apple, and Uber, but their interfaces must not be copied.

## 6. Architecture Guidelines

The application must follow a modular architecture.

### Frontend Responsibilities

- Render user interfaces.
- Handle navigation and interactions.
- Validate user inputs.
- Communicate with backend APIs.
- Display loading, success, and error states.
- Maintain reusable UI components.

### Backend Responsibilities

- Handle HTTP requests.
- Validate incoming data.
- Apply business rules.
- Manage JSON-based persistence.
- Process booking operations.
- Generate CSV exports.
- Return structured API responses.

### Data Integrity Requirements

- Generate unique identifiers for records.
- Validate all incoming data.
- Centralise storage operations.
- Use safe file-writing procedures.
- Implement atomic file replacement where possible.
- Protect file operations against concurrent access.
- Handle missing or corrupted JSON files.
- Maintain appropriate backups and recovery procedures.

## 7. Booking Workflow Principles

Every booking module must follow a clear workflow.

1. User selects a service.
2. User enters the required search information.
3. Available options are displayed only when supported by actual data.
4. User selects an option.
5. Booking details are reviewed.
6. User submits the booking.
7. Backend validates the request.
8. Booking data is persisted.
9. The system returns an accurate booking status.
10. User can view the booking under My Bookings.

### Critical Booking Rules

- Never fabricate availability.
- Never display a fake payment success.
- Never mark a booking as confirmed without a successful booking operation.
- Never generate misleading transaction references.
- Never silently discard booking data.
- Clearly distinguish pending, successful, failed, and cancelled states.

If a live provider integration is unavailable, clearly identify the workflow as a demonstration or simulated operation.

## 8. Project Structure

Use the following structure as the initial organisational reference:

```text
heytap/
│
├── frontend/
│   ├── index.html
│   ├── pages/
│   ├── components/
│   ├── css/
│   │   ├── main.css
│   │   ├── variables.css
│   │   └── responsive.css
│   ├── js/
│   │   ├── app.js
│   │   ├── api.js
│   │   ├── navigation.js
│   │   └── modules/
│   └── assets/
│
├── backend/
│   ├── app.py
│   ├── config.py
│   ├── routes/
│   ├── services/
│   ├── storage/
│   ├── utils/
│   └── data/
│
├── exports/
│
├── tests/
│
├── docs/
│   ├── DESIGN_SYSTEM.md
│   ├── TECHNICAL_ARCHITECTURE.md
│   └── DEVELOPMENT_RULES.md
│
├── requirements.txt
├── .gitignore
└── README.md
```

This is a reference structure. Any structural changes must preserve the approved technology stack and modular architecture.

## 9. Development Rules

All contributors and AI coding agents must follow these rules.

1. Inspect the existing project before making changes.
2. Follow the approved technology stack without exceptions.
3. Do not replace existing architecture without approval.
4. Do not introduce unnecessary dependencies.
5. Do not duplicate existing functionality.
6. Keep frontend, backend, and storage responsibilities separate.
7. Use reusable and maintainable code.
8. Validate user input on the backend.
9. Handle errors explicitly.
10. Maintain responsive design.
11. Preserve existing working functionality.
12. Test affected modules after implementation.
13. Document significant architectural changes.
14. Never claim that an unimplemented feature is complete.

### Change Management

Before introducing a new framework, database, external service, payment provider, or major architectural change, obtain explicit approval.

## 10. Security and Privacy

- Never store plain-text passwords.
- Never expose authentication secrets.
- Validate and sanitise user inputs.
- Prevent unsafe file paths and file access.
- Avoid exposing internal errors to users.
- Keep sensitive information out of logs and exports.
- Use secure session and authentication handling.
- Do not claim production-grade payment security without implementing and validating the required infrastructure.

## 11. Getting Started

Run the unified demo from the **HeyTap repository root**. It uses Python 3.11+, Flask and the Python standard library. The flight scheduler needs an IANA timezone database. See the [flight setup notes](flight-booking-system/README.md) for Windows configuration.

For a fresh checkout, run these PowerShell commands once.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Start the single local server.

```powershell
.\.venv\Scripts\python.exe -m backend.app
```

With an existing flight environment, the equivalent command from the repository root is `.\flight-booking-system\.venv\Scripts\python.exe -m backend.app`. On macOS or Linux, activate your environment and use `python -m backend.app`.

- [Home](http://127.0.0.1:5050/) opens the customer homepage. Search for a city, train or event. Suggestions include available economy flights, tomorrow's trains and upcoming events. Select a featured card to open that route or listing.
- [Flights](http://127.0.0.1:5050/#search) opens the flight search form. Try Delhi to Mumbai tomorrow, or use the fare calendar.
- [Trains](http://127.0.0.1:5050/#trains) lists the original seven routes from New Delhi and any services published in the admin dashboard. Choose an available class for one to six passengers.
- [Events](http://127.0.0.1:5050/#events) supports numbered seats and general admission passes.
- [My bookings](http://127.0.0.1:5050/#bookings) shows all three services. Open a flight itinerary to print it or cancel a leg. Cancel pending train and event requests from the list.
- [Admin](http://127.0.0.1:5050/pages/admin/dashboard.html) uses the existing flight administrator. On a new installation the first local visitor can create that account. The overview shows booking counts across all services and the total value of confirmed demo bookings. Each flight leg counts as one reservation.

### Contact and booking help

The homepage includes a Contact us panel, booking FAQs and a footer with help, privacy information and booking terms. Phone, email, support hours and office address are labeled examples by default. Example phone and email details cannot be used to call or send mail.

**Message support** saves a request in the local JSON store and displays a reference. Use fictional details and leave out sensitive information. This demo does not send emails.

### Admin workspace

- [Support](http://127.0.0.1:5050/pages/admin/dashboard.html?view=support) lets an administrator search, resolve and reopen local requests. Choose **Edit contact details** to publish a phone number, email, hours and office address. Blank fields revert to the labeled examples. Reload the customer page to see the changes.

- [Reservations](http://127.0.0.1:5050/pages/admin/dashboard.html?view=reservations) lets you search by name, route or reference and filter by service, status and travel or event date. Export CSV includes every matching row across pages. Open **View** to review status history, confirm a pending booking or cancel with a reason.
- [Flights](http://127.0.0.1:5050/pages/admin/dashboard.html?view=flights) retains the flight dashboard, schedules, bookings, airports, airlines and audit log.
- [Train dashboard](http://127.0.0.1:5050/pages/admin/trains/dashboard.html) shows departures and class availability by date. Use **Train tools** to open [Schedules](http://127.0.0.1:5050/pages/admin/trains/schedules.html), [Train bookings](http://127.0.0.1:5050/pages/admin/trains/bookings.html), [Stations](http://127.0.0.1:5050/pages/admin/trains/stations.html) and the [Train audit log](http://127.0.0.1:5050/pages/admin/trains/audit.html). New trains start from New Delhi with one travel class. Edit existing class fares and capacities in Schedules.
- [Event dashboard](http://127.0.0.1:5050/pages/admin/events/dashboard.html) shows upcoming events and registrations. Use **Event tools** to open [Event listings](http://127.0.0.1:5050/pages/admin/events/events.html), [Registrations](http://127.0.0.1:5050/pages/admin/events/bookings.html), [Venues](http://127.0.0.1:5050/pages/admin/events/venues.html) and the [Event audit log](http://127.0.0.1:5050/pages/admin/events/audit.html). Publish general admission events or use a 96-seat map. Open an event title to view occupancy.

Both directories link to the listings at each location. Pause sales to remove a listing from customer searches while retaining existing bookings. Resume sales when ready. Active train bookings lock schedule changes and set a minimum capacity. An event with registrations keeps its original name, date and venue. New prices only apply to future purchases.

The old `/#manage` bookmark opens Reservations. Customer and admin pages share the same reservation records. Pending and confirmed reservations hold inventory. Cancellations release it.

Use fictional data. The demo issues simulated flight confirmations. Train and event requests start as pending until reviewed or cancelled. No live provider or payment service is connected.

### Accounts and storage

Sign in before booking to access the same reservations from other browsers. Guest bookings stay with the browser cookie and reappear after customer sign-out. Administrator access is separate from customer sign-in.

The root factory mounts the flight app and the blueprints in `backend/routes/`. The integrated pages share the flight shell and design tokens with the service modules under `frontend/js/`. Keep the original module directories in place.

The flight store, administrator and signing key remain under `flight-booking-system/backend/storage/`. The shared app reads the train timetable and seeds its event catalogue from the existing project files. Customer accounts, new train and event reservations, and published events use ignored JSON files under `backend/storage/data/` and `backend/storage/backups/`. Old standalone train and event demo records stay separate because their shared demo IDs cannot establish ownership. The standalone launchers are for local module development.

Run the integration tests with `python -m unittest discover -s tests -v` from the repository root. They use temporary stores.

## 12. Quality Assurance

Every completed feature must be checked for:

- Functional correctness.
- Input validation.
- Backend response handling.
- Data persistence.
- Error handling.
- Responsive behaviour.
- Accessibility.
- Cross-browser usability.
- Regression issues.

A feature is not complete simply because its interface looks correct. Its underlying behaviour must also work as documented.

## 13. Current Project Scope

The initial project scope is to establish a unified platform foundation with:

- Consistent brand identity.
- Responsive frontend.
- Modular Flask backend.
- JSON-based prototype persistence.
- Service-specific booking workflows.
- Centralised booking management.
- CSV export functionality.
- Clear validation and error handling.

Live transport inventory, accommodation availability, event ticket inventory, movie ticket inventory, and payment processing require appropriate provider integrations and explicit approval. They must not be represented as operational integrations until verified.

## 14. Project Governance

The master engineering and design rules are defined in:

- `HEYTAP_MASTER_SKILL.md` — Main project rules and AI development instructions.
- `DESIGN_SYSTEM.md` — Brand identity, colours, typography, and UI guidelines.
- `TECHNICAL_ARCHITECTURE.md` — Application architecture and storage design.
- `DEVELOPMENT_RULES.md` — Coding standards, implementation workflow, and quality requirements.

All project documentation must remain consistent with these governing documents.

---

## Project Identity

**Product:** HeyTap

**Tagline:** Book. Manage. Experience.

**Category:** Unified Booking and Management Platform

**Vision:** Bring travel, transportation, entertainment, and accommodation booking into one simple, reliable, and consistent digital experience.

**Core Principle:**

> One platform. Multiple experiences. Simpler bookings.

---

*HeyTap — Book. Manage. Experience.*

