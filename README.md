# Web Development Assignment — Interactive Web Systems

Four small applications built with **HTML5, CSS3 and JavaScript only** — no frameworks,
no build step, no backend. Everything runs from static files and can be hosted on
GitHub Pages.

| # | Project | What it does |
|---|---------|--------------|
| 01 | [Student Result Processing](Student_Result_ATM_Inventory/Student_Result_System/student-result.html) | Records names and scores, calculates grades and pass/fail, shows a class summary and the highest score |
| 02 | [ATM Simulation](Student_Result_ATM_Inventory/ATM_Simulation_System/atm.html) | PIN login, balance check, withdrawal, deposit and exit with a transaction history |
| 03 | [Inventory Management](Student_Result_ATM_Inventory/Inventory_Management_System/inventory.html) | Add, view, search, edit and delete products, with live counts and stock value |
| 04 | [Movie Search](Movie_Search_Application/index.html) | Searches OMDb by title and shows poster, year, rating and plot, with saved favourites |

## Running it

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

The movie app makes network requests, so it works best when served over HTTP rather
than opened as a `file://` URL.

### Movie Search setup

A free OMDb key is already filled in at `Movie_Search_Application/movie-config.js`,
so the app works straight away (free keys allow 1,000 requests a day).

To use your own key, get one at <https://www.omdbapi.com/apikey.aspx> (it is emailed
to you), then either:

- replace the key in `Movie_Search_Application/movie-config.js`, or
- empty that file and paste the key when the app asks — it is remembered in the
  browser.

## Project structure

```
.
├── index.html                      Landing page for the assignment
├── css/style.css                   Landing page styles
├── js/script.js                    Landing page behaviour
├── assets/                         Favicon
├── Student_Result_ATM_Inventory/   Assignment 1 — the three systems
│   ├── Student_Result_System/
│   │   ├── student-result.html
│   │   ├── student-result.css
│   │   └── student-result-script.js
│   ├── ATM_Simulation_System/
│   │   ├── atm.html
│   │   ├── atm-style.css
│   │   └── atm-script.js
│   └── Inventory_Management_System/
│       ├── inventory.html
│       ├── inventory.css
│       └── inventory.js
└── Movie_Search_Application/       Assignment 2 — movie search
    ├── index.html
    ├── movie.css
    ├── movie-config.js
    └── movie-script.js
```

Each project has its own HTML, CSS and JS so it can be opened, marked and reused on
its own.

## How the requirements are met

### 1. Student Result Processing System
- Accepts a student name and score (validated to 0–100).
- Calculates a grade: A (70+), B (60+), C (50+), D (45+), E (40+) and F below the pass mark.
- Determines PASS/FAIL against a configurable pass mark (default 40).
- Displays a summary: class size, average score, number passed and failed.
- Finds and highlights the highest score (with ties handled).
- Results persist in `localStorage`; supports edit, delete, clear and JSON export.

### 2. ATM Simulation System
- PIN-protected login (demo PIN `1234`, three attempts).
- **Check balance**, **withdraw** (multiples of ₦100, insufficient-funds and daily-limit checks),
  **deposit** (minimum ₦100) and **exit**.
- Running transaction history, saved along with the balance.
- Automatic session timeout.

### 3. Inventory Management System
- **Add products** with name, category, price and quantity.
- **View products** in a sortable-looking table with price, quantity and stock value.
- **Search products** by name (or category) as you type.
- **Count products** — live product count, total units, total stock value and low-stock count.
- Extras: edit, delete, category filter and JSON export.

### 4. Movie Search Application
- **Search by movie title** against the OMDb API.
- Displays **poster, title, release year, rating and plot** (plus runtime, genre, director and cast).
- **Loading animation** while the request is in flight.
- A clear **"Movie not found"** state for empty results and invalid titles.
- **Save favourite movies**, persisted in `localStorage`.

Concepts demonstrated: Fetch API, async/await, JSON, DOM manipulation, Promises and
localStorage.

## Accessibility and quality notes

- Every form field has a label; icon-only buttons have `aria-label`s.
- Status messages use `role="status"` / `aria-live` so screen readers announce them.
- `prefers-reduced-motion` disables animations.
- All user-supplied text is escaped before it is inserted into the DOM.
