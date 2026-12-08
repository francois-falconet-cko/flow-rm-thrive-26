/* global CountryConfig, FlowController, BrandConfig, BrandCustomize, I18n */

/**
 * Demo shell: timeline menu on the left (2/5), Flow preview on the right (3/5).
 * Previews: "desktop" (Flow at 500px) and "mobile" (Flow at 374px). Flow itself
 * is mounted once and moved between the preview slots — the SDK is remounted
 * after each move.
 *
 * `preview` per section: "toggle" follows the Desktop/Mobile buttons, any
 * other value pins that preview while the section is open.
 */

const SECTIONS = {
  boost: { preview: "toggle" },
  global: { preview: "toggle" },
  brand: { preview: "toggle", brandThemes: true },
  smarter: { preview: "toggle", rememberMe: true },
  compliance: { preview: "toggle", country: "us" },
};

const PREVIEW_SLOTS = {
  desktop: "flowSlotDesktop",
  mobile: "flowSlotMobile",
};

const PREVIEW_MOCKS = {
  desktop: "mockWeb",
  mobile: "mockMobile",
};

/**
 * The Remember Me demo has two dimensions, both riding on the US session
 * (USD, en-US):
 * - mode    → which processing channel, via `sessionVariant`
 *             (PROCESSING_CHANNEL_VARIANTS in lib/country-sessions.js)
 * - journey → which shopper email, via `sessionJourney`
 *             (SHOPPER_JOURNEYS in lib/country-sessions.js). "new" gets a
 *             fresh address per session so Remember Me does not know it.
 */
const RM_VARIANTS = {
  checkbox: "rm-checkbox",
  embedded: "rm-embedded",
};

const RM_JOURNEYS = {
  new: "new",
  returning: "returning",
};

function rmSessionConfig(mode, journey) {
  const us = CountryConfig.getDefault();
  return {
    ...us,
    code: `${RM_VARIANTS[mode]}-${RM_JOURNEYS[journey]}`,
    sessionVariant: RM_VARIANTS[mode],
    sessionJourney: RM_JOURNEYS[journey],
  };
}

let activeSection = "boost";
// What the Desktop/Mobile buttons are set to…
let previewChoice = "desktop";
// …and what is actually on screen (a section can pin its own preview).
let previewMode = "desktop";
let activeMerchantBrand = null;
let brandAppearanceApplied = false;
// Which Remember Me mode + journey are selected, and whether the session is live.
let activeRmMode = "checkbox";
let activeRmJourney = "new";
let rmSessionApplied = false;
// The flag the shopper picked, so we can restore it after a Remember Me demo.
let selectedCountry = null;
// Whether Flow is on screen — the Remember Me walkthrough waits for it.
let isFlowMounted = false;

function triggerToast(id) {
  const element = document.getElementById(id);
  element.classList.add("show");

  setTimeout(function () {
    element.classList.remove("show");
  }, 5000);
}

/** Move the Flow mount node into the visible preview. */
function moveFlowMount() {
  const mount = document.getElementById("flowMount");
  const slot = document.getElementById(PREVIEW_SLOTS[previewMode]);
  if (!mount || !slot || mount.parentElement === slot) return false;

  slot.appendChild(mount);
  return true;
}

function updatePreviewButtons() {
  document.querySelectorAll(".preview-btn[data-preview]").forEach((btn) => {
    const active = btn.dataset.preview === previewChoice;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  });
}

/** The preview the active section wants: its own, or the toggle's choice. */
function sectionPreview(sectionKey) {
  const preview = SECTIONS[sectionKey]?.preview || "desktop";
  return preview === "toggle" ? previewChoice : preview;
}

function applyPreview(mode, { force = false } = {}) {
  if (!PREVIEW_SLOTS[mode]) return;
  if (mode === previewMode && !force) return;

  previewMode = mode;

  const stage = document.getElementById("stage");
  if (stage) stage.dataset.preview = previewMode;

  updatePreviewButtons();

  // Flow's iframes do not survive a DOM move, so remount after relocating.
  if (moveFlowMount()) {
    FlowController.remountCurrent();
  }
}

/** Desktop/Mobile buttons — only the sections using "toggle" follow them. */
function setPreviewChoice(mode) {
  if (mode !== "desktop" && mode !== "mobile") return;

  previewChoice = mode;
  updatePreviewButtons();
  applyPreview(sectionPreview(activeSection));
}

function initPreviewToggle() {
  document.querySelectorAll(".preview-btn[data-preview]").forEach((btn) => {
    btn.addEventListener("click", () => setPreviewChoice(btn.dataset.preview));
  });
}

/* ---------------- Accordion ---------------- */

function setSection(sectionKey, { initial = false } = {}) {
  if (!SECTIONS[sectionKey]) return;

  activeSection = sectionKey;

  const stage = document.getElementById("stage");
  if (stage) stage.dataset.section = sectionKey;
  updateBrandScene();

  document.querySelectorAll(".acc[data-section]").forEach((acc) => {
    const open = acc.dataset.section === sectionKey;
    acc.classList.toggle("is-open", open);
    acc
      .querySelector("[data-acc-toggle]")
      ?.setAttribute("aria-expanded", String(open));
  });

  const isBrand = Boolean(SECTIONS[sectionKey].brandThemes);
  const isRememberMe = Boolean(SECTIONS[sectionKey].rememberMe);

  updateRmHint();

  // Move Flow into this section's preview before any appearance work below,
  // so the remount lands in the slot that is on screen.
  applyPreview(sectionPreview(sectionKey), { force: initial });

  if (!initial) {
    if (isBrand) {
      // Brand demos always start from the US payment-session baseline,
      // then remount Flow with the selected brand appearance.
      const brand = activeMerchantBrand || BrandConfig.getDefault();
      selectCountry(CountryConfig.getDefault());
      selectMerchantBrand(brand);
    } else if (isRememberMe) {
      // Remember Me runs on its own channel + shopper email per mode/journey.
      brandAppearanceApplied = false;
      applyRmSession();
    } else {
      if (brandAppearanceApplied) {
        // Drop the brand appearance when leaving the brand demo.
        brandAppearanceApplied = false;
        FlowController.remountFrontendOnly(
          FlowController.getActiveCountry() || CountryConfig.getDefault(),
        );
      } else if (rmSessionApplied) {
        // Back off the Remember Me channel onto the selected market.
        selectCountry(selectedCountry || CountryConfig.getDefault());
      }

      // Sections can pin the market they demo with (e.g. compliance → US).
      const pinned = SECTIONS[sectionKey].country;
      if (pinned) {
        selectCountry(
          CountryConfig.getByCode(pinned) || CountryConfig.getDefault(),
        );
      }
    }
  }
}

function initAccordion() {
  document.querySelectorAll(".acc[data-section]").forEach((acc) => {
    const head = acc.querySelector("[data-acc-toggle]");
    head?.addEventListener("click", () => {
      // One section open at a time; clicking the open one keeps it open.
      setSection(acc.dataset.section);

      const sidebar = document.getElementById("sidebar");
      const toggle = document.getElementById("sidebarToggle");
      if (window.matchMedia("(max-width: 1024px)").matches) {
        sidebar?.classList.remove("is-open");
        toggle?.setAttribute("aria-expanded", "false");
      }
    });
  });
}

function initSidebar() {
  const sidebar = document.getElementById("sidebar");
  const toggle = document.getElementById("sidebarToggle");
  if (!sidebar || !toggle) return;

  toggle.addEventListener("click", () => {
    const open = sidebar.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", String(open));
  });
}

/* ---------------- Countries ---------------- */

function updateCountryUi(country) {
  document.querySelectorAll(".country-btn").forEach((btn) => {
    const selected = btn.dataset.code === country.code;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-selected", String(selected));
  });
}

async function selectCountry(country) {
  selectedCountry = country;
  rmSessionApplied = false;
  updateCountryUi(country);
  await FlowController.selectCountry(country);
}

function initCountries() {
  const grid = document.getElementById("countryGrid");
  if (!grid) return;

  const countries = CountryConfig.getAll();
  const defaultCountry = CountryConfig.getDefault();

  countries.forEach((country) => {
    const button = document.createElement("button");
    const isDefault = country.code === defaultCountry.code;
    button.type = "button";
    button.className = "country-btn" + (isDefault ? " is-selected" : "");
    button.dataset.code = country.code;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", isDefault ? "true" : "false");

    if (country.sessionKey) {
      button.title = country.name;
    } else {
      // Tooltip is re-rendered on language change (see initCountries below).
      button.dataset.pending = "true";
      button.classList.add("is-pending");
    }

    // Countries with a `flag` use that local SVG export; the rest fall back
    // to flagcdn until Marketing supplies theirs.
    const flag = document.createElement("img");
    flag.className = "country-flag";
    if (country.flag) {
      flag.src = country.flag;
    } else {
      flag.src = `https://flagcdn.com/w40/${country.code}.png`;
      flag.srcset = `https://flagcdn.com/w80/${country.code}.png 2x`;
    }
    flag.alt = "";
    flag.width = 22;
    flag.height = 16;
    flag.loading = "lazy";

    const label = document.createElement("span");
    label.textContent = country.short || country.code.toUpperCase();
    button.setAttribute("aria-label", country.name);

    button.append(flag, label);
    button.addEventListener("click", () => {
      selectCountry(country);
    });
    grid.appendChild(button);
  });

  updateCountryTooltips();
  I18n.onChange(updateCountryTooltips);
}

/** The "coming soon" tooltip is copy, so it follows the selected language. */
function updateCountryTooltips() {
  document
    .querySelectorAll('.country-btn[data-pending="true"]')
    .forEach((btn) => {
      const name = btn.getAttribute("aria-label") || "";
      btn.title = I18n.t(
        "country.pending",
        "%s — session config coming soon",
      ).replace("%s", name);
    });
}

/* ---------------- Remember Me ---------------- */

function updateRmUi() {
  document.querySelectorAll("[data-rm-mode]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.rmMode === activeRmMode);
  });

  document.querySelectorAll("[data-rm-journey]").forEach((btn) => {
    btn.classList.toggle(
      "is-active",
      btn.dataset.rmJourney === activeRmJourney,
    );
  });

  updateRmHint();
}

/**
 * The walkthrough sits under Flow and only makes sense for the shopper who
 * already has cards enrolled — and only while the Remember Me slide is open,
 * since the hint travels with the Flow mount between previews.
 *
 * It also waits for Flow to be mounted: otherwise it would show on its own
 * while the session is still being created, above an empty spinner.
 */
function updateRmHint() {
  const hint = document.getElementById("rmHint");
  if (!hint) return;

  hint.hidden =
    !isFlowMounted ||
    !SECTIONS[activeSection]?.rememberMe ||
    activeRmJourney !== "returning";
}

/**
 * Load Flow for the current Remember Me mode + journey. Each combination has
 * its own channel and shopper email, so this always needs a fresh session.
 */
async function applyRmSession() {
  rmSessionApplied = true;
  updateRmUi();

  await FlowController.applySession(
    rmSessionConfig(activeRmMode, activeRmJourney),
  );
}

function selectRmMode(mode) {
  if (!RM_VARIANTS[mode]) return Promise.resolve();
  activeRmMode = mode;
  return applyRmSession();
}

function selectRmJourney(journey) {
  if (!RM_JOURNEYS[journey]) return Promise.resolve();
  activeRmJourney = journey;
  return applyRmSession();
}

function initRememberMe() {
  // Flow is remounted on every session change and preview switch, so the
  // walkthrough follows that state rather than being toggled by hand.
  FlowController.onMountedChange((mounted) => {
    isFlowMounted = mounted;
    updateRmHint();
  });

  document.querySelectorAll("[data-rm-mode]").forEach((btn) => {
    btn.addEventListener("click", () => selectRmMode(btn.dataset.rmMode));
  });

  document.querySelectorAll("[data-rm-journey]").forEach((btn) => {
    btn.addEventListener("click", () => selectRmJourney(btn.dataset.rmJourney));
  });
}

/* ---------------- Merchant brands ---------------- */

function iconStyle(icon) {
  const border = icon.border ? `border:1.5px solid ${icon.border};` : "";
  return `background:${icon.bg};color:${icon.color};${border}`;
}

/**
 * Some brands (`scene`, e.g. Porsche) take over the whole preview panel with
 * their own website chrome. Only while the brand slide is open.
 */
function updateBrandScene() {
  const stage = document.getElementById("stage");
  if (!stage) return;

  const scene = SECTIONS[activeSection]?.brandThemes
    ? activeMerchantBrand?.scene
    : null;

  if (scene) stage.dataset.brandScene = scene;
  else delete stage.dataset.brandScene;
}

function selectMerchantBrand(brand) {
  if (!brand) return;

  activeMerchantBrand = brand;
  brandAppearanceApplied = true;

  document.querySelectorAll(".merchant-brand-btn").forEach((btn) => {
    const selected = btn.dataset.brandId === brand.id;
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-selected", String(selected));
  });

  updateBrandScene();

  // Remount Flow with this brand's appearance plus whatever the live
  // customization controls are set to (same payment session).
  FlowController.applyBrand(brand, BrandCustomize.getOverrides());
}

/**
 * The customization controls only drive Flow while the brand slide is open —
 * the other slides mount Flow from their own country/session.
 */
function initBrandCustomize() {
  // Re-attach drag & drop to the per-component divs after every remount.
  FlowController.onCustomSlotsRendered((host) => {
    BrandCustomize.wireStageSlots(host);
  });

  BrandCustomize.onChange((overrides) => {
    if (!SECTIONS[activeSection]?.brandThemes) return;

    const brand = activeMerchantBrand || BrandConfig.getDefault();
    FlowController.applyBrand(brand, overrides);
  });

  BrandCustomize.init();
}

function initMerchantBrands() {
  const grid = document.getElementById("merchantBrandGrid");
  if (!grid) return;

  const brands = BrandConfig.getAll();
  const defaultBrand = BrandConfig.getDefault();

  brands.forEach((brand) => {
    const button = document.createElement("button");
    const isDefault = brand.id === defaultBrand.id;
    button.type = "button";
    button.className = "merchant-brand-btn" + (isDefault ? " is-selected" : "");
    button.dataset.brandId = brand.id;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", isDefault ? "true" : "false");

    // A brand mark can be a file (`iconImg`, e.g. "logos/pagoda.svg"), inline
    // SVG (`iconSvg`), or fall back to the coloured letter tile.
    const icon = document.createElement("span");
    icon.setAttribute("aria-hidden", "true");
    if (brand.iconImg) {
      icon.className = "merchant-brand-icon merchant-brand-icon--mark";
      const img = document.createElement("img");
      img.src = brand.iconImg;
      img.alt = "";
      icon.appendChild(img);
    } else if (brand.iconSvg) {
      icon.className = "merchant-brand-icon merchant-brand-icon--mark";
      icon.innerHTML = brand.iconSvg;
    } else {
      icon.className = "merchant-brand-icon";
      icon.style.cssText = iconStyle(brand.icon);
      icon.textContent = brand.icon.letter;
    }

    const wordmark = brand.wordmark || { text: brand.name };
    const label = document.createElement("span");
    label.className =
      "merchant-brand-word" +
      (wordmark.spaced ? " is-spaced" : "") +
      (wordmark.small ? " is-small" : "");
    if (wordmark.font) label.style.fontFamily = wordmark.font;
    if (wordmark.color) label.style.color = wordmark.color;
    if (wordmark.img) {
      label.classList.add("merchant-brand-word--img");
      const mark = document.createElement("img");
      mark.src = wordmark.img;
      mark.alt = wordmark.text;
      label.appendChild(mark);
    } else {
      label.textContent = wordmark.text;
    }

    if (wordmark.suffix) {
      const suffix = document.createElement("span");
      suffix.className = "merchant-brand-word-suffix";
      suffix.textContent = wordmark.suffix;
      label.appendChild(suffix);
    }

    button.title = brand.name;
    button.append(icon, label);
    button.addEventListener("click", () => selectMerchantBrand(brand));
    grid.appendChild(button);
  });

  activeMerchantBrand = defaultBrand;
}

/* ---------------- Boot ---------------- */

async function boot() {
  initSidebar();
  initAccordion();
  initPreviewToggle();
  initCountries();
  initMerchantBrands();
  initBrandCustomize();
  initRememberMe();

  // Last, so the JS-rendered menu copy above is translated on the first pass.
  I18n.init();

  // Boost Performance + Desktop + United States is the default demo state.
  // ?section= and ?preview= let a stage demo open on a given slide.
  const params = new URLSearchParams(window.location.search);
  const startSection = SECTIONS[params.get("section")]
    ? params.get("section")
    : "boost";
  previewChoice = params.get("preview") === "mobile" ? "mobile" : "desktop";
  previewMode = sectionPreview(startSection);

  // Park the Flow mount in the active slot before the first mount so the
  // preview switch never triggers a duplicate payment session on load.
  moveFlowMount();
  const stage = document.getElementById("stage");
  if (stage) stage.dataset.preview = previewMode;
  updatePreviewButtons();

  // Create the US session first: the section handlers below decide how to
  // refresh Flow from the country that is already active.
  const defaultCountry = CountryConfig.getDefault();
  selectedCountry = defaultCountry;
  updateCountryUi(defaultCountry);
  await FlowController.selectCountry(defaultCountry);

  // The brand and Remember Me slides need their own session/appearance, so
  // they boot non-initial to run their section handler.
  setSection(startSection, {
    initial: startSection !== "brand" && startSection !== "smarter",
  });
}

boot();

const urlParams = new URLSearchParams(window.location.search);
const paymentStatus = urlParams.get("status");
const paymentId = urlParams.get("cko-payment-id");

if (paymentStatus === "succeeded") {
  triggerToast("successToast");
}

if (paymentStatus === "failed") {
  triggerToast("failedToast");
}

if (paymentId) {
  console.log("Create Payment with PaymentId: ", paymentId);
}
