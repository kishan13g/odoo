import { Plugin } from "@html_editor/plugin";
import { BuilderAction } from "@html_builder/core/builder_action";
import { registry } from "@web/core/registry";
import { _t } from "@web/core/l10n/translation";
import {
    dynamicContentOfDynamicSnippet,
    getSharedSnippetArg,
    setSharedSnippetArg,
    setSharedSnippetInnerArg,
} from "@website/builder/plugins/options/dynamic_snippet_option_plugin";

const modelNameFilter = "product.public.category";

export class DynamicSnippetCategoryOptionPlugin extends Plugin {
    static id = "dynamicSnippetCategoryOptionPlugin";
    static dependencies = ["dynamicSnippetOption"];

    modelNameFilter = modelNameFilter;
    resources = {
        builder_actions: {
            ToggleClickableAction,
            DynamicCategorySizeAction,
            DynamicCategoryParentAction,
        },
        on_snippet_dropped_handlers: this.onSnippetDropped.bind(this),
    };

    async onSnippetDropped({ snippetEl }) {
        if (snippetEl.matches("section.s_dynamic_snippet_category")) {
            await this.dependencies.dynamicSnippetOption.setOptionsDefaultValues(
                snippetEl,
                this.modelNameFilter,
                [],
                {
                    wrapper_data: {
                        gap: 2,
                        rounded: 2,
                        cols_count: 4,
                        row_size: SIZE_CONFIG.medium.row,
                    },
                    content_data: {
                        size: SIZE_CONFIG.medium.span,
                        alignment_class: "align_category_center",
                        include_parent: true,
                        col_span_two: true,
                        button_text: _t("Explore Now"),
                    },
                }
            );
        }
    }
}

export class ToggleClickableAction extends BuilderAction {
    static id = "toggleClickable";
    apply({ editingElement }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        const key = "website_sale.dynamic_filter_template_product_public_category_clickable_items";
        setSharedSnippetArg(dynamicEl, "content_template", key);
    }
    clean({ editingElement }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        const key = "website_sale.dynamic_filter_template_product_public_category_default";
        setSharedSnippetArg(dynamicEl, "content_template", key);
    }
}

const SIZE_CONFIG = {
    small: { span: 2, row: "10vh" },
    medium: { span: 2, row: "15vh" },
    large: { span: 4, row: "15vh" },
};

class DynamicCategorySizeAction extends BuilderAction {
    static id = "dynamicCategorySize";
    isApplied({ editingElement, value }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        const { row, span } = SIZE_CONFIG[value];
        return (
            row === getSharedSnippetArg(dynamicEl, "wrapper_data").row_size &&
            span === getSharedSnippetArg(dynamicEl, "content_data").size
        );
    }
    apply({ editingElement, value }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        const config = SIZE_CONFIG[value];
        setSharedSnippetInnerArg(dynamicEl, "content_data", "size", config.span);
        setSharedSnippetInnerArg(dynamicEl, "wrapper_data", "row_size", config.row);
    }
    clean({ editingElement }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        setSharedSnippetInnerArg(dynamicEl, "content_data", "size", undefined);
        setSharedSnippetInnerArg(dynamicEl, "wrapper_data", "row_size", undefined);
    }
}

class DynamicCategoryParentAction extends BuilderAction {
    static id = "dynamicCategoryParent";
    isApplied({ editingElement, value }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        return getSharedSnippetArg(dynamicEl, "content_data").parent_category_id === value;
    }
    apply({ editingElement, value }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        setSharedSnippetInnerArg(dynamicEl, "content_data", "parent_category_id", value);
        setSharedSnippetInnerArg(dynamicEl, "search_extra", "parent_id", value);
    }
    clean({ editingElement }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        setSharedSnippetInnerArg(dynamicEl, "content_data", "parent_category_id", undefined);
        setSharedSnippetInnerArg(dynamicEl, "search_extra", "parent_id", undefined);
    }
}

registry
    .category("website-plugins")
    .add(DynamicSnippetCategoryOptionPlugin.id, DynamicSnippetCategoryOptionPlugin);
