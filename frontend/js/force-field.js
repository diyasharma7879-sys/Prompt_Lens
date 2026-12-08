(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let sketch = null;
  let cleanup = null;

  function mountEffect() {
    const container = document.querySelector(".hero");
    if (!container || reducedMotion.matches || sketch) return;
    if (typeof window.p5 !== "function") {
      console.warn("PromptLens force field was not started because p5.js did not load.");
      return;
    }

    let resizeObserver = null;
    let themeObserver = null;
    let pointer = null;
    let mapImage = null;
    let mapGraphics = null;
    let particles = [];
    let colors = [];
    let glowColor = "#70213f";
    let destroyed = false;
    const mapUrl = new URL("assets/force-field-map.svg", document.baseURI).href;

    function readThemeColors(p) {
      const style = getComputedStyle(document.documentElement);
      glowColor = style.getPropertyValue("--footer-name").trim() || "#70213f";
      return [
        p.color(glowColor),
        p.color(style.getPropertyValue("--accent").trim() || "#e85d55"),
        p.color(style.getPropertyValue("--chart-violet").trim() || "#9a7bc1"),
      ];
    }

    function isCompact() {
      return window.matchMedia("(max-width: 680px), (pointer: coarse)").matches;
    }

    function drawFallbackMap(graphics) {
      graphics.background(255);
      graphics.noStroke();
      const shades = [
        [112, 33, 63, 225],
        [217, 78, 112, 210],
        [240, 109, 131, 215],
        [139, 41, 72, 185],
      ];
      const bandHeight = graphics.height * 0.19;

      shades.forEach((shade, band) => {
        const baseY = graphics.height * (0.32 + band * 0.17);
        graphics.fill(...shade);
        graphics.beginShape();
        graphics.vertex(0, graphics.height);
        for (let x = 0; x <= graphics.width; x += 16) {
          const wave = Math.sin(x * 0.006 + band * 0.8) * bandHeight * 0.34;
          const ripple = Math.cos(x * 0.013 - band) * bandHeight * 0.12;
          graphics.vertex(x, baseY + wave + ripple);
        }
        graphics.vertex(graphics.width, graphics.height);
        graphics.endShape();
      });
    }

    function rebuildParticles(p) {
      if (mapGraphics) mapGraphics.remove();
      mapGraphics = p.createGraphics(p.width, p.height);
      mapGraphics.pixelDensity(1);
      mapGraphics.background(255);
      if (mapImage) mapGraphics.image(mapImage, 0, 0, p.width, p.height);
      else drawFallbackMap(mapGraphics);
      mapGraphics.loadPixels();

      particles = [];
      const spacing = isCompact() ? 23 : 13;
      const chanceScale = isCompact() ? 0.53 : 0.78;
      for (let y = spacing / 2; y < p.height; y += spacing) {
        for (let x = spacing / 2; x < p.width; x += spacing) {
          const pixel = (Math.floor(y) * mapGraphics.width + Math.floor(x)) * 4;
          const darkness = 255 - (
            mapGraphics.pixels[pixel] * 0.299 +
            mapGraphics.pixels[pixel + 1] * 0.587 +
            mapGraphics.pixels[pixel + 2] * 0.114
          );
          if (darkness < 16 || p.random() > (0.12 + darkness / 255 * 0.64) * chanceScale) continue;

          particles.push({
            originX: x + p.random(-1.5, 1.5),
            originY: y + p.random(-1.5, 1.5),
            x,
            y,
            vx: 0,
            vy: 0,
            darkness,
            color: darkness > 174 ? 0 : (darkness > 90 ? 1 : 2),
            size: 0.55 + darkness / 255 * (isCompact() ? 0.9 : 1.25),
          });
        }
      }
    }

    function resize(p) {
      if (destroyed) return;
      const bounds = container.getBoundingClientRect();
      if (bounds.width < 1 || bounds.height < 1) return;
      p.resizeCanvas(bounds.width, bounds.height, true);
      rebuildParticles(p);
      if (!document.hidden) p.redraw();
    }

    sketch = new window.p5((p) => {
      p.preload = () => {
        p.loadImage(
          mapUrl,
          (image) => { mapImage = image; },
          () => {
            console.warn("PromptLens force-field map could not be loaded; using a generated map instead.");
            mapImage = null;
          },
        );
      };

      p.setup = () => {
        const bounds = container.getBoundingClientRect();
        p.pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
        const renderer = p.createCanvas(Math.max(1, bounds.width), Math.max(1, bounds.height));
        renderer.elt.classList.add("force-field-canvas");
        renderer.elt.setAttribute("aria-hidden", "true");
        renderer.elt.setAttribute("role", "presentation");
        renderer.elt.style.pointerEvents = "none";
        colors = readThemeColors(p);
        rebuildParticles(p);
        p.clear();
        p.noLoop();
        p.redraw();
      };

      p.draw = () => {
        if (document.hidden) {
          p.noLoop();
          return;
        }

        p.clear();
        let moving = false;
        const context = p.drawingContext;

        if (pointer) {
          const glow = context.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 150);
          glow.addColorStop(0, glowColor);
          glow.addColorStop(1, "rgba(255,255,255,0)");
          context.globalAlpha = 0.09;
          context.fillStyle = glow;
          context.fillRect(pointer.x - 150, pointer.y - 150, 300, 300);
          context.globalAlpha = 1;
        }

        p.strokeCap(p.ROUND);
        for (const particle of particles) {
          if (pointer) {
            const dx = particle.x - pointer.x;
            const dy = particle.y - pointer.y;
            const distance = Math.hypot(dx, dy);
            if (distance > 0 && distance < 145) {
              const force = (145 - distance) / 145 * 0.22;
              particle.vx += dx / distance * force;
              particle.vy += dy / distance * force;
            }
          }

          particle.vx = (particle.vx + (particle.originX - particle.x) * 0.035) * 0.84;
          particle.vy = (particle.vy + (particle.originY - particle.y) * 0.035) * 0.84;
          particle.x += particle.vx;
          particle.y += particle.vy;
          if (Math.abs(particle.vx) > 0.025 || Math.abs(particle.vy) > 0.025) moving = true;
          else if (!pointer) {
            particle.x = particle.originX;
            particle.y = particle.originY;
            particle.vx = 0;
            particle.vy = 0;
          }

          const alpha = p.map(particle.darkness, 16, 230, 0.25, 0.76, true);
          context.globalAlpha = alpha;
          p.stroke(colors[particle.color]);
          p.strokeWeight(particle.size);
          p.point(particle.x, particle.y);
          if (particle.darkness > 175 && particle.size > 1.15) {
            p.strokeWeight(0.7);
            p.point(particle.x + 2, particle.y - 2);
          }
        }

        context.globalAlpha = 1;
        if (!moving) p.noLoop();
      };
    }, container);

    function handlePointerMove(event) {
      const bounds = container.getBoundingClientRect();
      pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      sketch.loop();
    }

    function handlePointerLeave() {
      pointer = null;
      sketch.loop();
    }

    function handlePointerEnd(event) {
      if (event.pointerType === "touch") handlePointerLeave();
    }

    function handleVisibilityChange() {
      if (document.hidden) sketch.noLoop();
      else if (pointer) sketch.loop();
      else sketch.redraw();
    }

    function handleThemeChange() {
      colors = readThemeColors(sketch);
      if (!document.hidden) sketch.redraw();
    }

    function dispose() {
      if (destroyed) return;
      destroyed = true;
      if (resizeObserver) resizeObserver.disconnect();
      if (themeObserver) themeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);
      container.removeEventListener("pointerup", handlePointerEnd);
      container.removeEventListener("pointercancel", handlePointerLeave);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (mapGraphics) mapGraphics.remove();
      if (sketch) sketch.remove();
      sketch = null;
      cleanup = null;
    }

    function handleResize() {
      if (sketch) resize(sketch);
    }

    container.addEventListener("pointermove", handlePointerMove, { passive: true });
    container.addEventListener("pointerleave", handlePointerLeave, { passive: true });
    container.addEventListener("pointerup", handlePointerEnd, { passive: true });
    container.addEventListener("pointercancel", handlePointerLeave, { passive: true });
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("resize", handleResize, { passive: true });
    if ("ResizeObserver" in window) {
      resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);
    }
    themeObserver = new MutationObserver(handleThemeChange);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    cleanup = dispose;
  }

  function updateEffect() {
    if (reducedMotion.matches) {
      if (cleanup) cleanup();
      return;
    }
    mountEffect();
  }

  function handlePageHide() {
    if (cleanup) cleanup();
  }

  if (typeof reducedMotion.addEventListener === "function") reducedMotion.addEventListener("change", updateEffect);
  else reducedMotion.addListener(updateEffect);
  window.addEventListener("pageshow", updateEffect);
  window.addEventListener("pagehide", handlePageHide);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", updateEffect, { once: true });
  else updateEffect();
})();
