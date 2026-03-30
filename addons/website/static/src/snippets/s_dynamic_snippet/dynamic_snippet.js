import { Interaction } from "@web/public/interaction";
import { registry } from "@web/core/registry";
import { verifyHttpsUrl } from "@website/utils/misc";

export class DynamicSnippet extends Interaction {
    static selector = ".s_dynamic_snippet_heu_no";
    dynamicContent = {
        "[data-url]": {
            "t-on-click": this.callToAction,
        },
    };

    /**
     * Navigates to the call to action url.
     *
     * @param {Event} ev
     */
    callToAction(ev) {
        window.location = verifyHttpsUrl(ev.currentTarget.dataset.url);
    }
}

registry.category("public.interactions").add("website.dynamic_snippet", DynamicSnippet);
