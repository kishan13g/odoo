import { Image, loadedImages } from "@html_builder/core/img";
import { ImgGroup } from "@html_builder/core/img_group";
import { defineMailModels } from "@mail/../tests/mail_test_helpers";
import { expect, test, describe } from "@odoo/hoot";
import { animationFrame } from "@odoo/hoot-dom";
import { Component, useState, xml } from "@odoo/owl";
import { mountWithCleanup, patchWithCleanup } from "@web/../tests/web_test_helpers";

describe.current.tags("desktop");

defineMailModels();

test("ImgGroup's inner Image components should not be blocked before src load", async () => {
    const defs = {
        img1: Promise.withResolvers(),
        img2: Promise.withResolvers(),
        img3: Promise.withResolvers(),
    };
    patchWithCleanup(Image.prototype, {
        loadImage(src) {
            const { promise: def } = defs[this.props.class];
            return Promise.all([super.loadImage(src), def]);
        },
    });
    class Container extends Component {
        static components = { ImgGroup, Image };
        static template = xml`
            <ImgGroup>
                <t t-foreach="Object.keys(defs)" t-as="key" t-key="key">
                    <Image src="''" class="key"/>
                </t>
            </ImgGroup>`;
        static props = {};

        setup() {
            this.defs = defs;
        }
    }
    await mountWithCleanup(Container);

    for (const key in defs) {
        expect("img").toHaveCount(0);
        defs[key].resolve();
        await animationFrame();
    }
    expect("img").toHaveCount(3);
});

test("Image: lazyLoad = true defers loading initially", async () => {
    loadedImages.clear();
    patchWithCleanup(window, {
        IntersectionObserver: class {
            constructor() {}
            observe() {
                expect.step("observe");
            }
            disconnect() {
                expect.step("disconnect");
            }
        },
    });
    patchWithCleanup(Image.prototype, {
        loadImage(src) {
            expect.step(`loadImage: ${src}`);
            return Promise.resolve({ status: "loaded" });
        },
    });

    class Container extends Component {
        static components = { Image };
        static template = xml`
            <t t-if="state.renderImage">
                <Image src="'/a.png'" lazyLoad="true"/>
            </t>
        `;
        static props = {};
        setup() {
            this.state = useState({ renderImage: true });
        }
    }
    const parent = await mountWithCleanup(Container);

    expect("img").toHaveCount(0);
    expect("span.ratio.ratio-1x1").toHaveCount(1);
    expect.verifySteps(["observe"]);

    // Explicitly unmount to verify the disconnect step
    parent.state.renderImage = false;
    await animationFrame();
    expect.verifySteps(["disconnect"]);
});

test("Image: intersecting the viewport triggers image loading", async () => {
    loadedImages.clear();
    let observeCallback;
    patchWithCleanup(window, {
        IntersectionObserver: class {
            constructor(callback) {
                observeCallback = callback;
            }
            observe() {
                expect.step("observe");
            }
            disconnect() {
                expect.step("disconnect");
            }
        },
    });

    const def = Promise.withResolvers();
    patchWithCleanup(Image.prototype, {
        loadImage(src) {
            expect.step(`loadImage: ${src}`);
            return def.promise;
        },
    });

    class Container extends Component {
        static components = { Image };
        static template = xml`
            <t t-if="state.renderImage">
                <Image src="'/a.png'" lazyLoad="true"/>
            </t>
        `;
        static props = {};
        setup() {
            this.state = useState({ renderImage: true });
        }
    }
    const parent = await mountWithCleanup(Container);
    expect.verifySteps(["observe"]);

    // Trigger intersection
    observeCallback([{ isIntersecting: true }]);
    await animationFrame();
    expect.verifySteps(["loadImage: /a.png", "disconnect"]);

    // Image is still loading (promise not resolved), so placeholder is still visible
    expect("img").toHaveCount(0);
    expect("span.ratio.ratio-1x1").toHaveCount(1);

    // Resolve loading
    def.resolve({ status: "loaded" });
    await animationFrame();

    // Image is loaded and rendered
    expect("img").toHaveCount(1);
    expect("span.ratio.ratio-1x1").toHaveCount(0);
    expect.verifySteps(["disconnect"]);

    // Explicitly unmount to verify final clean state
    parent.state.renderImage = false;
    await animationFrame();
});

test("Image: stale image source URL updates are safely discarded", async () => {
    loadedImages.clear();
    let observeCallback;
    patchWithCleanup(window, {
        IntersectionObserver: class {
            constructor(callback) {
                observeCallback = callback;
            }
            observe() {
                expect.step("observe");
            }
            disconnect() {
                expect.step("disconnect");
            }
        },
    });

    const defs = {
        a: Promise.withResolvers(),
        b: Promise.withResolvers(),
    };
    patchWithCleanup(Image.prototype, {
        loadImage(src) {
            expect.step(`loadImage: ${src}`);
            return src === "/a.png" ? defs.a.promise : defs.b.promise;
        },
    });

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
        }
    }
    const parent = await mountWithCleanup(Container);
    expect.verifySteps(["observe"]);

    // Trigger intersection for /a.png
    observeCallback([{ isIntersecting: true }]);
    await animationFrame();
    expect.verifySteps(["loadImage: /a.png", "disconnect"]);

    // Change src to /b.png while /a.png is still loading
    parent.state.src = "/b.png";
    await animationFrame();
    // Since /b.png is also lazy and not in loadedImages, it should render placeholder
    // which triggers a new observer
    expect.verifySteps(["disconnect", "observe"]);

    // Trigger intersection for /b.png
    observeCallback([{ isIntersecting: true }]);
    await animationFrame();
    expect.verifySteps(["loadImage: /b.png", "disconnect"]);

    // Resolve old load /a.png
    defs.a.resolve({ status: "loaded" });
    await animationFrame();

    // Stale resolution for /a.png is discarded; no image is rendered yet because /b.png is still loading
    expect("img").toHaveCount(0);
    expect("span.ratio.ratio-1x1").toHaveCount(1);

    // Resolve current load /b.png
    defs.b.resolve({ status: "loaded" });
    await animationFrame();

    // Current image /b.png is rendered
    expect("img").toHaveCount(1);
    expect("img").toHaveAttribute("src", "/b.png");
    expect("span.ratio.ratio-1x1").toHaveCount(0);
    expect.verifySteps(["disconnect"]);

    // Explicitly unmount to verify final clean state
    parent.state.renderImage = false;
    await animationFrame();
});

test("Image: component unmount while loading is handled safely", async () => {
    loadedImages.clear();
    let observeCallback;
    patchWithCleanup(window, {
        IntersectionObserver: class {
            constructor(callback) {
                observeCallback = callback;
            }
            observe() {
                expect.step("observe");
            }
            disconnect() {
                expect.step("disconnect");
            }
        },
    });

    const def = Promise.withResolvers();
    patchWithCleanup(Image.prototype, {
        loadImage(src) {
            expect.step(`loadImage: ${src}`);
            return def.promise;
        },
    });

    class Container extends Component {
        static components = { Image };
        static template = xml`
            <t t-if="state.renderImage">
                <Image src="'/a.png'" lazyLoad="true"/>
            </t>
        `;
        static props = {};
        setup() {
            this.state = useState({ renderImage: true });
        }
    }
    const parent = await mountWithCleanup(Container);
    expect.verifySteps(["observe"]);

    // Trigger intersection
    observeCallback([{ isIntersecting: true }]);
    await animationFrame();
    expect.verifySteps(["loadImage: /a.png", "disconnect"]);

    // Unmount Image component while load is still in-flight
    parent.state.renderImage = false;
    await animationFrame();
    expect.verifySteps(["disconnect"]);

    // Resolve image load after unmount (should not crash or set state on destroyed component)
    def.resolve({ status: "loaded" });
    await animationFrame();
});
