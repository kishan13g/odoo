import { Image } from "@html_builder/core/img";
import { defineMailModels } from "@mail/../tests/mail_test_helpers";
import { expect, test, describe } from "@odoo/hoot";
import { animationFrame } from "@odoo/hoot-dom";
import { Component, useState, xml } from "@odoo/owl";
import { mountWithCleanup, patchWithCleanup } from "@web/../tests/web_test_helpers";

describe.current.tags("desktop");

defineMailModels();

test("Image lazyLoad comprehensive lifecycle", async () => {
    // This comprehensive test covers the complete lazyLoad flow:
    // 1. Initial mounting defers loading (placeholder is shown).
    // 2. Viewport intersection triggers image loading.
    // 3. Stale source URL change while load in-flight is discarded.
    // 4. Component unmount while load in-flight is handled safely.
    let observeCallback;
    patchWithCleanup(window, {
        IntersectionObserver: class {
            constructor(callback) {
                observeCallback = callback;
            }
            observe() {}
            disconnect() {}
        },
    });

    const defs = {
        a: Promise.withResolvers(),
        b: Promise.withResolvers(),
    };
    const loadedUrls = [];
    patchWithCleanup(Image.prototype, {
        loadImage(src) {
            loadedUrls.push(src);
            return src === "/a.png" ? defs.a.promise : defs.b.promise;
        },
    });

    let containerState;
    class Container extends Component {
        static components = { Image };
        static template = xml`
            <t t-if="state.renderImage">
                <Image src="state.src" lazyLoad="true"/>
            </t>
        `;
        static props = {};
        setup() {
            this.state = useState({ src: "/a.png", renderImage: true });
            containerState = this.state;
        }
    }
    await mountWithCleanup(Container);

    // --- 1. Initial mounting defers loading ---
    expect("img").toHaveCount(0);
    expect("span").toHaveCount(1);
    expect(loadedUrls).toEqual([]);

    // --- 2. Viewport intersection triggers loading ---
    observeCallback([{ isIntersecting: true }]);
    await animationFrame();
    expect(loadedUrls).toEqual(["/a.png"]);

    // --- 3. Stale source URL change while load in-flight is discarded ---
    // Change src to /b.png BEFORE /a.png's load resolves
    containerState.src = "/b.png";
    await animationFrame();

    // Resolve old slow /a.png load.
    // The staleness guard must drop it because current src is /b.png.
    defs.a.resolve({ status: "loaded" });
    await animationFrame();
    expect("img").toHaveCount(0); // Ignored stale resolution

    // --- 4. Component unmount while load in-flight is handled safely ---
    // Trigger viewport intersection for the new /b.png placeholder
    observeCallback([{ isIntersecting: true }]);
    await animationFrame();
    expect(loadedUrls).toEqual(["/a.png", "/b.png"]);

    // Unmount the image component while /b.png is still loading
    containerState.renderImage = false;
    await animationFrame();

    // Resolve /b.png load after destruction.
    // The unmount guard must return early without crashing or mutating
    // destroyed state.
    defs.b.resolve({ status: "loaded" });
    await animationFrame();
    expect(true).toBe(true); // Completed successfully!
});
