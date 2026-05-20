import { Interaction } from "@web/public/interaction";
import { registry } from "@web/core/registry";
import { markup } from "@odoo/owl";
import { setElementContent } from "@web/core/utils/html";
import { rewrapDynamicSnippet } from "@website/js/content/wrap_dynamic_snippet";
import { rpc } from "@web/core/network/rpc";

class DynamicSnippetContent extends Interaction {
    static selector =
        '.s_dynamic_snippet_content[data-oe-shared-snippet="website.dynamic_snippet_content"]';

    async willStart() {
        const sharedSnippetName = this.el.dataset.oeSharedSnippet;
        const sharedSnippetArgs = Object.fromEntries(
            this.el
                .getAttributeNames()
                .filter((name) => name.startsWith("data-arg-"))
                .map((name) => [
                    name.slice("data-arg-".length),
                    JSON.parse(this.el.getAttribute(name)),
                ])
        );
        const mainObject = this.services.website_page.mainObject;
        this.content = markup(
            await rpc(`/website/snippet/render/${sharedSnippetName}`, {
                args: sharedSnippetArgs,
                main_object: { name: mainObject.model, id: mainObject.id },
                context: { dynamic_filter_snippet_with_sample: true },
            })
        );
    }

    start() {
        setElementContent(this.el, this.content);
        rewrapDynamicSnippet(this.el);
        this.services["public.interactions"].startInteractions(this.el);
    }
}

registry.category("public.interactions.edit").add("website.dynamic_snippet_content", {
    Interaction: DynamicSnippetContent,
});

class DynamicSnippetContentPreview extends Interaction {
    static selector = DynamicSnippetContent.selector;
    start() {
        rewrapDynamicSnippet(this.el);
    }
}

registry.category("public.interactions.preview").add("website.dynamic_snippet_content_preview", {
    Interaction: DynamicSnippetContentPreview,
});
