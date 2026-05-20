import { setDatasetIfUndefined } from "@website/builder/plugins/options/dynamic_snippet_option_plugin";
import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { getContextualFilterDomain } from "./dynamic_snippet_products_option";
import { BuilderAction } from "@html_builder/core/builder_action";
import { patch } from "@web/core/utils/patch";
import { SetContainerWidthAction } from "@website/builder/plugins/content_width_option_plugin";

export class DynamicSnippetProductsOptionPlugin extends Plugin {
    static id = "dynamicSnippetProductsOption";
    static dependencies = ["dynamicSnippetCarouselOption"];
    static shared = ["fetchCategories", "getModelNameFilter"];
    modelNameFilter = "product.product";
    resources = {
        builder_actions: {
            SectionTitlePositionAction,
        },
        on_dynamic_snippet_template_updated_handlers: this.onTemplateUpdated.bind(this),
        on_snippet_dropped_handlers: this.onSnippetDropped.bind(this),
    };
    setup() {
        this.categories = undefined;
    }
    destroy() {
        super.destroy();
        this.categories = undefined;
    }
    async onSnippetDropped({ snippetEl }) {
        if (snippetEl.matches(".s_dynamic_snippet_products")) {
            for (const [optionName, value] of [
                ["productCategoryId", "all"],
                ["showVariants", true],
            ]) {
                setDatasetIfUndefined(snippetEl, optionName, value);
            }
            await this.dependencies.dynamicSnippetCarouselOption.setOptionsDefaultValues(
                snippetEl,
                this.modelNameFilter,
                getContextualFilterDomain(this.editable)
            );
        }
    }
    getModelNameFilter() {
        return this.modelNameFilter;
    }
    onTemplateUpdated({ el, template }) {
        if (el.matches(".s_dynamic_snippet_products")) {
            this.dependencies.dynamicSnippetCarouselOption.updateTemplateSnippetCarousel(
                el,
                template
            );
        }
    }
    async fetchCategories() {
        if (!this.categories) {
            this.categories = this._fetchCategories();
        }
        return this.categories;
    }
    async _fetchCategories() {
        // TODO put in an utility function
        const websiteDomain = [
            "|",
            ["website_id", "=", false],
            ["website_id", "=", this.services.website.currentWebsite.id],
        ];
        return this.services.orm.searchRead(
            "product.public.category",
            websiteDomain,
            ["id", "name"],
            { order: "name asc" }
        );
    }
}

patch(SetContainerWidthAction.prototype, {
    apply({ editingElement, params: { mainParam: className } }) {
        super.apply(...arguments);
        if (!editingElement.closest(".s_dynamic_snippet_products")) {
            return;
        }
        const titleAsideEl = editingElement.querySelector(".s_dynamic_snippet_title_aside");
        const parentEl = editingElement.parentElement;
        parentEl.dataset.numberOfElements =
            className !== "container-fluid" && titleAsideEl ? "2" : "4";
        const carouselEl = editingElement.querySelector(".carousel");
        // Ensure carousel recomputes its min-height on content-width change.
        carouselEl?.dispatchEvent(new CustomEvent("content_changed"));
    },
});

export class SectionTitlePositionAction extends BuilderAction {
    static id = "sectionTitlePosition";
    apply({ editingElement: el, params: { mainParam: position } }) {
        // Adjust dataset if title is aside and content-width is not max.
        if (el.closest(".container-fluid")) {
            return;
        }
        const productSnippetEl = el.closest(".s_dynamic_snippet_products");
        productSnippetEl.dataset.numberOfElements = position === "left" ? "2" : "4";
    }
}

registry
    .category("website-plugins")
    .add(DynamicSnippetProductsOptionPlugin.id, DynamicSnippetProductsOptionPlugin);
