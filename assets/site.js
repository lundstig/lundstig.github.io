// The ring mark, and the reading progress rail. Pages work without this file.

// --- Mark: a ring of circles that breathes over the day and the hour.
function drawMark(canvas) {
  const size = canvas.getBoundingClientRect().width;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  const ctx = canvas.getContext("2d");
  ctx.scale((dpr * size) / 100, (dpr * size) / 100); // draw in a 100×100 space

  const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  const seconds = Date.now() / 1000;
  const tDaily = Math.abs((seconds % 86400) / 86400 - 0.5) * 2;
  const tHourly = Math.abs((seconds % 3600) / 3600 - 0.5) * 2;

  ctx.clearRect(0, 0, 100, 100);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6; // in the 100×100 space, so the stroke keeps its weight at every size
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = ((Math.PI * 2) / n) * i + Math.PI * 2 * tDaily;
    let r = 10;
    if (i % 4 == 0) r *= 0.8 + tDaily * 0.4;
    if (i % 2 == 0) r *= 0.9 + tHourly * 0.2;
    ctx.beginPath();
    ctx.arc(50 + r * Math.cos(a), 50 + r * Math.sin(a), 20 * (0.4 + 0.8 * tDaily), 0, Math.PI * 2);
    ctx.stroke();
  }
}

const marks = document.querySelectorAll("canvas.mark");
const drawMarks = () => marks.forEach(drawMark);
drawMarks();
setInterval(drawMarks, 60 * 1000);
window.addEventListener("resize", drawMarks);

// --- Progress: fill the rail and highlight the current section. On phones the rail is a bar
// that appears once the title has scrolled away, names the current section, and opens the outline.
const article = document.querySelector("article.prose");
const rail = document.querySelector(".rail");

if (article && rail) {
  const header = document.querySelector(".post-header");
  const toggle = rail.querySelector(".rail-toggle");
  const label = rail.querySelector(".rail-current");
  const title = label?.textContent;
  const links = [...rail.querySelectorAll(".outline a")];
  const sections = links.map((a) => document.getElementById(decodeURIComponent(a.hash.slice(1))));

  let queued = false;
  function update() {
    queued = false;
    const box = article.getBoundingClientRect();
    const scrollable = box.height - window.innerHeight * 0.6;
    const progress = Math.min(1, Math.max(0, -box.top / scrollable));
    document.documentElement.style.setProperty("--progress", progress.toFixed(4));
    rail.classList.toggle("shown", header.getBoundingClientRect().bottom < 0);

    const line = window.innerHeight * 0.25;
    let current = -1;
    // At the very bottom, short last sections can't reach the line; count anything on screen.
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    const reach = atEnd ? window.innerHeight : line;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top < reach) current = i; });
    links.forEach((a, i) => {
      a.classList.toggle("active", i === current);
      a.classList.toggle("read", i < current);
    });
    if (label) label.textContent = current >= 0 ? links[current].textContent : title;
  }

  const setOpen = (open) => {
    rail.classList.toggle("open", open);
    toggle?.setAttribute("aria-expanded", String(open));
  };
  toggle?.addEventListener("click", () => setOpen(!rail.classList.contains("open")));
  links.forEach((a) => a.addEventListener("click", () => setOpen(false)));
  document.addEventListener("click", (e) => { if (!rail.contains(e.target)) setOpen(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });

  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  update();
}

// --- Lightbox: images open large in a dialog; arrows and swipes step through every image on the
// page, and the back button closes it.
const shots = [...document.querySelectorAll(".prose a.zoom")];

if (shots.length) {
  const dialog = document.createElement("dialog");
  dialog.className = "lightbox" + (shots.length === 1 ? " single" : "");
  dialog.setAttribute("aria-label", "Image viewer");
  dialog.innerHTML = `
    <figure><img alt=""><figcaption></figcaption></figure>
    <p class="lb-count"></p>
    <button class="lb-prev" type="button" aria-label="Previous image">←</button>
    <button class="lb-next" type="button" aria-label="Next image">→</button>
    <button class="lb-close" type="button" aria-label="Close">×</button>`;
  document.body.append(dialog);
  const big = dialog.querySelector("img");
  const caption = dialog.querySelector("figcaption");
  const count = dialog.querySelector(".lb-count");

  let index = 0;
  let entry = null; // the history entry this viewer pushed, so Back closes it

  function show(i) {
    index = (i + shots.length) % shots.length;
    const link = shots[index];
    big.src = link.href;
    big.alt = link.querySelector("img").alt;
    caption.innerHTML = link.closest("figure")?.querySelector("figcaption")?.innerHTML ?? "";
    count.textContent = `${index + 1} / ${shots.length}`;
    for (const j of [index - 1, index + 1]) new Image().src = shots[(j + shots.length) % shots.length].href;
  }

  function open(i) {
    show(i);
    dialog.showModal();
    entry = String(Date.now());
    try { history.pushState({ lightbox: entry }, ""); } catch { entry = null; }
  }
  function close() {
    if (entry && history.state?.lightbox === entry) history.back();
    else dialog.close();
  }
  window.addEventListener("popstate", () => {
    if (dialog.open && history.state?.lightbox !== entry) { entry = null; dialog.close(); }
  });

  shots.forEach((link, i) => link.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // let "open in new tab" work
    e.preventDefault();
    open(i);
  }));
  dialog.querySelector(".lb-prev").addEventListener("click", () => show(index - 1));
  dialog.querySelector(".lb-next").addEventListener("click", () => show(index + 1));
  dialog.querySelector(".lb-close").addEventListener("click", close);
  let swiped = false; // a swipe ends in a click too; it shouldn't close the viewer
  dialog.addEventListener("click", (e) => {
    if (swiped) { swiped = false; return; }
    if (!e.target.closest("button, a")) close();
  });
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); close(); });
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") show(index - 1);
    if (e.key === "ArrowRight") show(index + 1);
  });

  let startX = null;
  big.addEventListener("pointerdown", (e) => { startX = e.clientX; swiped = false; });
  big.addEventListener("pointerup", (e) => {
    const dx = e.clientX - (startX ?? e.clientX);
    startX = null;
    if (Math.abs(dx) > 50) {
      swiped = true;
      show(index + (dx < 0 ? 1 : -1));
    }
  });
}


// --- Footer: the time in Stockholm, kept to the minute.
const clock = document.querySelector(".stockholm-time");
if (clock) {
  const time = clock.querySelector("time");
  const format = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Stockholm", hour: "2-digit", minute: "2-digit" });
  const tick = () => {
    time.textContent = format.format(new Date());
    setTimeout(tick, 60000 - (Date.now() % 60000) + 50); // just after the next minute turns
  };
  tick();
  clock.hidden = false;
}
