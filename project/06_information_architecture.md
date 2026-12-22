# 06 — Information Architecture

The product has two applications sharing the same data:

- **Mobile app** for site owners and collectors. One app, two separate areas (A-01).
- **Web dashboard** for government users.

Screen codes are defined in [07](07_screen_inventory.md).

## 1. Overall structure

```mermaid
flowchart TD
    P[OILFLOW AI] --> MOB[Mobile app]
    P --> WEB[Web dashboard]
    MOB --> S[Shared: access,<br/>notifications, settings]
    MOB --> SO[Site owner area]
    MOB --> CO[Collector area]
    WEB --> OP[Operations]
    WEB --> RE[Records and reports]
    WEB --> MA[Management]
```

## 2. Mobile sitemap

```text
Mobile app
├── Access
│   ├── M-01 Splash
│   ├── M-02 Language
│   ├── M-03 Phone number
│   ├── M-04 Code
│   └── M-07 Help
│
├── Site owner area
│   ├── G-01 Site registration (first use only)
│   ├── [Tab] Home ............... G-02
│   │   ├── G-03 New or edit request
│   │   ├── G-04 Request details
│   │   ├── G-07 Activity and level
│   │   └── G-09 Suggested pickup
│   ├── [Tab] History ............ G-05
│   │   └── G-06 Receipt
│   ├── [Tab] My site ............ G-08
│   └── [Header] M-05 Notifications, M-06 Settings
│
└── Collector area
    ├── [Tab] Today .............. C-01 (list and map)
    │   ├── C-02 Stop details
    │   │   ├── C-03 Record collection
    │   │   └── C-04 Not collected
    │   ├── C-06 Route summary
    │   └── C-08 Report a problem
    ├── [Tab] My load ............ C-05
    ├── [Tab] My routes .......... C-07
    └── [Header] C-09 Unsent records, M-05 Notifications, M-06 Settings
```

## 3. Web sitemap

```text
Web dashboard
├── Access
│   ├── W-01 Sign in
│   └── W-02 Reset password
│
├── Overview ..................... W-03
├── Map .......................... W-04
│
├── Operations
│   ├── W-07 Forecast
│   ├── W-08 Route planning
│   │   └── W-09 Route details
│   ├── W-10 Requests
│   └── W-17 Alerts
│
├── Records
│   ├── W-05 Collections
│   │   └── W-06 Collection details
│   ├── W-11 Sites
│   │   └── W-12 Site details
│   └── W-18 Reports
│
├── Management
│   ├── W-13 Collectors
│   │   └── W-14 Collector details
│   ├── W-15 Vehicles
│   ├── W-16 Facilities
│   ├── W-19 Users and access
│   ├── W-20 Settings
│   └── W-21 Activity history
│
└── [User menu] W-22 My account
```

## 4. Navigation hierarchy

| Level | Mobile | Web |
|---|---|---|
| 1 | Bottom tabs, three per role | Side menu, grouped by Operations, Records, Management |
| 2 | Screens opened from a tab | Lists and work pages |
| 3 | Detail and recording screens | Detail pages with a breadcrumb |

**Rules**
- Any mobile task is at most three levels deep.
- During an active route, the collector's app opens on the next stop.
- Requests are found under Home, not in their own tab, because a site has at most one open request per waste type.
- Web filters are kept in the page address, so a view can be shared or reopened. Addresses never contain personal data.
- Going back never loses a filter or a map position.

## 5. Global elements

| Element | Where | Purpose |
|---|---|---|
| Notifications with unread count | Mobile header | Opens M-05 |
| Connection and unsent status | Collector header; site owner when offline | Opens C-09 for collectors |
| Alerts with open count | Web header | Opens W-17 |
| Area, period and waste type filter | W-03, W-04, W-05, W-07, W-18 | Same choice kept across these pages. Waste types are shown side by side, never added together |
| Search | W-05, W-10, W-11, W-13 | Searches the current list. There is no global search in the MVP |
| Language | M-06, W-01, W-22 | Arabic or French |
| Simulated data label | Everywhere in demo mode | NFR-16 |

## 6. Navigation by role

● full · ○ read only · — hidden

| Section | Supervisor | Decision-maker | Administrator |
|---|---|---|---|
| Overview, Map | ● | ● | ● |
| Forecast | ● | ○ | ○ |
| Route planning | ● | ○ | ● |
| Requests | ● | ○ | ○ |
| Alerts | ● | ○ | ● |
| Collections | ● | ○ | ● |
| Sites | ● | ○ | ● |
| Reports | ● | ● | ● |
| Collectors, Vehicles, Facilities | ○ | — | ● |
| Users, Settings, Activity history | — | — | ● |

Decision-makers reach a collector's results through W-18, and W-14 opens read only from there. A person with several duties can be given the administrator role. Site owners and collectors never access the web dashboard.

## 7. Relationships between screens

```mermaid
flowchart LR
    W03[W-03 Overview] --> W05[W-05 Collections]
    W03 --> W10[W-10 Requests]
    W03 --> W07[W-07 Forecast]
    W03 --> W17[W-17 Alerts]
    W04[W-04 Map] --> W12[W-12 Site]
    W04 --> W09[W-09 Route]
    W05 --> W06[W-06 Collection]
    W06 --> W12
    W06 --> W14[W-14 Collector]
    W06 --> W09
    W07 --> W08[W-08 Planning]
    W07 --> W12
    W08 --> W09
    W10 --> W12
    W10 --> W08
    W17 --> W06
    W17 --> W09
    W17 --> W12
    W18[W-18 Reports] --> W05
    W18 --> W14
```

A site page, a collector page and a route page are the three hubs. Any reference to a site, collector or route elsewhere links to them.

### What one user's action changes for others

| Action | Seen by the actor | Seen by others |
|---|---|---|
| Owner sends a request | G-04 | W-10, W-03 |
| Supervisor publishes | W-09 | C-01, G-04 |
| Collector marks "on the way" | C-02 | G-04, W-09 |
| Collector records a collection | C-03 | G-06, W-05, W-06 |
| Owner disputes | G-06 | W-17, W-06 |
| Collector records quality checks | C-03 | W-06, W-09, W-17 if "Likely mixed" |
| Collector drops off | C-05 | W-06, W-17 if different |

## 8. Labels

Proposed French and Arabic labels, **to be checked by native speakers who know the trade**.

| English | French | Arabic |
|---|---|---|
| Request a collection | Demander une collecte | طلب جمع |
| My site | Mon atelier | ورشتي |
| History | Historique | السجل |
| Today | Aujourd'hui | اليوم |
| My load | Mon chargement | حمولتي |
| Route | Tournée | مسار |
| Collection | Collecte | عملية جمع |
| Forecast | Prévision | توقعات |
| Used oil | Huile usagée | زيت مستعمل |
| Oily water | Eau huileuse | مياه زيتية |
| Quality estimate | Estimation de la qualité | تقدير الجودة |

"Site" is a word for these documents. In the interface, owners should read "My workshop" (Mon atelier).

## 9. Future sections

| Section | Feature |
|---|---|
| Facility dashboard, with loads and laboratory results | FF-01, FF-02 |
| Assistant, as a panel on the web dashboard | FF-03 |
| Site switcher in the mobile header | FF-05 |
