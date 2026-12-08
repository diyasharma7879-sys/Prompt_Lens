const API_HOST = location.hostname === "localhost" ? "localhost" : "127.0.0.1";
const API_BASE = window.PROMPTLENS_API_BASE || `http://${API_HOST}:8000`;
const AUTH_REQUIRED_PAGES = new Set([
  "analyzer.html",
  "dashboard.html",
  "history.html",
  "improver.html",
  "templates.html",
]);
let authSessionReady = Promise.resolve(null);

const sitePages = [
  { title: "Home", href: "index.html", icon: '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7h-4v7H4a1 1 0 0 1-1-1z"/></svg>' },
  { title: "Analyzer", href: "analyzer.html", icon: '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="7.2"/><path d="m16 16 5 5M8 11h5M10.5 8.5v5"/></svg>' },
  { title: "Improve", href: "improver.html", icon: '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/></svg>' },
  { title: "Templates", href: "templates.html", icon: '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>' },
  { title: "History", href: "history.html", icon: '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2M4 5l2 2"/></svg>' },
  { title: "Dashboard", href: "dashboard.html", icon: '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19V5M4 19h17M8 16v-4M13 16V8M18 16V5"/></svg>' },
  { title: "About", href: "about.html", icon: '<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>' },
];

const themeChoices = [
  { id: "light", title: "Light", colors: ["#fff", "#ff6b5f", "#e9e7e2"] },
  { id: "dark", title: "Dark", colors: ["#17191b", "#ff776e", "#292d30"] },
  { id: "midnight", title: "Midnight", colors: ["#111426", "#9d8bff", "#272a43"] },
  { id: "lavender", title: "Lavender", colors: ["#f5f0ff", "#8756d9", "#e6dcfa"] },
  { id: "ocean", title: "Ocean", colors: ["#edf8fa", "#148d9c", "#d4edf0"] },
  { id: "rose", title: "Rose", colors: ["#fff4f3", "#d95869", "#f7dfe0"] },
];

async function api(path, options = {}) {
  if (AUTH_REQUIRED_PAGES.has(currentPage()) && !path.startsWith("/api/auth/")) {
    const user = await authSessionReady;
    if (!user) throw new Error("Sign in to continue");
  }

  let response;
  try {
    response = await fetch(API_BASE + path, {
      credentials: "include",
      ...options,
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    });
  } catch (_) {
    throw new Error(`Could not connect to the PromptLens API at ${API_BASE}. Check that the backend is running.`);
  }
  let data = null;
  try { data = await response.json(); } catch (_) {}
  if (!response.ok) {
    if (response.status === 401 && AUTH_REQUIRED_PAGES.has(currentPage())) {
      location.replace(`login.html?next=${encodeURIComponent(currentPage() + location.search)}`);
    }
    const detail = data?.detail;
    const message = Array.isArray(detail)
      ? detail.map(item => item.msg || JSON.stringify(item)).join("; ")
      : detail;
    throw new Error(message || `Request failed (${response.status})`);
  }
  return data;
}

function toast(message, isError = false) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    document.body.append(el);
  }
  el.textContent = message;
  el.className = `toast show${isError ? " error" : ""}`;
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove("show", "error"), 3000);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Copied to clipboard");
  } catch (_) {
    toast("Clipboard access was unavailable", true);
  }
}

function escapeHtml(value) {
  const span = document.createElement("span");
  span.textContent = value == null ? "" : String(value);
  return span.innerHTML;
}

function formatDate(value) {
  if (!value) return "Unknown";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown" : date.toLocaleString();
}

function currentPage() {
  const filename = location.pathname.split("/").pop() || "index.html";
  return filename === "index.html" ? "index.html" : filename;
}

function renderNavigation(nav) {
  const activePage = currentPage();
  nav.id = nav.id || "primary-navigation";
  nav.replaceChildren();
  sitePages.forEach(item => {
    const link = document.createElement("a");
    link.className = `nav-link${activePage === item.href ? " active" : ""}`;
    link.href = item.href;
    if (activePage === item.href) link.setAttribute("aria-current", "page");
    link.innerHTML = `${item.icon}<span>${item.title}</span>`;
    nav.append(link);
  });
}

function renderAuthActions(user) {
  document.querySelectorAll(".site-header, .sidebar").forEach(header => {
    let actions = header.querySelector(".auth-actions");
    if (!actions) {
      actions = document.createElement("div");
      actions.className = "auth-actions";
      header.append(actions);
    }
    actions.replaceChildren();

    if (user) {
      const greeting = document.createElement("span");
      greeting.className = "auth-greeting";
      greeting.textContent = `Hi, ${user.full_name.split(" ")[0]}`;
      const dashboardLink = document.createElement("a");
      dashboardLink.className = "auth-dashboard-link";
      dashboardLink.href = "dashboard.html";
      dashboardLink.textContent = "Dashboard";
      const logoutButton = document.createElement("button");
      logoutButton.className = "auth-logout";
      logoutButton.type = "button";
      logoutButton.textContent = "Sign out";
      logoutButton.addEventListener("click", async () => {
        logoutButton.disabled = true;
        try {
          await api("/api/auth/logout", { method: "POST" });
          location.replace("index.html");
        } catch (error) {
          logoutButton.disabled = false;
          toast(error.message, true);
        }
      });
      actions.append(greeting);
      if (header.classList.contains("site-header")) actions.append(dashboardLink);
      actions.append(logoutButton);
      return;
    }

    const signIn = document.createElement("a");
    signIn.className = "auth-sign-in";
    signIn.href = "login.html";
    signIn.textContent = "Sign in";
    const createAccount = document.createElement("a");
    createAccount.className = "auth-sign-up";
    createAccount.href = "signup.html";
    createAccount.textContent = "Create account";
    actions.append(signIn, createAccount);
  });
}

async function initializeAuthPage() {
  const page = currentPage();
  const requiresAuth = AUTH_REQUIRED_PAGES.has(page);
  if (requiresAuth) document.body.classList.add("auth-checking");

  const checksForSession = [
    "index.html",
    "about.html",
    "login.html",
    "signup.html",
  ].includes(page);
  if (!requiresAuth && !checksForSession) return;

  let verified = false;
  try {
    if (requiresAuth) {
      authSessionReady = api("/api/auth/me")
        .then(result => result.user)
        .catch(error => {
          location.replace(`login.html?next=${encodeURIComponent(page + location.search)}`);
          throw error;
        });
    }
    const user = requiresAuth
      ? await authSessionReady
      : (await api("/api/auth/me")).user;
    if (!user) {
      renderAuthActions(null);
      if (requiresAuth) {
        location.replace(`login.html?next=${encodeURIComponent(page + location.search)}`);
      }
      return;
    }
    verified = true;
    renderAuthActions(user);
    if (!requiresAuth && ["login.html", "signup.html"].includes(page)) {
      location.replace("dashboard.html");
      return;
    }
  } catch (error) {
    renderAuthActions(null);
    if (requiresAuth) {
      location.replace(`login.html?next=${encodeURIComponent(page + location.search)}`);
    }
  } finally {
    if (requiresAuth && verified) document.body.classList.remove("auth-checking");
  }
}

function createThemeControl() {
  const control = document.createElement("div");
  control.className = "theme-control";
  control.innerHTML = `
    <button class="theme-trigger" type="button" aria-expanded="false" aria-haspopup="true">
      <span class="theme-trigger-swatch" aria-hidden="true"></span><span>Theme</span><span class="theme-chevron" aria-hidden="true">⌄</span>
    </button>
    <div class="theme-menu" role="menu" hidden></div>`;
  const trigger = control.querySelector(".theme-trigger");
  const menu = control.querySelector(".theme-menu");

  themeChoices.forEach(theme => {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "theme-option";
    option.setAttribute("role", "menuitemradio");
    option.dataset.themeChoice = theme.id;
    option.innerHTML = `<span class="theme-preview" aria-hidden="true"><i></i><i></i><i></i></span><span>${theme.title}</span>`;
    option.querySelector(".theme-preview").style.setProperty("--preview-bg", theme.colors[0]);
    option.querySelector(".theme-preview").style.setProperty("--preview-accent", theme.colors[1]);
    option.querySelector(".theme-preview").style.setProperty("--preview-border", theme.colors[2]);
    option.addEventListener("click", () => {
      applyTheme(theme.id);
      menu.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    });
    menu.append(option);
  });

  trigger.addEventListener("click", () => {
    menu.hidden = !menu.hidden;
    trigger.setAttribute("aria-expanded", String(!menu.hidden));
  });
  return control;
}

function applyTheme(theme) {
  if (!themeChoices.some(item => item.id === theme)) theme = "light";
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("promptlens-theme", theme); } catch (_) {}
  document.querySelectorAll(".theme-option").forEach(option => {
    const selected = option.dataset.themeChoice === theme;
    option.classList.toggle("selected", selected);
    option.setAttribute("aria-checked", String(selected));
  });
  const swatch = document.querySelector(".theme-trigger-swatch");
  if (swatch) swatch.dataset.selectedTheme = theme;
}

function setupNavigation() {
  document.querySelectorAll(".sidebar nav, .site-header nav").forEach(renderNavigation);
  document.querySelectorAll(".sidebar, .site-header").forEach(header => {
    if (!header.querySelector(".theme-control")) header.append(createThemeControl());
  });

  document.querySelectorAll("[data-mobile-menu]").forEach(mobileMenu => {
    const container = mobileMenu.closest(".site-header") || document.querySelector(".sidebar");
    const nav = container?.querySelector("nav");
    if (!container || !nav) {
      mobileMenu.remove();
      return;
    }

    nav.id = nav.id || "primary-navigation";
    mobileMenu.setAttribute("aria-controls", nav.id);

    const closeMenu = () => {
      container.classList.remove("open");
      mobileMenu.textContent = "☰";
      mobileMenu.setAttribute("aria-expanded", "false");
      mobileMenu.setAttribute("aria-label", "Open navigation");
    };

    mobileMenu.addEventListener("click", () => {
      const isOpen = !container.classList.contains("open");
      container.classList.toggle("open", isOpen);
      mobileMenu.textContent = isOpen ? "×" : "☰";
      mobileMenu.setAttribute("aria-expanded", String(isOpen));
      mobileMenu.setAttribute("aria-label", isOpen ? "Close navigation" : "Open navigation");
    });

    nav.addEventListener("click", event => {
      if (event.target instanceof Element && event.target.closest("a")) closeMenu();
    });

    document.addEventListener("click", event => {
      if (!container.contains(event.target) && !mobileMenu.contains(event.target)) closeMenu();
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && container.classList.contains("open")) {
        closeMenu();
        mobileMenu.focus();
      }
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 1140) closeMenu();
    });
  });

  renderAuthActions(null);

  document.addEventListener("click", event => {
    document.querySelectorAll(".theme-control").forEach(control => {
      if (!control.contains(event.target)) {
        const menu = control.querySelector(".theme-menu");
        const trigger = control.querySelector(".theme-trigger");
        menu.hidden = true;
        trigger.setAttribute("aria-expanded", "false");
      }
    });
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      document.querySelectorAll(".theme-menu").forEach(menu => { menu.hidden = true; });
      document.querySelectorAll(".theme-trigger").forEach(trigger => trigger.setAttribute("aria-expanded", "false"));
    }
  });
}

async function updateStatus() {
  try {
    const health = await api("/api/health");
    const connected = health.status === "ok" && health.database === "connected";
    document.querySelectorAll("[data-db-status]").forEach(el => {
      el.textContent = connected ? "Database connected" : "Database disconnected";
    });
    document.querySelectorAll("[data-db-indicator]").forEach(el => el.classList.toggle("connected", connected));
  } catch (_) {
    document.querySelectorAll("[data-db-status]").forEach(el => { el.textContent = "Backend unavailable"; });
    document.querySelectorAll("[data-db-indicator]").forEach(el => el.classList.remove("connected"));
  }
}

function setupLandingActions() {
  const prompt = document.querySelector("#landingPrompt");
  document.querySelectorAll("[data-landing-action]").forEach(button => {
    button.addEventListener("click", () => {
      const action = button.dataset.landingAction;
      if (!prompt.value.trim()) {
        prompt.focus();
        toast("Add a prompt to continue", true);
        return;
      }
      const page = action === "improve" ? "improver.html" : "analyzer.html";
      location.href = `${page}?prompt=${encodeURIComponent(prompt.value.trim())}`;
    });
  });

  const stats = document.querySelector("#landingStats");
  if (!stats) return;
  stats.innerHTML = '<p class="muted" role="status">Sign in to see private workspace insights. <a href="login.html">Sign in</a> or <a href="signup.html">create an account</a>.</p>';
}

function setupGlitterWave() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const palettes = [
    ["#f0789c", "#f4ce79"],
    ["#a98cff", "#e7a5f4"],
    ["#54d4d2", "#68b9ff"],
    ["#f69a78", "#f4d293"],
    ["#54c99b", "#9ceac4"],
  ];
  let paletteIndex = 0;
  try {
    const stored = Number(localStorage.getItem("promptlens-glitter-palette"));
    if (Number.isInteger(stored) && stored >= 0 && stored < palettes.length) paletteIndex = stored;
  } catch (_) {}

  let removeEffect = null;

  function mountEffect() {
    if (reducedMotion.matches || removeEffect) return;

    const canvas = document.createElement("canvas");
    canvas.id = "glitter-wave-canvas";
    canvas.setAttribute("aria-hidden", "true");
    canvas.setAttribute("role", "presentation");
    document.body.append(canvas);

    const context = canvas.getContext("2d", { alpha: true });
    if (!context) {
      canvas.remove();
      return;
    }

    let width = 0;
    let height = 0;
    let ratio = 1;
    let frameId = 0;
    let previousFrame = 0;
    let lastMoveTime = 0;
    let pointerVisible = false;
    let destroyed = false;
    let lastPoint = null;
    let cursor = { x: -100, y: -100 };
    let trail = [];
    const particles = [];
    const particleLimit = finePointer.matches ? 190 : 56;
    const maxTrailLength = 142;
    const trailLifetime = 850;

    const hexToRgb = hex => ({
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16),
    });
    const mixRgb = (from, to, amount) => ({
      r: from.r + (to.r - from.r) * amount,
      g: from.g + (to.g - from.g) * amount,
      b: from.b + (to.b - from.b) * amount,
    });
    const rgba = (color, alpha) => `rgba(${Math.round(color.r)},${Math.round(color.g)},${Math.round(color.b)},${alpha})`;

    let fromColors = palettes[paletteIndex].map(hexToRgb);
    let toColors = fromColors;
    let colorTransitionStarted = 0;
    const colorTransitionDuration = 520;

    function currentColors(now) {
      const progress = Math.min(1, (now - colorTransitionStarted) / colorTransitionDuration);
      const eased = progress * progress * (3 - 2 * progress);
      if (progress === 1) fromColors = toColors;
      return fromColors.map((color, index) => mixRgb(color, toColors[index], eased));
    }

    function trailLength() {
      let length = 0;
      for (let index = 1; index < trail.length; index += 1) {
        length += Math.hypot(trail[index].x - trail[index - 1].x, trail[index].y - trail[index - 1].y);
      }
      return length;
    }

    function trimTrail(now) {
      while (trail.length > 1 && (now - trail[0].time > trailLifetime || trailLength() > maxTrailLength)) {
        trail.shift();
      }
      if (trail.length && now - trail[0].time > trailLifetime) trail = [];
    }

    function addParticle(x, y, vx, vy, now, options = {}) {
      if (particles.length >= particleLimit) return;
      const lifetime = options.lifetime || .42 + Math.random() * .45;
      particles.push({
        x, y, vx, vy, time: now, age: 0, lifetime,
        size: options.size || .75 + Math.random() * 1.55,
        color: options.color ?? (Math.random() < .5 ? 0 : 1),
        star: options.star ?? Math.random() > .91,
        spin: (Math.random() - .5) * 5,
        angle: Math.random() * Math.PI,
      });
    }

    function addTrailPoint(x, y, now) {
      trail.push({ x, y, time: now });
      while (trail.length > 46) trail.shift();
    }

    function handlePointerMove(event) {
      if (!finePointer.matches || event.pointerType === "touch") return;
      const now = performance.now();
      const next = { x: event.clientX, y: event.clientY };
      cursor = next;
      pointerVisible = true;
      lastMoveTime = now;

      if (!lastPoint) {
        addTrailPoint(next.x, next.y, now);
        lastPoint = next;
        requestFrame();
        return;
      }

      const dx = next.x - lastPoint.x;
      const dy = next.y - lastPoint.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 1) {
        const steps = Math.min(32, Math.ceil(distance / 6));
        const directionX = dx / distance;
        const directionY = dy / distance;
        for (let step = 1; step <= steps; step += 1) {
          const amount = step / steps;
          const x = lastPoint.x + dx * amount;
          const y = lastPoint.y + dy * amount;
          addTrailPoint(x, y, now);
          if (step % 2 === 0) {
            const drift = (Math.random() - .5) * 34;
            addParticle(
              x + (Math.random() - .5) * 5,
              y + (Math.random() - .5) * 5,
              -directionX * (16 + Math.random() * 34) - directionY * drift,
              -directionY * (16 + Math.random() * 34) + directionX * drift,
              now,
            );
          }
        }
      } else {
        addTrailPoint(next.x, next.y, now);
      }
      lastPoint = next;
      requestFrame();
    }

    function changePalette() {
      const now = performance.now();
      fromColors = currentColors(now);
      paletteIndex = (paletteIndex + 1) % palettes.length;
      toColors = palettes[paletteIndex].map(hexToRgb);
      colorTransitionStarted = now;
      try { localStorage.setItem("promptlens-glitter-palette", String(paletteIndex)); } catch (_) {}
    }

    function addClickBurst(x, y, now) {
      const count = finePointer.matches ? 20 : 10;
      for (let index = 0; index < count; index += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 24 + Math.random() * (finePointer.matches ? 78 : 42);
        addParticle(
          x + Math.cos(angle) * (2 + Math.random() * 7),
          y + Math.sin(angle) * (2 + Math.random() * 7),
          Math.cos(angle) * speed,
          Math.sin(angle) * speed,
          now,
          { lifetime: .5 + Math.random() * .35, size: .9 + Math.random() * 1.8, star: index % 4 === 0 },
        );
      }
    }

    function handleClick(event) {
      if (reducedMotion.matches) return;
      changePalette();
      cursor = { x: event.clientX, y: event.clientY };
      pointerVisible = finePointer.matches;
      lastMoveTime = performance.now();
      addClickBurst(event.clientX, event.clientY, lastMoveTime);
      requestFrame();
    }

    function drawTrail(colors, now) {
      if (!trail.length) return;
      const age = now - trail[trail.length - 1].time;
      const fade = Math.max(0, 1 - age / trailLifetime);

      if (pointerVisible && now - lastMoveTime < 650) {
        const glow = context.createRadialGradient(cursor.x, cursor.y, 0, cursor.x, cursor.y, 38);
        glow.addColorStop(0, rgba(colors[0], .16));
        glow.addColorStop(.4, rgba(colors[1], .07));
        glow.addColorStop(1, rgba(colors[0], 0));
        context.fillStyle = glow;
        context.fillRect(cursor.x - 40, cursor.y - 40, 80, 80);
      }

      if (trail.length < 2) return;
      const first = trail[0];
      const last = trail[trail.length - 1];
      const gradient = context.createLinearGradient(first.x, first.y, last.x, last.y);
      gradient.addColorStop(0, rgba(colors[1], 0));
      gradient.addColorStop(.38, rgba(colors[1], .19 * fade));
      gradient.addColorStop(1, rgba(colors[0], .42 * fade));

      context.beginPath();
      context.moveTo(first.x, first.y);
      for (let index = 1; index < trail.length - 1; index += 1) {
        const point = trail[index];
        const next = trail[index + 1];
        context.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
      }
      context.lineTo(last.x, last.y);
      context.lineCap = "round";
      context.lineJoin = "round";
      context.strokeStyle = gradient;
      context.shadowColor = rgba(colors[0], .72 * fade);
      context.shadowBlur = 17;
      context.globalAlpha = .6;
      context.lineWidth = 8;
      context.stroke();
      context.globalAlpha = .9;
      context.shadowBlur = 7;
      context.lineWidth = 2.1;
      context.stroke();
      context.globalAlpha = 1;
      context.shadowBlur = 0;
    }

    function drawParticle(particle, colors, delta) {
      const progress = particle.age / particle.lifetime;
      const alpha = Math.max(0, 1 - progress);
      const color = colors[particle.color];
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
      particle.vx *= Math.max(0, 1 - delta * 1.2);
      particle.vy *= Math.max(0, 1 - delta * 1.2);
      particle.age += delta;
      particle.angle += particle.spin * delta;

      context.globalAlpha = alpha * (particle.star ? .9 : .7);
      context.fillStyle = rgba(color, 1);
      context.shadowColor = rgba(color, .8);
      context.shadowBlur = particle.size * (particle.star ? 5 : 3.5);
      context.beginPath();
      if (particle.star) {
        const radius = particle.size * (1.1 + (1 - progress) * .5);
        context.moveTo(particle.x, particle.y - radius * 2);
        context.lineTo(particle.x + radius * .42, particle.y - radius * .42);
        context.lineTo(particle.x + radius * 2, particle.y);
        context.lineTo(particle.x + radius * .42, particle.y + radius * .42);
        context.lineTo(particle.x, particle.y + radius * 2);
        context.lineTo(particle.x - radius * .42, particle.y + radius * .42);
        context.lineTo(particle.x - radius * 2, particle.y);
        context.lineTo(particle.x - radius * .42, particle.y - radius * .42);
        context.closePath();
        context.fill();
      } else {
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
      context.shadowBlur = 0;
      return particle.age < particle.lifetime;
    }

    function animate(now) {
      frameId = 0;
      if (destroyed || document.hidden) return;
      const delta = previousFrame ? Math.min((now - previousFrame) / 1000, .04) : 1 / 60;
      previousFrame = now;
      const colors = currentColors(now);
      context.clearRect(0, 0, width, height);
      trimTrail(now);
      drawTrail(colors, now);

      for (let index = particles.length - 1; index >= 0; index -= 1) {
        if (!drawParticle(particles[index], colors, delta)) particles.splice(index, 1);
      }

      if (now - lastMoveTime > 700) pointerVisible = false;
      if (particles.length || trail.length || pointerVisible) frameId = requestAnimationFrame(animate);
      else previousFrame = 0;
    }

    function requestFrame() {
      if (!destroyed && !document.hidden && !frameId) frameId = requestAnimationFrame(animate);
    }

    function handleVisibility() {
      if (document.hidden) {
        if (frameId) cancelAnimationFrame(frameId);
        frameId = 0;
        previousFrame = 0;
      } else {
        requestFrame();
      }
    }

    function cleanup() {
      destroyed = true;
      if (frameId) cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resizeCanvas);
      document.removeEventListener("pointermove", handlePointerMove);
      document.removeEventListener("click", handleClick);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", cleanup);
      canvas.remove();
      removeEffect = null;
    }

    function resizeCanvas() {
      width = window.innerWidth;
      height = window.innerHeight;
      ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      requestFrame();
    }

    window.addEventListener("resize", resizeCanvas, { passive: true });
    document.addEventListener("pointermove", handlePointerMove, { passive: true });
    document.addEventListener("click", handleClick, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", cleanup, { once: true });
    resizeCanvas();
    removeEffect = cleanup;
  }

  function handlePreferenceChange() {
    if (reducedMotion.matches) {
      if (removeEffect) removeEffect();
    } else {
      mountEffect();
    }
  }

  function handlePageShow(event) {
    if (event.persisted && !reducedMotion.matches) mountEffect();
  }

  mountEffect();
  window.addEventListener("pageshow", handlePageShow);
  if (typeof reducedMotion.addEventListener === "function") {
    reducedMotion.addEventListener("change", handlePreferenceChange);
  } else {
    reducedMotion.addListener(handlePreferenceChange);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  let savedTheme = "light";
  try { savedTheme = localStorage.getItem("promptlens-theme") || "light"; } catch (_) {}
  setupNavigation();
  applyTheme(savedTheme);
  updateStatus();
  setInterval(updateStatus, 30000);
  setupLandingActions();
  setupGlitterWave();
  initializeAuthPage();
});
