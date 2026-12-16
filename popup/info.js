document.addEventListener("DOMContentLoaded", function () {
  const openBtn = document.getElementById("open-shortcuts");
  if (openBtn) {
    openBtn.addEventListener("click", function () {
      chrome.runtime.sendMessage({ action: "openShortcuts" });
    });
  }

  setupWhatsNew();

  const openModeToggle = document.getElementById("open-mode");
  if (openModeToggle) {
    chrome.storage.sync.get({ openMode: "tab" }, function (cfg) {
      openModeToggle.checked = cfg.openMode === "modal";
    });
    openModeToggle.addEventListener("change", function () {
      chrome.storage.sync.set({ openMode: openModeToggle.checked ? "modal" : "tab" });
    });
  }

  const groups = [
    {
      title: "Navigate",
      context: "model",
      items: [
        { command: "advanced_find", label: "Open advanced find", desc: "Open the Advanced Find window for the current environment." },
        { command: "open_list", label: "Open entity list", desc: "Prompt for a table name and open its list view." },
        { command: "open_record", label: "Open record", desc: "Prompt for a table and record id, then open that record." },
        { command: "open_maker", label: "Open Maker Portal", desc: "Open make.powerapps.com for this environment." },
        { command: "open_admin", label: "Open Admin Center", desc: "Open the Power Platform Admin Center for this environment." },
        { command: "copy_guid", label: "Copy record GUID", desc: "Copy the current record's GUID to the clipboard." },
        {
          command: "show_context_info",
          label: "Environment & form info",
          desc: "Show app, environment, org, user and current form/record details.",
        },
        {
          command: "env_banner",
          label: "Environment color banner",
          desc: "Color-code this org (e.g. red for production) with a banner and a tab-title prefix.",
          isNew: true,
        },
      ],
    },
    {
      title: "Form & inspect",
      context: "model",
      items: [
        { command: "god_mode", label: "Enable god mode", desc: "Make hidden fields visible, enable disabled fields and reveal all tabs/sections." },
        { command: "locate_on_form", label: "Locate field on the form", desc: "Find a field by name and highlight it on the form." },
        {
          command: "toggle_logical_names",
          label: "Toggle logical names",
          desc: "Show logical names below the labels of fields, tabs and sections; run again to restore.",
          isNew: true,
        },
        { command: "show_dirty_fields", label: "Show unsaved (dirty) fields", desc: "List the fields changed but not yet saved on the form." },
        {
          command: "all_fields",
          label: "Display all fields",
          desc: "List every column with values, types and formula definitions; export to Excel.",
        },
        { command: "see_optionsets", label: "See optionset values", desc: "Show the option set choices and values used on the form." },
        {
          command: "list_form_layout",
          label: "List tabs, sections & controls",
          desc: "Show the form's tab, section, header and BPF fields; export to Excel.",
        },
        {
          command: "list_script_events",
          label: "List script events on the form",
          desc: "List registered form/field event handlers and their libraries.",
        },
        {
          command: "disable_form_handlers",
          label: "Disable form event handlers",
          desc: "Add the DisableFormHandlers flag to disable all handlers or a specific OnLoad/OnSave/OnChange/business rule.",
        },
        { command: "ribbon_debug", label: "Toggle ribbon debug", desc: "Turn Dataverse ribbon debugging on or off for this page." },
        {
          command: "list_ribbon",
          label: "Inspect ribbon buttons",
          desc: "Browse ribbon/command bar buttons with rules and web resource sources.",
        },
        {
          command: "show_business_rule",
          label: "Open business rule code",
          desc: "When a business rule designer is open, show its definition (clientdata JSON or xaml).",
        },
      ],
    },
    {
      title: "Data",
      context: "model",
      items: [
        { command: "quick_field_update", label: "Quick field update", desc: "Set or clear a field's value on the current record without opening the form." },
        {
          command: "touch_field",
          label: "Touch a field (trigger processes)",
          desc: "Re-save a field with its current value to fire background processes.",
        },
        {
          command: "execute_fetchxml",
          label: "Execute fetchXML",
          desc: "Run a FetchXML query and browse the results (paged 5000 at a time).",
        },
        {
          command: "show_audit_history",
          label: "Display audit history",
          desc: "Show the record's audit history with filtering, sorting and grouping.",
        },
        { command: "list_environment_variables", label: "Environment variables", desc: "List, create and edit environment variable values." },
      ],
    },
    {
      title: "Solutions & dev",
      context: "model",
      items: [
        { command: "flow_dependency_check", label: "List process dependencies", desc: "Find flows and processes that depend on this table/field." },
        {
          command: "list_plugins",
          label: "List plugin steps",
          desc: "Show registered plugin steps, service endpoints and webhooks in a tree.",
        },
        {
          command: "list_trace_logs",
          label: "Plugin trace logs",
          desc: "Browse plugin trace logs for this table: exceptions, duration, depth and correlation.",
          isNew: true,
        },
        {
          command: "add_wr_to_solution",
          label: "Add web resource to a solution",
          desc: "Search web resources and add a match to a chosen solution.",
        },
        { command: "open_solution", label: "Open solution in Power Apps", desc: "Pick a solution and open it in the maker portal." },
        { command: "list_securityroles", label: "List security roles", desc: "List the current user's and teams' security roles." },
        {
          command: "user_table_access",
          label: "Table access by user and role",
          desc: "Inspect table privileges for a user's direct and team security roles.",
          isNew: true,
        },
      ],
    },
    {
      title: "Maker portal (Power Apps / Power Automate)",
      context: "maker",
      items: [
        {
          command: "maker_navigate",
          label: "Go to maker area",
          desc: "Jump to Solutions, Tables, Apps, Cloud flows or Connections for this environment.",
        },
        {
          command: "maker_open_app_host",
          label: "Open app",
          desc: "Pick a model-driven app in this environment and open it (detects the org URL from the page).",
        },
        {
          command: "maker_open_flow_json",
          label: "Open flow JSON",
          desc: "When a cloud flow is open (Power Apps or Power Automate), open its definition JSON from the org Web API.",
        },
        {
          command: "maker_open_solution",
          label: "Open solution",
          desc: "Pick a solution in this environment and open it in the maker portal.",
        },
        {
          command: "maker_open_flow",
          label: "Open flow in Power Automate",
          desc: "Pick a cloud flow in this environment and open it in Power Automate.",
        },
        {
          command: "env_banner",
          label: "Environment color banner",
          desc: "Color-code this environment (same banner as on the Dynamics org, matched by environment id).",
          isNew: true,
        },
      ],
    },
  ];

  const container = document.getElementById("action-buttons");
  const emptyState = document.getElementById("empty-state");
  const searchInput = document.getElementById("action-search");

  let activeIndex = -1;
  let shortcutMap = {};
  let activeContext = "model";
  let favorites = [];
  let recents = [];
  const MAX_RECENTS = 4;

  function contextGroups() {
    return groups.filter(function (group) {
      return group.context === activeContext;
    });
  }

  // Favorites and recently used actions are shown above the regular groups.
  function sectionsToRender() {
    const byCommand = {};
    contextGroups().forEach(function (g) {
      g.items.forEach(function (item) {
        byCommand[item.command] = item;
      });
    });
    const pick = (list) => list.map((c) => byCommand[c]).filter(Boolean);
    const favItems = pick(favorites);
    const recentItems = pick(recents.filter((c) => favorites.indexOf(c) === -1)).slice(0, MAX_RECENTS);

    const sections = [];
    if (favItems.length) sections.push({ title: "★ Favorites", items: favItems, quick: true });
    if (recentItems.length) sections.push({ title: "Recent", items: recentItems, quick: true });
    return sections.concat(contextGroups());
  }

  function toggleFavorite(command) {
    const idx = favorites.indexOf(command);
    if (idx === -1) favorites.push(command);
    else favorites.splice(idx, 1);
    chrome.storage.sync.set({ favoriteCommands: favorites });
    const scrollTop = container.scrollTop;
    render();
    applyFilter();
    container.scrollTop = scrollTop;
  }

  function render() {
    container.innerHTML = "";
    sectionsToRender().forEach(function (group) {
      const section = document.createElement("div");
      section.className = "action-group" + (group.quick ? " quick-group" : "");

      const heading = document.createElement("div");
      heading.className = "group-title";
      heading.textContent = group.title;
      section.appendChild(heading);

      group.items.forEach(function (c) {
        const btn = document.createElement("button");
        btn.className = "action-btn";
        btn.dataset.label = c.label.toLowerCase();
        if (c.desc) btn.title = c.desc;

        const isFavorite = favorites.indexOf(c.command) !== -1;
        const star = document.createElement("span");
        star.className = "action-star" + (isFavorite ? " on" : "");
        star.textContent = isFavorite ? "★" : "☆";
        star.title = isFavorite ? "Remove from favorites" : "Pin to favorites";
        star.setAttribute("role", "button");
        star.addEventListener("click", function (e) {
          e.preventDefault();
          e.stopPropagation();
          toggleFavorite(c.command);
        });

        const label = document.createElement("span");
        label.className = "action-label";
        label.textContent = c.label;

        btn.appendChild(star);
        btn.appendChild(label);

        if (c.isNew) {
          const badge = document.createElement("span");
          badge.className = "action-new";
          badge.textContent = "NEW";
          btn.appendChild(badge);
        }

        const shortcut = shortcutMap[c.command];
        if (shortcut) {
          const kbd = document.createElement("kbd");
          kbd.className = "action-kbd";
          kbd.textContent = shortcut;
          btn.appendChild(kbd);
        }

        btn.addEventListener("click", function () {
          chrome.runtime.sendMessage({ action: "triggerCommand", command: c.command });
          window.close();
        });

        btn.addEventListener("mousemove", function () {
          const btns = visibleButtons();
          const idx = btns.indexOf(btn);
          if (idx !== -1) setActive(idx);
        });

        section.appendChild(btn);
      });

      container.appendChild(section);
    });
  }

  function visibleButtons() {
    return Array.prototype.slice.call(container.querySelectorAll(".action-btn:not(.hidden)"));
  }

  function setActive(i) {
    const btns = visibleButtons();
    btns.forEach((b) => b.classList.remove("active"));
    activeIndex = i;
    if (i >= 0 && i < btns.length) {
      btns[i].classList.add("active");
      btns[i].scrollIntoView({ block: "nearest" });
    }
  }

  function applyFilter() {
    const term = (searchInput.value || "").toLowerCase();
    let anyVisible = false;
    container.querySelectorAll(".action-group").forEach(function (group) {
      // While searching, skip Favorites/Recent so each match is listed once.
      const skip = term && group.classList.contains("quick-group");
      let groupVisible = 0;
      group.querySelectorAll(".action-btn").forEach(function (btn) {
        const match = !skip && btn.dataset.label.includes(term);
        btn.classList.toggle("hidden", !match);
        if (match) groupVisible++;
      });
      group.classList.toggle("hidden", groupVisible === 0);
      if (groupVisible > 0) anyVisible = true;
    });
    if (emptyState) emptyState.classList.toggle("hidden", anyVisible);
    setActive(-1);
  }

  function init() {
    chrome.storage.sync.get({ favoriteCommands: [] }, function (syncCfg) {
      chrome.storage.local.get({ recentCommands: [] }, function (localCfg) {
        favorites = Array.isArray(syncCfg.favoriteCommands) ? syncCfg.favoriteCommands : [];
        recents = Array.isArray(localCfg.recentCommands) ? localCfg.recentCommands : [];
        render();
        applyFilter();
      });
    });
  }

  // Default to the tab matching the active page (maker portal vs model-driven).
  function detectContext(cb) {
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        const tabUrl = (tabs && tabs[0] && tabs[0].url) || "";
        activeContext = /:\/\/make\.power(apps|automate)\.com/i.test(tabUrl) ? "maker" : "model";
        cb();
      });
    } catch (e) {
      cb();
    }
  }

  detectContext(function () {
    if (chrome.commands && chrome.commands.getAll) {
      chrome.commands.getAll(function (cmds) {
        (cmds || []).forEach(function (c) {
          if (c.shortcut) shortcutMap[c.name] = c.shortcut;
        });
        init();
      });
    } else {
      init();
    }
  });

  if (searchInput) {
    searchInput.focus();
    searchInput.addEventListener("input", applyFilter);
    searchInput.addEventListener("keydown", function (e) {
      const btns = visibleButtons();
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActive(activeIndex + 1 >= btns.length ? 0 : activeIndex + 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActive(activeIndex <= 0 ? btns.length - 1 : activeIndex - 1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const target = activeIndex >= 0 ? btns[activeIndex] : btns[0];
        if (target) target.click();
      }
    });
  }
});

// Changelog shown in the "What's new" popup. Add a new entry at the top whenever
// something major ships; only the most recent 5 versions are displayed.
const CHANGELOG = [
  {
    version: "2.0.0.39",
    notes: [
      "🔐 Inspect table privileges for a user, broken down by direct and team security roles.",
      "🔌 List plugin steps across all assemblies, service endpoints and webhooks.",
    ],
  },
  {
    version: "2.0.0.38",
    notes: [
      "🧹 Quick field update can now clear a field value.",
      "🧭 Environment & form info includes business process, process instance and active stage IDs.",
      "🔗 Process dependencies now show cloud flow trigger types.",
      "🌱 Creating an environment variable lets you pick a solution and applies the solution publisher prefix.",
      "🛡️ Maker Portal and environment banner features now support Defender for Cloud Apps .mcas.ms proxy URLs.",
    ],
  },
  {
    version: "2.0.0.37",
    notes: [
      "🚦 Environment color banner: color-code each environment (e.g. red for production) with a banner and a tab-title prefix — also on make.powerapps.com and make.powerautomate.com.",
      "🏷️ Toggle logical names: show each field, tab and section's logical name as a badge below its label (click to copy).",
      "🧵 Plugin trace logs: filter by entity, plugin (or *wildcard*) and date range, page 250 at a time, and inspect exceptions.",
      "🔗 Process dependencies show each cloud flow's trigger (Scheduled, HTTP, Instant, Power Apps, Dataverse with Create/Update/Delete and filtering fields, or the connector).",
      "⭐ Pin favorite actions in this popup; recently used actions appear at the top.",
    ],
  },
  {
    version: "2.0.0.36",
    notes: [
      "🔌 List Plugin Steps now shows toggle controls to enable/disable steps directly (applies immediately upon confirmation).",
      "🔗 Process dependencies show mode (Sync/Async + plugin stage), trigger (Create/Update/Delete), trigger fields, and business rule scope (Entity / All forms / specific form).",
      "🧭 Open Entity List and Open Record now use searchable entity pickers with display and logical names.",
      "🧩 Form Layout compares default and current visibility, disabled, and required states; differences may indicate form logic such as a business rule or script.",
    ],
  },
  {
    version: "2.0.0.35",
    notes: [
      "\ud83d\udcd0 New shortcut \u2014 while a business rule designer is open, view the definition behind it (clientdata JSON or xaml) in the syntax-highlighted viewer.",
      "\u2728 Maker portal shortcuts (Power Apps & Power Automate) \u2014 go to a maker area, open an app, open a solution, or open a cloud flow in Power Automate, all from searchable pickers.",
      "\ud83e\uddfe Open a cloud flow's definition JSON in a syntax-highlighted viewer \u2014 and edit & save it back to the flow.",
      "🧯 New shortcut — disable form event handlers (all, OnLoad, OnSave, OnChange or business rules) and re-enable them again.",
    ],
  },
  {
    version: "2.0.0.34",
    notes: [
      "🧭 New Environment & form info view — app, environment, org, user and current record details at a glance.",
      "🔌 List Plugin Steps now covers service endpoints and webhooks — pick them right from the dropdown.",
      "🗂️ Filter the plugin picker by managed or unmanaged.",
      "📜 Form script libraries open in an in-app code viewer instead of a new tab.",
    ],
  },
  {
    version: "2.0.0.33",
    notes: [
      "🚀 Blaze through big tables — FetchXML now pages 5,000 rows at a time with a Prev/Next selector.",
      "✅ Queries over 5,000 rows (or top greater than 5000) just work instead of erroring out.",
    ],
  },
  {
    version: "2.0.0.32",
    notes: [
      "👆 Touch a field to fire background processes without changing a thing.",
      "🧩 Jump straight to a solution in Power Apps.",
      "🧮 Peek at the formula behind calculated & rollup columns in Display all fields.",
    ],
  },
  {
    version: "2.0.0.31",
    notes: ["🎀 Inspect ribbon buttons (modern commands too) with location filters and a web resource source viewer."],
  },
  {
    version: "2.0.0.30",
    notes: ["🌱 Spin up new environment variables, plus dependency tab upgrades."],
  },
  {
    version: "2.0.0.29",
    notes: ["🧭 Added navigation controls to the web resource viewer."],
  },
  {
    version: "2.0.0.28",
    notes: ["📜 Audit history with grouping, sorting, operation filters and resizable columns."],
  },
];

function setupWhatsNew() {
  const openBtn = document.getElementById("whats-new");
  const overlay = document.getElementById("whatsnew-overlay");
  const closeBtn = document.getElementById("whatsnew-close");
  const body = document.getElementById("whatsnew-body");
  if (!openBtn || !overlay || !body) return;

  body.innerHTML = CHANGELOG.slice(0, 5)
    .map(function (entry, i) {
      const notes = entry.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join("");
      const badge = i === 0 ? '<span class="wn-badge">Latest</span>' : "";
      return `<div class="wn-entry${i === 0 ? " wn-latest" : ""}"><div class="wn-version">v${escapeHtml(
        entry.version,
      )}${badge}</div><ul>${notes}</ul></div>`;
    })
    .join("");

  const open = () => overlay.classList.remove("hidden");
  const close = () => overlay.classList.add("hidden");

  openBtn.addEventListener("click", open);
  if (closeBtn) closeBtn.addEventListener("click", close);
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) close();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") close();
  });
}

function escapeHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
