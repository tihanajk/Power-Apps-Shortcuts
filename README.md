# 🔥 Power Apps Shortcuts

## Supercharge your Power Apps experience with custom keyboard shortcuts!

Power Apps Shortcuts is a productivity booster that helps you streamline common tasks with just a few keystrokes. No more endless clicking — configure your shortcuts once and get things done faster.

### ⚙️ How to Use

Start by setting up which keyboard shortcuts trigger which actions. Here's an example configuration to get you started:
| Shortcut | Action Description |
| ------------- | -------------------------------------------------------------- |
| `Alt+Shift+F` | Open Advanced Find |
| `Alt+Shift+G` | Enable God Mode |
| `Alt+Shift+R` | List Security Roles |
| `Alt+Shift+L` | Locate Field on Form |
| `Alt+Shift+O` | Open Entity List |
| `Alt+Shift+U` | Open Record |
| `Alt+Shift+M` | Quick Field Update |
| `Alt+Shift+C` | Toggle Ribbon Debug |
| `Alt+Shift+P` | View Option Sets (including multiselect & boolean) |
| `Alt+Shift+X` | Execute Retrieve with FetchXML |
| `Alt+Shift+I` | Display All Fields |
| `Alt+Shift+D` | List Field Dependencies (Flows, Plugins, Workflows, BRs, BPFs, Actions, Env Variables, Web Resources) |
| `Alt+Shift+H` | Copy Record GUID to Clipboard |
| `Alt+Shift+A` | Add Web Resource to a Solution |
| `Alt+Shift+S` | List Plugin Steps |
| `Alt+Shift+E` | List Script Events on the Form |
| `Alt+Shift+B` | Disable Form Event Handlers (all, OnLoad, OnSave, OnChange or business rules) |
| `Alt+Shift+V` | List Environment Variables (view, edit & create values) |
| `Alt+Shift+T` | List Form Layout (tabs, sections & controls) |
| `Alt+Shift+Y` | Display Audit History for the Record |
| `Alt+Shift+W` | Show Unsaved (Dirty) Fields |
| `Alt+Shift+K` | Open Maker Portal for the Current Environment |
| `Alt+Shift+N` | Open Power Platform Admin Center for the Current Environment |
| `Alt+Shift+J` | Show Environment & Form Info |
| `Alt+Shift+Q` | Open Solution in Power Apps |

---

### Popup Launcher

Don't want to memorize shortcuts? Click the extension icon to open the popup, where every action is grouped and searchable — just type to filter and press <kbd>Enter</kbd> to run.

Hover an action and click ☆ to pin it to a **★ Favorites** group at the top of the popup. Your most recently used actions also appear in a **Recent** group.

![Popup launcher](img/screenshots/popup.png)

The popup also has a **"Show results in a modal on the current tab"** toggle:

- **Off (default):** views like Environment Variables, Dependencies, and Audit History open in a new browser tab.
- **On:** the same views open in an in-page modal overlay on the current tab. Close it with the ✕ button, by clicking the backdrop, or by pressing <kbd>Esc</kbd>.

Your choice is remembered across sessions.

---

### What Each Command Does

- **Open Advanced Find** — Opens the classic Advanced Find search window for the current environment.
- **Enable God Mode** — Unlocks the current form: makes hidden fields visible, read-only fields editable, and optional fields non-mandatory.
- **List Security Roles** — Lists the security roles in the environment (with first/last user context) so you can review who has what access.
- **Table Access by User and Role** — Choose a user to inspect table privileges and access levels from each directly assigned or team-assigned security role. Select a role name to open it in the Power Platform admin center. The all-role summary shows the highest standard scope for each privilege; record filters and unknown scopes are shown separately. Business unit scopes from different assignments can cover different units, and removing one role may not remove access provided by another. Search by table, role or team and export results to Excel. These are role privileges, not an effective access check for individual records; ownership, sharing, team membership and other restrictions can affect actual access. Launch it from the popup or assign a keyboard shortcut in the browser's extension shortcuts page.
- **Locate Field on Form** — Highlights and scrolls to a chosen field on the current form so you can find it quickly.
- **Open Entity List** — Prompts for an entity (table) logical name and opens its list view in a new tab.
- **Open Record** — Prompts for an entity name and record GUID, then opens that specific record in a new tab.
- **Quick Field Update** — Lets you set or clear a field value on the current record directly, without opening the full editor.
- **Touch a Field** — Re-saves a field with its current value (no data change) to trigger plugins, workflows, or flows registered on the record's update.
- **Toggle Ribbon Debug** — Opens a dashboard showing whether command-bar (ribbon) debugging is On or Off, with a switch to flip it. Applying adds or removes `&ribbondebug=true` from the URL and reloads.
- **Inspect Ribbon Buttons** — Lists every ribbon (command bar) button for the current table and, for each one, the JavaScript function it calls, a link to open that web resource code, and its visibility logic (enable and display rules). Reads the classic ribbon definitions via `RetrieveEntityRibbon`.
- **Open Business Rule Code** — While a business rule designer is open, shows the definition behind it (the `workflows` record's `clientdata` JSON, or the `xaml`) in the syntax-highlighted viewer with find-in-file search.
- **View Option Sets** — Displays the option set values (including multiselect and boolean fields) available on the current form.

  ![Option sets](img/screenshots/optionsets.png)

- **Execute Retrieve with FetchXML** — Runs a FetchXML query against the environment and shows the returned records.
- **Display All Fields** — Lists every field on the current record along with its values, including those not shown on the form. Each field is tagged with symbols (hover for a tooltip): 🟢 on form, 🔑 alternate key, ©️ calculated, ®️ rollup, and 🌀 Power Fx (pfx). Clicking ©️ or ®️ opens the field's native formula editor; clicking 🌀 shows its Power Fx formula. Results can be exported to Excel.
- **List Field Dependencies** — Shows components that reference the keyword (e.g. a field logical name): Flows, Plugins, Workflows, Business Rules, BPFs, Actions, and Environment Variables. Each result shows its primary entity, sync/async mode, trigger operations, trigger fields, scope (e.g. business rule level), and status, with sortable columns. Cloud flow results include the trigger type and trigger details. You can also opt in to scan unmanaged JavaScript/HTML **web resource files** (a longer-running operation, with an optional name filter to narrow the scan); matching web resources open in an in-app code viewer with syntax highlighting and the keyword highlighted, match-to-match navigation (Enter / Shift+Enter), and a button to download the file. Results show the search execution time and can be filtered by type, active state, and text.

  ![Field dependencies](img/screenshots/dependencies.png)

  ![Dependency check options](img/screenshots/dependencies-view.png)

  ![Web resource code viewer](img/screenshots/webresource-viewer.png)

- **Copy Record GUID to Clipboard** — Copies the current record's GUID to your clipboard (reads it from the URL or the form).
- **Show Environment & Form Info** — Shows context details for the current page: app, environment, org, and user, plus the current form and record information, including business process, process instance, active stage, and their IDs.
- **Add Web Resource to a Solution** — Adds a web resource to a chosen solution.
- **Open Solution in Power Apps** — Prompts for a solution and opens it in the maker portal.
- **List Plugin Steps** — Lists the registered plugin steps for a chosen plugin assembly, service endpoint, or webhook. Select **List all assemblies, service endpoints and webhooks** to show all of them at once. The picker and the all option can be filtered by managed or unmanaged, and service endpoints show their URL, contract, and message format alongside each step. Each step has a **turn on / turn off** button to enable or disable it (after a confirmation), and results can be exported to Excel.
- **List Script Events on the Form** — Lists the JavaScript event handlers (OnLoad, OnChange, OnSave, etc.) wired up on the current form. Script libraries open in an in-app, resizable, syntax-highlighted code viewer (with a download button) instead of a new tab.
- **Disable Form Event Handlers** — Opens a dashboard with a status pill (Enabled/Disabled) and toggle for each handler type — all handlers, OnLoad, OnSave, OnChange, and business rules — so you can see what's currently suppressed and switch it. Applying sets the `flags=DisableFormHandlers` URL flag accordingly and reloads; turning everything back on removes the flag.
- **List Environment Variables** — Lists all environment variables and lets you view and edit their current and default values, or create a new environment variable (name, type, default and current value). Creating a variable lets you choose the solution and publisher prefix.
- **List Form Layout** — Displays the current form's tabs, sections, controls, header fields, and business process flow fields,
  along with the active process and stage. Results can be exported to Excel.
- **Display Audit History for the Record** — Shows the audit history (changes over time) for the current record.

  ![Audit history](img/screenshots/audit.png)

- **Show Unsaved (Dirty) Fields** — Lists the fields on the current form that have unsaved changes.
- **Toggle Logical Names** — Shows each field's, tab's and section's logical name as a small colored badge next to its label on the current form (click a badge to copy the name). Badges stay in place when you switch tabs, and the enabled state is saved and synced so they return after a refresh or browser restart. Run the command again to turn them off.
- **Environment Color Banner** — Color-codes the current org with a thin banner across the top, a small label tab and a `[LABEL]` prefix on the browser tab title. Pick a color from the swatches (red, orange, amber, green, teal, blue, purple, pink, slate), the custom color picker or a hex value, and a label — quick chips (PROD, UAT, TEST, DEV) set the label and a matching color. A live preview shows the result; **Remove banner** clears it. Banners are saved per Power Platform **environment id**, so the same banner also appears on make.powerapps.com and make.powerautomate.com for that environment (it follows environment switches there), and on result views opened in a new tab from that environment. Settings sync across your browsers; hover the label tab to see through it.
- **Plugin Trace Logs** — Browses `plugintracelog` records. A form lets you pick the table (searchable, defaults to the current one), a plugin or workflow activity (searchable list of your registered plugin types — or type a wildcard pattern such as `*Account*`, `Contoso*` or `*PostUpdate`), a **From / To** date-time range (defaults to the last 24 hours) and exceptions only. The view also has **From / To** date pickers with **Apply** to re-query a different range without starting over. Shows plugin, message, mode, depth, duration and result, 250 newest at a time — click **Load next 250** to append older logs. Filters for exceptions only, sync only, free text, and a click-to-filter correlation id apply to the loaded rows. **Details** opens the exception and message block in the code viewer. Warns when trace logging is off or set to exceptions only.
- **Open Maker Portal for the Current Environment** — Opens the Power Apps Maker Portal targeted at the current environment.
- **Open Power Platform Admin Center for the Current Environment** — Opens the Power Platform Admin Center targeted at the current environment.

---

### Maker Portal shortcuts (make.powerapps.com / make.powerautomate.com)

These work on the **Maker Portal** (make.powerapps.com) and **Power Automate** (make.powerautomate.com), which don't expose the model-driven form API — so they're URL/navigation based. They have no default keys; assign your own from your browser's extension shortcuts page.
Maker shortcuts also work when these sites are accessed through Microsoft Defender for Cloud Apps proxy URLs ending in `.mcas.ms`.

- **Go to Maker Area** — Jumps to Solutions, Tables, Apps, Cloud flows, Connections, connection references or custom connectors for the current environment.
- **Open App** — Detects this environment's runtime org URL (`…crm.dynamics.com`) from the page, lists its model-driven apps and opens the one you pick (falls back to the org root if the list can't be fetched).
- **Open Flow JSON** — With a cloud flow open, opens its definition JSON (the `workflows` record's `clientdata`, unwrapped and formatted) in a syntax-highlighted viewer with find-in-file search. You can **Edit** the definition and **Save** it back to the flow (it re-wraps the JSON and PATCHes `clientdata` in Dataverse after a confirmation). Finds the flow's workflow id and org URL from the portal's own network calls, falling back to the URL; if the authenticated fetch fails it opens the raw Web API response in a new tab.
- **Open Solution** — Lists the environment's solutions and opens the one you pick in the maker portal.
- **Open Flow in Power Automate** — Lists the environment's cloud flows and opens the one you pick in Power Automate.

---

### 💬 Feedback & Support

Have a suggestion, found a bug, or hit an error? Please open an issue on GitHub:

👉 [Report a bug or request a feature](https://github.com/tihanajk/Power-Apps-Shortcuts/issues)

When reporting a bug, include the steps to reproduce it, what you expected to happen, and any error messages (from the browser console if possible) so it can be fixed faster.

---

Customize it to fit your workflow and make Power Apps work for _you_. 🚀
