import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import {
    dynamicContentOfDynamicSnippet,
    getSharedSnippetArg,
    setSharedSnippetInnerArg,
} from "./dynamic_snippet_option_plugin";
import { BuilderAction } from "@html_builder/core/builder_action";

/**
 * @typedef { Object } DynamicSnippetCarouselOptionShared
 * @property { DynamicSnippetCarouselOptionPlugin['setOptionsDefaultValues'] } setOptionsDefaultValues
 * @property { DynamicSnippetCarouselOptionPlugin['getModelNameFilter'] } getModelNameFilter
 */

export class DynamicSnippetCarouselOptionPlugin extends Plugin {
    static id = "dynamicSnippetCarouselOption";
    static shared = ["setOptionsDefaultValues", "getModelNameFilter"];
    static dependencies = ["dynamicSnippetOption"];
    modelNameFilter = "";
    /** @type {import("plugins").WebsiteResources} */
    resources = {
        builder_actions: {
            SetCarouselSliderSpeedAction,
            DynamicCarouselScrollModeAction,
        },
        on_snippet_dropped_handlers: this.onSnippetDropped.bind(this),
    };
    getModelNameFilter() {
        return this.modelNameFilter;
    }
    async onSnippetDropped({ snippetEl }) {
        if (snippetEl.matches(".s_dynamic_snippet_carousel")) {
            await this.setOptionsDefaultValues(snippetEl, this.modelNameFilter);
        }
    }
    async setOptionsDefaultValues(
        snippetEl,
        modelNameFilter,
        contextualFilterDomain = [],
        extraDefaults = {}
    ) {
        await this.dependencies.dynamicSnippetOption.setOptionsDefaultValues(
            snippetEl,
            modelNameFilter,
            contextualFilterDomain,
            {
                ...extraDefaults,
                wrapper_data: {
                    carousel_interval: 5000,
                    ...extraDefaults.wrapper_data,
                },
            }
        );
    }
}

export class SetCarouselSliderSpeedAction extends BuilderAction {
    static id = "setCarouselSliderSpeed";
    getValue({ editingElement }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        const carousel_interval = getSharedSnippetArg(dynamicEl, "wrapper_data")?.carousel_interval;
        return carousel_interval === undefined ? undefined : carousel_interval / 1000;
    }
    apply({ editingElement, value }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        setSharedSnippetInnerArg(dynamicEl, "wrapper_data", "carousel_interval", value * 1000);
    }
}

export class DynamicCarouselScrollModeAction extends BuilderAction {
    static id = "dynamicCarouselScrollMode";
    isApplied({ editingElement, value }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        return getSharedSnippetArg(dynamicEl, "wrapper_data")?.scroll_mode === value;
    }
    apply({ editingElement, value }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        setSharedSnippetInnerArg(dynamicEl, "wrapper_data", "scroll_mode", value);
    }
    clean({ editingElement }) {
        const dynamicEl = dynamicContentOfDynamicSnippet(editingElement);
        setSharedSnippetInnerArg(dynamicEl, "wrapper_data", "scroll_mode", undefined);
    }
}

registry
    .category("website-plugins")
    .add(DynamicSnippetCarouselOptionPlugin.id, DynamicSnippetCarouselOptionPlugin);
