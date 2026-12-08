/**
 * Porsche brand scene — auto slideshow behind Flow, in the spirit of the
 * porsche.com hero: crossfading model photos with a slow zoom/pan, the model
 * name in the copy panel and progress bars that fill per slide.
 *
 * Only ticks while the Porsche scene is on screen (stage[data-brand-scene]);
 * restarts from the first slide each time the scene is opened.
 */
window.PorscheScene = (() => {
  const INTERVAL_MS = 6000;

  // Photos from porsche.com/france, stored under public/brands/porsche/.
  const SLIDES = [
    { img: "brands/porsche/911-targa-4-gts.jpg", model: "911 Targa 4 GTS", pos: "60% center" },
    { img: "brands/porsche/911.jpg", model: "911 Cabriolet", pos: "55% center" },
    { img: "brands/porsche/718.jpg", model: "718 Spyder RS", pos: "60% center" },
    { img: "brands/porsche/macan.jpg", model: "Macan Électrique", pos: "60% center" },
    { img: "brands/porsche/cayenne.jpg", model: "Cayenne", pos: "60% center" },
  ];

  let index = 0;
  let timer = null;
  let slideEls = [];
  let barEls = [];

  function show(next) {
    index = (next + SLIDES.length) % SLIDES.length;

    slideEls.forEach((el, i) => el.classList.toggle("is-active", i === index));
    barEls.forEach((el, i) => {
      el.classList.toggle("is-active", i === index);
      el.classList.toggle("is-done", i < index);
    });

    const title = document.getElementById("porscheModel");
    if (title) {
      title.classList.remove("is-swapping");
      // Restart the fade-in on every slide change.
      void title.offsetWidth;
      title.textContent = SLIDES[index].model;
      title.classList.add("is-swapping");
    }
  }

  function start() {
    stop();
    show(0);
    timer = setInterval(() => show(index + 1), INTERVAL_MS);
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function init() {
    const host = document.getElementById("porscheSlides");
    const bars = document.getElementById("porscheProgress");
    const stage = document.getElementById("stage");
    if (!host || !bars || !stage) return;

    document.documentElement.style.setProperty(
      "--porsche-slide-ms",
      `${INTERVAL_MS}ms`,
    );

    SLIDES.forEach((slide) => {
      const el = document.createElement("div");
      el.className = "porsche-slide";
      el.style.backgroundImage = `url("${slide.img}")`;
      el.style.backgroundPosition = slide.pos;
      host.appendChild(el);

      const bar = document.createElement("span");
      bar.className = "porsche-bar";
      bars.appendChild(bar);
    });

    slideEls = Array.from(host.children);
    barEls = Array.from(bars.children);

    const sync = () => {
      if (stage.dataset.brandScene === "porsche") {
        if (!timer) start();
      } else {
        stop();
      }
    };

    new MutationObserver(sync).observe(stage, {
      attributes: true,
      attributeFilter: ["data-brand-scene"],
    });
    sync();
  }

  return { init, start, stop };
})();

document.addEventListener("DOMContentLoaded", () => window.PorscheScene.init());
