import { Component, onMounted, useExternalListener, useRef } from "@odoo/owl";
import { Toolbar } from "./toolbar";

export class ToolbarMobile extends Component {
    static template = "html_editor.MobileToolbar";
    static props = {
        editable: { validate: (el) => el.nodeType === Node.ELEMENT_NODE },
        class: { type: String, optional: true },
        state: Object,
        getSelection: Function,
        focusEditable: Function,
    };
    static components = {
        Toolbar,
    };

    setup() {
        this.toolbar = useRef("toolbarWrapper");

        try {
            this.frameElement = this.props.editable.ownerDocument.defaultView.frameElement;
        } catch {
            // We don't access the frameElement if we don't have access to it.
            // (i.e. iframe origin or sandbox restriction)
        }

        const targetWindow = this.frameElement?.ownerDocument.defaultView ?? window;
        useExternalListener(targetWindow.visualViewport, "resize", this.fixToolbarPosition);
        useExternalListener(targetWindow.visualViewport, "scroll", this.fixToolbarPosition);

        onMounted(() => this.fixToolbarPosition());
    }

    /**
     * Fixes the position of the toolbar for the keyboard height.
     */
    fixToolbarPosition() {
        const targetWindow = this.frameElement?.ownerDocument.defaultView ?? window;
        const visualViewport = targetWindow.visualViewport;
        const iframeBottomGap = this.frameElement
            ? targetWindow.innerHeight - this.frameElement.getBoundingClientRect().bottom
            : 0;

        const keyboardHeight = Math.max(
            0,
            targetWindow.innerHeight -
                (visualViewport.height + visualViewport.offsetTop + iframeBottomGap)
        );

        this.toolbar.el.style.bottom = `${keyboardHeight}px`;
    }
}
