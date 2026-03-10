import { Component, useState, onMounted, useRef, onWillUnmount, useEffect } from "@odoo/owl";
import { BuilderComponent } from "./builder_component";
import { BuilderRow } from "./builder_row";
import { useHotkey } from "@web/core/hotkeys/hotkey_hook";

import { basicContainerBuilderComponentProps, useBuilderComponent } from "../utils";

export class BuilderSlidingPanel extends Component {
    static template = "html_builder.BuilderSlidingPanel";
    static components = { BuilderComponent, BuilderRow };
    static props = {
        ...basicContainerBuilderComponentProps,
        label: { type: String, optional: false },
        class: { type: String, optional: true },
        icon: { type: String, optional: true },
        textContent: { type: String, optional: true },
        fullHeight: { type: Boolean, optional: true },
        darkBackground: { type: Boolean, optional: true },
        openByDefault: { type: Boolean, optional: true },
        slots: { type: Object, optional: true },
    };
    static defaultProps = {
        class: "btn-secondary",
        icon: "fa-paint-brush",
        textContent: "",
        fullHeight: false,
        darkBackground: false,
        openByDefault: false,
    };

    setup() {
        useBuilderComponent();
        this.slidingPanelRef = useRef("slidingPanel");
        this.openButtonRef = useRef("openButton");
        // contentRendered is a one-time lazy gate: once true it never resets
        // for the lifetime of this instance. This prevents re-instantiating
        // 200+ Image components on every close/open cycle. If the component is
        // destroyed and remounted (element re-selection), setup() re-runs and
        // the flag correctly starts as false again.
        this._pendingAnimation = false;
        this.state = useState({
            optionContainerName: "",
            contentRendered: this.props.openByDefault,
        });
        onMounted(() => {
            this.optionsContainerEls = document.querySelectorAll("div.options-container");

            const slidingPanelEl = this.slidingPanelRef.el;
            const optionsContainerEl = slidingPanelEl.closest("div.options-container");
            this.state.optionContainerName = optionsContainerEl.dataset.containerTitle;
            optionsContainerEl.parentElement.append(slidingPanelEl);
        });
        useHotkey("escape", this.hideSlidingPanel.bind(this), {
            isAvailable: () => !this.slidingPanelRef.el.classList.contains("d-none"),
        });
        onWillUnmount(() => {
            clearTimeout(this.updateDisplayTimeout);
            this.slidingPanelRef.el.remove();
        });
        // Animates the panel open after OWL has rendered the slot content.
        // Only fires on the first open (contentRendered:false → true) and only
        // when explicitly requested via _pendingAnimation. Subsequent opens
        // call updateDisplay() directly in showSlidingPanel() because content
        // is already in the DOM.
        useEffect(
            () => {
                if (this.state.contentRendered && this._pendingAnimation) {
                    this._pendingAnimation = false;
                    clearTimeout(this.updateDisplayTimeout);
                    this.updateDisplay("hb-panel-slide-in");
                    this.updateDisplayTimeout = setTimeout(
                        () => this.updateDisplay("d-block"),
                        200
                    );
                }
            },
            () => [this.state.contentRendered]
        );
    }

    updateDisplay(className) {
        const slidingPanelEl = this.slidingPanelRef.el;
        if (!slidingPanelEl) {
            return;
        }
        slidingPanelEl.classList.remove(
            "d-none",
            "d-block",
            "hb-panel-slide-in",
            "hb-panel-slide-out"
        );
        slidingPanelEl.classList.add(className);
    }

    showSlidingPanel() {
        clearTimeout(this.updateDisplayTimeout);
        if (this.state.contentRendered) {
            // Slot content is already in the DOM (panel opened before).
            // Animate directly — no need to wait for OWL re-render.
            this.updateDisplay("hb-panel-slide-in");
            this.updateDisplayTimeout = setTimeout(() => this.updateDisplay("d-block"), 200);
        } else {
            // First open: set flag so OWL renders the slot, then useEffect
            // fires after the DOM patch and starts the animation.
            this._pendingAnimation = true;
            this.state.contentRendered = true;
        }
    }

    hideSlidingPanel() {
        this.updateDisplay("hb-panel-slide-out");
        // We set a timeout slightly shorter than 200 because some flicker may
        // happen otherwise.
        this.updateDisplayTimeout = setTimeout(() => {
            this.updateDisplay("d-none");
            this.openButtonRef.el.focus();
        }, 180);
    }

    onBackdropClick(ev) {
        if (!this.props.fullHeight && ev.target === ev.currentTarget) {
            this.hideSlidingPanel();
        }
    }
}
